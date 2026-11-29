import {
  carrierOperatesRoute,
  findAlternativeDirectFlightPair,
  findAlternativeLccFlightPair,
  getFlightCarrierTier,
  hasDirectFlight,
} from '../data/flightRoutes';
import { hasDirectHighwayBus } from '../data/busRoutes';
import {
  AirportNode,
  EtcDiscountMode,
  FlightCarrierTier,
  PlacePoint,
  ResolvedRouteHubs,
  TravelSale,
  TransportEstimate,
  TripQuery,
} from '../types';
import { calcDistanceKm } from './hubResolver';
import { FUEL_TYPE_META, VEHICLE_CLASS_META } from './carProfile';
import { diffDaysYmd, getTodayJstYmd, parseIsoDateParts } from './releaseDateCalculator';

function clampNum(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function roundTo100(val: number): number {
  return Math.round(val / 100) * 100;
}

const CARRIER_TIER_META: Record<
  FlightCarrierTier,
  {
    label: string;
    calcBaseMin: (km: number) => number;
    calcBaseMax: (km: number) => number;
  }
> = {
  fsc_only: {
    label: 'JAL・ANA就航路線',
    calcBaseMin: (km) => clampNum(roundTo100(8200 + km * 6.0), 9800, 18500),
    calcBaseMax: (km) => clampNum(roundTo100(12500 + km * 11.5), 15500, 34000),
  },
  mid_tier: {
    label: '大手＋中堅（SKY/ADO等）路線',
    calcBaseMin: (km) => clampNum(roundTo100(6800 + km * 5.0), 8200, 15500),
    calcBaseMax: (km) => clampNum(roundTo100(11500 + km * 10.5), 14000, 31000),
  },
  lcc: {
    label: 'LCC就航路線（手荷物別）',
    calcBaseMin: (km) => clampNum(roundTo100(5400 + km * 3.8), 6500, 13000),
    calcBaseMax: (km) => clampNum(roundTo100(9800 + km * 9.0), 12500, 26000),
  },
};

function getLeadTimeFactor(daysUntilDepart: number): {
  minMul: number;
  maxMul: number;
  label: string;
} {
  if (daysUntilDepart >= 55) {
    return { minMul: 1.0, maxMul: 0.85, label: '早割75/55帯' };
  }
  if (daysUntilDepart >= 28) {
    return { minMul: 1.12, maxMul: 0.95, label: '早割45/28帯' };
  }
  if (daysUntilDepart >= 14) {
    return { minMul: 1.3, maxMul: 1.08, label: '早割21〜直前手前' };
  }
  return { minMul: 1.6, maxMul: 1.25, label: '直前運賃帯' };
}

function getSeasonFactor(departDate: string): { mul: number; label: string } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(departDate)) {
    return { mul: 1.0, label: '通常平日' };
  }
  const { year, month, day } = parseIsoDateParts(departDate);
  const isGw = (month === 4 && day >= 28) || (month === 5 && day <= 6);
  const isObon = month === 8 && day >= 9 && day <= 17;
  const isNewYear = (month === 12 && day >= 26) || (month === 1 && day <= 5);
  if (isGw || isObon || isNewYear) {
    return { mul: 1.38, label: '繁忙期ピーク' };
  }
  const dow = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  if (dow === 5 || dow === 6 || dow === 0) {
    return { mul: 1.1, label: '週末需要' };
  }
  return { mul: 1.0, label: '通常平日' };
}

/** 4要素（キャリア区分・残り日数・季節曜日・距離）で片道実勢相場と説明ラベルを算出 */
export function estimateMarketFlightRange(
  airKm: number,
  fromCode: string,
  toCode: string,
  departDate: string,
  nowMs: number = Date.now()
): {
  tier: FlightCarrierTier;
  minOneWay: number;
  maxOneWay: number;
  pricingBasisLabel: string;
} {
  const tier = getFlightCarrierTier(fromCode, toCode);
  const tierMeta = CARRIER_TIER_META[tier];
  const baseMin = tierMeta.calcBaseMin(airKm);
  const baseMax = tierMeta.calcBaseMax(airKm);

  const today = getTodayJstYmd(nowMs);
  const daysUntilDepart = /^\d{4}-\d{2}-\d{2}$/.test(departDate)
    ? Math.max(0, diffDaysYmd(today, departDate))
    : 35;

  const lead = getLeadTimeFactor(daysUntilDepart);
  const season = getSeasonFactor(departDate);

  const minOneWay = roundTo100(baseMin * lead.minMul * season.mul);
  const maxOneWay = Math.max(
    minOneWay + 2500,
    roundTo100(baseMax * lead.maxMul * season.mul)
  );

  return {
    tier,
    minOneWay,
    maxOneWay,
    pricingBasisLabel: `${tierMeta.label} / ${daysUntilDepart}日前（${lead.label}） / ${season.label}`,
  };
}

export function formatYen(yen: number): string {
  return `¥${Math.round(yen).toLocaleString('ja-JP')}`;
}

export function formatDuration(minutes: number): string {
  const m = Math.max(15, Math.round(minutes));
  const h = Math.floor(m / 60);
  const rem = m % 60;
  if (h === 0) return `${rem}分`;
  if (rem === 0) return `${h}時間`;
  return `${h}時間${rem}分`;
}

const ETC_DISCOUNT_MULTIPLIER: Record<EtcDiscountMode, { rate: number; label: string }> = {
  normal: { rate: 1.0, label: 'ETC通常料金' },
  holiday: { rate: 0.7, label: 'ETC休日割引（約30%OFF）' },
  night: { rate: 0.7, label: 'ETC深夜割引（約30%OFF）' },
};

/**
 * 該当ルートに合致する開催中または近日開催の早期割引セールを抽出。
 * 1) 直行便あり 2) 当該航空会社が選択中の発着空港ペアへ実際に定期就航している
 * の両方を満たすセールのみ採用（羽田HNDへ成田NRTのLCCセールを混同しない）。
 */
export function findMatchedFlightSale(
  fromPlace: PlacePoint,
  toPlace: PlacePoint,
  fromAirport: AirportNode,
  toAirport: AirportNode,
  sales: TravelSale[],
  nowMs: number = Date.now()
): TravelSale | null {
  if (!hasDirectFlight(fromAirport.code, toAirport.code)) {
    return null;
  }

  const activeFlightSales = sales.filter((s) => {
    if (s.category !== 'flight') return false;
    if (s.saleEnd && new Date(s.saleEnd).getTime() < nowMs) return false;
    return carrierOperatesRoute(s.carrier, fromAirport.code, toAirport.code);
  });

  const expandCityAliases = (ap: AirportNode, place: PlacePoint): string[] => {
    const keys = [
      place.name,
      ap.shortName,
      ap.prefecture.replace(/[都道府県]$/, ''),
    ];
    if (ap.code === 'HND') keys.push('羽田', '東京');
    if (ap.code === 'NRT') keys.push('成田', '千葉', '東京');
    if (ap.code === 'ITM') keys.push('伊丹', '大阪', '関西');
    if (ap.code === 'KIX') keys.push('関空', '関西空港', '大阪', '関西');
    if (ap.code === 'UKB') keys.push('神戸');
    if (ap.code === 'NGO' || ap.code === 'NKM') keys.push('名古屋', '中部', '小牧');
    if (ap.code === 'CTS') keys.push('札幌', '新千歳');
    if (ap.code === 'OKA') keys.push('沖縄', '那覇');
    return keys.filter(Boolean);
  };

  const fromKeys = expandCityAliases(fromAirport, fromPlace);
  const toKeys = expandCityAliases(toAirport, toPlace);

  const matchCity = (text: string, keys: string[], ap: AirportNode) => {
    if (text.includes('成田') && ap.code !== 'NRT') return false;
    if (text.includes('羽田') && ap.code !== 'HND') return false;
    if (text.includes('伊丹') && ap.code !== 'ITM') return false;
    if (text.includes('関空') && ap.code !== 'KIX') return false;
    return keys.some((k) => k && (text.includes(k) || k.includes(text)));
  };

  const routeExact = activeFlightSales
    .filter((s) =>
      s.featuredRoutes.some(
        (r) =>
          (matchCity(r.from, fromKeys, fromAirport) && matchCity(r.to, toKeys, toAirport)) ||
          (matchCity(r.from, toKeys, toAirport) && matchCity(r.to, fromKeys, fromAirport))
      )
    )
    .sort((a, b) => (a.minPriceYen ?? 99999) - (b.minPriceYen ?? 99999));

  return routeExact[0] ?? null;
}

/**
 * 3ステップ設計に基づく4大移動手段の見積り計算：
 * - 自家用車：自宅(fromPlace) → 本来の目的地(toPlace)を直接結ぶドアtoドア計算
 * - 飛行機/新幹線/高速バス：Step2で特定された主要拠点間 + 自宅/目的地のラストワンマイルアクセス時間を合算
 */
export function calculateHubTransportEstimates(
  fromPlace: PlacePoint,
  toPlace: PlacePoint,
  hubs: ResolvedRouteHubs,
  query: TripQuery,
  sales: TravelSale[],
  nowMs: number = Date.now(),
  actualFlightTotalYen?: number | null
): TransportEstimate[] {
  const tripFactor = query.roundTrip ? 2 : 1;
  const people = Math.max(1, query.people);
  const directKm = Math.max(10, calcDistanceKm(fromPlace, toPlace));
  const directRoadKm = Math.max(15, Math.round(directKm * 1.28));

  const involvesOkinawa =
    (fromPlace.islandGroup === 'okinawa' || toPlace.islandGroup === 'okinawa') &&
    fromPlace.islandGroup !== toPlace.islandGroup;
  const involvesHokkaidoCross =
    (fromPlace.islandGroup === 'hokkaido' || toPlace.islandGroup === 'hokkaido') &&
    fromPlace.islandGroup !== toPlace.islandGroup;
  const involvesShikokuCross =
    (fromPlace.islandGroup === 'shikoku' || toPlace.islandGroup === 'shikoku') &&
    fromPlace.islandGroup !== toPlace.islandGroup;

  // 1. 自家用車（自宅 → 本来の目的地を直行）
  const vehicleMeta = VEHICLE_CLASS_META[query.carVehicleClass] || VEHICLE_CLASS_META.standard;
  const fuelMeta = FUEL_TYPE_META[query.carFuelType] || FUEL_TYPE_META.regular;
  const carTitleLabel = query.carNickname?.trim()
    ? `マイカー：${query.carNickname.trim()}（${vehicleMeta.label}）`
    : `自家用車：${vehicleMeta.label}（高速＋${fuelMeta.costLabel}）`;

  let carEstimate: TransportEstimate;
  if (involvesOkinawa) {
    carEstimate = {
      mode: 'car',
      label: carTitleLabel,
      available: false,
      unavailableReason: '沖縄本島と本土間は車のみでは移動不可（空路＋現地レンタカー推奨）',
      totalPriceYen: 0,
      perPersonPriceYen: 0,
      durationMinutes: 0,
      durationLabel: '—',
      headline: '陸路移動不可',
      subline: '飛行機＋現地レンタカーをご利用ください',
      routeSummary: `${fromPlace.name} → ${toPlace.name}`,
      highlights: ['離島・沖縄発着のため車両航送なし計算'],
    };
  } else {
    const highwayRatio = directRoadKm >= 120 ? 0.85 : directRoadKm >= 50 ? 0.65 : 0.25;
    const highwayKm = Math.round(directRoadKm * highwayRatio);
    const etcInfo = ETC_DISCOUNT_MULTIPLIER[query.etcDiscount];
    const baseHighwayOneWay =
      highwayKm > 0
        ? Math.round(((highwayKm * 24.6 + 150) * 1.1 * vehicleMeta.tollRate * etcInfo.rate) / 10) *
          10
        : 0;

    let extraCrossingOneWay = 0;
    let ferryOrBridgeNote: string | null = null;
    let extraMinutes = 0;

    if (involvesHokkaidoCross) {
      extraCrossingOneWay = vehicleMeta.seikanFerryYen;
      extraMinutes = 230;
      ferryOrBridgeNote = `青函フェリー車両航送（${vehicleMeta.label}約${formatYen(extraCrossingOneWay)}/片道・約3時間50分）を加算`;
    } else if (involvesShikokuCross) {
      extraCrossingOneWay = vehicleMeta.honshiBridgeYen;
      ferryOrBridgeNote = `本四連絡橋（${vehicleMeta.label}概算 ${formatYen(extraCrossingOneWay)}/片道）を加算`;
    }

    const highwayFeeOneWay = baseHighwayOneWay + extraCrossingOneWay;
    const fuelEff = Math.max(2, query.carFuelEfficiency || fuelMeta.defaultEfficiency);
    const fuelPrice = Math.max(10, query.fuelPrice || fuelMeta.defaultPrice);
    const gasolineFeeOneWay = Math.round((directRoadKm / fuelEff) * fuelPrice);
    const oneWayCarTotal = highwayFeeOneWay + gasolineFeeOneWay;
    const totalCarPrice = oneWayCarTotal * tripFactor;
    const perPersonCar = Math.round(totalCarPrice / people);

    const driveMinutes =
      Math.round((highwayKm / 82) * 60 + ((directRoadKm - highwayKm) / 40) * 60) +
      Math.floor(directRoadKm / 180) * 15 +
      extraMinutes;

    carEstimate = {
      mode: 'car',
      label: carTitleLabel,
      available: true,
      totalPriceYen: totalCarPrice,
      perPersonPriceYen: perPersonCar,
      durationMinutes: driveMinutes,
      durationLabel: formatDuration(driveMinutes),
      headline: `車1台 ${formatYen(totalCarPrice)}`,
      subline:
        people > 1
          ? `${people}人で割り勘なら 1人 ${formatYen(perPersonCar)}`
          : `${query.roundTrip ? '往復' : '片道'}約${(directRoadKm * tripFactor).toLocaleString()}kmの直行目安`,
      routeSummary: `${fromPlace.name} ⇄ ${toPlace.name}（ドアtoドア直行）`,
      lastMileNote: '乗換や空港・駅からの現地移動が不要です',
      highlights: [
        `高速代目安 ${formatYen(highwayFeeOneWay * tripFactor)}（${vehicleMeta.label} ${vehicleMeta.tollBadge}）`,
        `${fuelMeta.costLabel} ${formatYen(gasolineFeeOneWay * tripFactor)}（${fuelMeta.label} ${fuelEff}${fuelMeta.effUnit}・${fuelPrice}${fuelMeta.priceUnit}）`,
        etcInfo.label,
      ],
      carBreakdown: {
        roadDistanceKm: directRoadKm,
        highwayFeeOneWay,
        gasolineFeeOneWay,
        ferryOrBridgeNote,
        etcDiscountLabel: etcInfo.label,
        vehicleClassLabel: vehicleMeta.label,
        fuelTypeLabel: fuelMeta.label,
        fuelUnitLabel: fuelMeta.costLabel,
      },
      cautionNote: `高速料金は${vehicleMeta.label}ETC概算（首都高・都市高速・駐車場代は別途）`,
    };
  }

  // 2. 飛行機（最寄り出発空港 ⇄ 最寄り到着空港 + ラストワンマイル）
  const fromAp = hubs.fromAirport.node;
  const toAp = hubs.toAirport.node;
  const airKm = Math.max(10, calcDistanceKm(fromAp, toAp));
  const hasDirectAir = hasDirectFlight(fromAp.code, toAp.code);
  const flightAllowed =
    hasDirectAir && (airKm >= 230 || involvesOkinawa || involvesHokkaidoCross);
  const matchedSale = flightAllowed
    ? findMatchedFlightSale(fromPlace, toPlace, fromAp, toAp, sales, nowMs)
    : null;

  let flightEstimate: TransportEstimate;
  if (!flightAllowed) {
    const rawAltPair = findAlternativeDirectFlightPair(
      hubs.fromCandidates.airports.map((c) => c.node),
      hubs.toCandidates.airports.map((c) => c.node)
    );
    const validAltPair =
      rawAltPair &&
      (calcDistanceKm(rawAltPair.from, rawAltPair.to) >= 230 ||
        rawAltPair.from.islandGroup !== rawAltPair.to.islandGroup)
        ? {
            fromCode: rawAltPair.from.code,
            fromName: rawAltPair.from.shortName,
            toCode: rawAltPair.to.code,
            toName: rawAltPair.to.shortName,
          }
        : null;

    const isSameOrTooShort =
      fromAp.code === toAp.code ||
      (hasDirectAir && !(airKm >= 230 || involvesOkinawa || involvesHokkaidoCross));

    flightEstimate = {
      mode: 'flight',
      label: '飛行機（国内線・LCC）',
      available: false,
      unavailableReason:
        fromAp.code === toAp.code
          ? `最寄り空港が同一（${fromAp.name}）のため陸路移動になります`
          : !hasDirectAir
          ? `${fromAp.name} (${fromAp.code}) ⇄ ${toAp.name} (${toAp.code}) の直行定期便はありません`
          : `空港間距離 約${Math.round(airKm)}kmのため新幹線・車・バスが現実的です`,
      totalPriceYen: 0,
      perPersonPriceYen: 0,
      durationMinutes: 0,
      durationLabel: '—',
      headline: isSameOrTooShort ? '陸路推奨区間' : '直行便なし',
      subline: validAltPair
        ? `代替空港（${validAltPair.fromName}空港 ⇄ ${validAltPair.toName}空港）へ切り替えると直行便があります`
        : '新幹線・自家用車・高速バスをご検討ください',
      routeSummary: `${fromAp.shortName}空港 ⇄ ${toAp.shortName}空港`,
      highlights: [
        !hasDirectAir
          ? '選択中の最寄り空港間には定期直行便が設定されていません'
          : '距離230km未満または同一空港エリア',
      ],
      matchedSale: null,
      alternativeFlightPair: validAltPair,
    };
  } else {
    const market = estimateMarketFlightRange(
      airKm,
      fromAp.code,
      toAp.code,
      query.departDate,
      nowMs
    );
    const lccAlt = findAlternativeLccFlightPair(
      hubs.fromCandidates.airports.map((c) => c.node),
      hubs.toCandidates.airports.map((c) => c.node),
      fromAp.code,
      toAp.code
    );
    const lccAlternativePair = lccAlt
      ? {
          fromCode: lccAlt.from.code,
          fromName: lccAlt.from.shortName,
          toCode: lccAlt.to.code,
          toName: lccAlt.to.shortName,
        }
      : null;

    const airMinutes = Math.round((airKm / 760) * 60 + 25 + 60); // フライト+保安検査60分
    const totalMinutes =
      airMinutes + hubs.fromAirport.accessMinutes + hubs.toAirport.accessMinutes;

    const hasActualPrice =
      typeof actualFlightTotalYen === 'number' &&
      Number.isFinite(actualFlightTotalYen) &&
      actualFlightTotalYen > 0;

    // 確定実価格が入力されている場合はその値で比較し、未入力時はセール上書きなしの通常実勢相場を算出
    const perPersonMin = hasActualPrice
      ? Math.round(actualFlightTotalYen! / people)
      : market.minOneWay * tripFactor;
    const perPersonMax = market.maxOneWay * tripFactor;
    const totalMin = hasActualPrice ? Math.round(actualFlightTotalYen!) : perPersonMin * people;
    const totalMax = hasActualPrice ? undefined : perPersonMax * people;

    const modeTitle =
      market.tier === 'fsc_only'
        ? '飛行機（JAL・ANA）'
        : market.tier === 'mid_tier'
        ? '飛行機（大手・中堅）'
        : '飛行機（LCC・大手）';

    flightEstimate = {
      mode: 'flight',
      label: modeTitle,
      available: true,
      totalPriceYen: totalMin,
      totalPriceMaxYen: totalMax,
      perPersonPriceYen: perPersonMin,
      perPersonPriceMaxYen: hasActualPrice ? undefined : perPersonMax,
      durationMinutes: totalMinutes,
      durationLabel: formatDuration(totalMinutes),
      headline: hasActualPrice
        ? formatYen(totalMin)
        : `${formatYen(totalMin)}〜${formatYen(totalMax!)}`,
      subline: hasActualPrice
        ? people > 1
          ? `Googleフライト等 実価格反映中（1人あたり ${formatYen(perPersonMin)}）`
          : 'Googleフライト等で確認した実価格で比較中'
        : people > 1
        ? `通常実勢相場 1人 ${formatYen(perPersonMin)}〜（${fromAp.code} ⇄ ${toAp.code}）`
        : '通常買える早割〜直前運賃の実勢相場目安',
      routeSummary: `${fromAp.name} (${fromAp.code}) ⇄ ${toAp.name} (${toAp.code})`,
      lastMileNote: `出発側: ${fromPlace.name}→${fromAp.shortName}空港(約${hubs.fromAirport.accessMinutes}分) / 到着側: ${toAp.shortName}空港→${toPlace.name}(約${hubs.toAirport.accessMinutes}分)`,
      pricingBasisLabel: market.pricingBasisLabel,
      isActualPrice: hasActualPrice,
      lccAlternativePair,
      highlights: [
        hasActualPrice
          ? `通常相場目安 ${formatYen(market.minOneWay * tripFactor * people)}〜（実価格で上書き比較中）`
          : `通常相場目安 ${formatYen(market.minOneWay)}〜${formatYen(market.maxOneWay)}/片道`,
        `空港間距離 約${Math.round(airKm)}km（フライト+検査 約${formatDuration(airMinutes)}）`,
      ],
      matchedSale,
      cautionNote:
        market.tier === 'lcc'
          ? '空港アクセス費・LCCの受託手荷物や座席指定/決済手数料は別途加算されます'
          : '空港までの現地アクセス交通費は別途加算されます（実際の空席運賃はGoogleフライトでご確認ください）',
    };
  }

  // 3. 新幹線・JR特急（最寄り出発駅 ⇄ 最寄り到着駅 + ラストワンマイル）
  const fromSt = hubs.fromStation.node;
  const toSt = hubs.toStation.node;
  let shinkansenEstimate: TransportEstimate;
  if (involvesOkinawa) {
    shinkansenEstimate = {
      mode: 'shinkansen',
      label: '新幹線・JR特急',
      available: false,
      unavailableReason: '沖縄本島には鉄道・新幹線連絡路線がありません',
      totalPriceYen: 0,
      perPersonPriceYen: 0,
      durationMinutes: 0,
      durationLabel: '—',
      headline: '対象外区間',
      subline: '空路をご利用ください',
      routeSummary: '対象外',
      highlights: ['沖縄発着'],
    };
  } else {
    const railKm = Math.max(10, calcDistanceKm(fromSt, toSt));
    const bothShinkansen = fromSt.isShinkansen && toSt.isShinkansen;
    const baseRailOneWay = Math.min(
      29500,
      Math.max(1600, Math.round((1500 + railKm * 23.5) / 100) * 100)
    );
    const discountedRailOneWay = Math.round((baseRailOneWay * 0.85) / 100) * 100;
    const perPersonMin = discountedRailOneWay * tripFactor;
    const perPersonMax = baseRailOneWay * tripFactor;
    const totalMin = perPersonMin * people;
    const totalMax = perPersonMax * people;
    const speedKmh = bothShinkansen ? 210 : 125;
    const rideMinutes = Math.round((railKm * 1.12 / speedKmh) * 60 + (bothShinkansen ? 18 : 35));
    const totalMinutes =
      rideMinutes + hubs.fromStation.accessMinutes + hubs.toStation.accessMinutes;

    shinkansenEstimate = {
      mode: 'shinkansen',
      label: bothShinkansen ? '新幹線（指定席・早特）' : '新幹線＋在来線特急',
      available: true,
      totalPriceYen: totalMin,
      totalPriceMaxYen: totalMax,
      perPersonPriceYen: perPersonMin,
      perPersonPriceMaxYen: perPersonMax,
      durationMinutes: totalMinutes,
      durationLabel: formatDuration(totalMinutes),
      headline: `${formatYen(totalMin)}〜${formatYen(totalMax)}`,
      subline:
        people > 1
          ? `1人あたり ${formatYen(perPersonMin)}〜（早特〜通常指定席）`
          : '1ヶ月前10:00発売・事前申込はさらに7日前から',
      routeSummary: `${fromSt.name} ⇄ ${toSt.name}`,
      lastMileNote: `出発側: ${fromPlace.name}→${fromSt.name}(約${hubs.fromStation.accessMinutes}分) / 到着側: ${toSt.name}→${toPlace.name}(約${hubs.toStation.accessMinutes}分)`,
      highlights: [
        `${fromSt.line.split('・')[0]} ⇄ ${toSt.line.split('・')[0]}`,
        `早特・EX早特目安 ${formatYen(discountedRailOneWay)}〜/片道`,
      ],
      cautionNote: '繁忙期は通常期＋200〜400円変動。駅からのバス・在来線運賃は別途',
    };
  }

  // 4. 高速バス（最寄り出発BT ⇄ 最寄り到着BT + ラストワンマイル）
  const fromBus = hubs.fromBusHub.node;
  const toBus = hubs.toBusHub.node;
  const busKm = Math.max(10, calcDistanceKm(fromBus, toBus));
  const busRoadKm = Math.round(busKm * 1.25);
  const fromBusPref =
    fromPlace.prefecture && fromPlace.prefecture !== '日本'
      ? fromPlace.prefecture
      : fromBus.prefecture;
  const toBusPref =
    toPlace.prefecture && toPlace.prefecture !== '日本'
      ? toPlace.prefecture
      : toBus.prefecture;
  const hasDirectBus = hasDirectHighwayBus(fromBusPref, toBusPref, busKm);

  let busEstimate: TransportEstimate;
  if (!hasDirectBus) {
    busEstimate = {
      mode: 'bus',
      label: '高速バス（昼行・夜行）',
      available: false,
      unavailableReason: involvesOkinawa
        ? '沖縄発着の本土直通高速バスはありません'
        : involvesHokkaidoCross
        ? '本州・北海道間の直通高速バス設定はありません'
        : `${fromBusPref} ⇄ ${toBusPref} を直接結ぶ高速バス路線はありません`,
      totalPriceYen: 0,
      perPersonPriceYen: 0,
      durationMinutes: 0,
      durationLabel: '—',
      headline: '直通高速バスなし',
      subline: '大阪・東京・名古屋等での乗り継ぎ、または新幹線・自家用車をご検討ください',
      routeSummary: '直通路線なし',
      highlights: [
        involvesOkinawa || involvesHokkaidoCross
          ? '海越え長距離区間'
          : `${fromBusPref}⇄${toBusPref}間の定期直通路線なし`,
      ],
    };
  } else {
    const busMinOneWay = Math.min(
      11500,
      Math.max(1800, Math.round((1300 + busRoadKm * 9.5) / 100) * 100)
    );
    const busMaxOneWay = Math.min(
      16500,
      Math.max(busMinOneWay + 2000, Math.round((2400 + busRoadKm * 15.5) / 100) * 100)
    );
    const perPersonMin = busMinOneWay * tripFactor;
    const perPersonMax = busMaxOneWay * tripFactor;
    const totalMin = perPersonMin * people;
    const totalMax = perPersonMax * people;
    const busMinutes =
      Math.round((busRoadKm / 65) * 60 + 20) +
      hubs.fromBusHub.accessMinutes +
      hubs.toBusHub.accessMinutes;

    busEstimate = {
      mode: 'bus',
      label: busRoadKm >= 380 ? '高速バス（夜行・3列/4列）' : '高速バス（昼行便）',
      available: true,
      totalPriceYen: totalMin,
      totalPriceMaxYen: totalMax,
      perPersonPriceYen: perPersonMin,
      perPersonPriceMaxYen: perPersonMax,
      durationMinutes: busMinutes,
      durationLabel: formatDuration(busMinutes),
      headline: `${formatYen(totalMin)}〜${formatYen(totalMax)}`,
      subline:
        people > 1
          ? `1人あたり ${formatYen(perPersonMin)}〜（早割〜通常）`
          : 'バスターミナル間の早割〜通常運賃目安',
      routeSummary: `${fromBus.name} ⇄ ${toBus.name}`,
      lastMileNote: `出発側: ${fromPlace.name}→${fromBus.city}(約${hubs.fromBusHub.accessMinutes}分) / 到着側: ${toBus.city}→${toPlace.name}(約${hubs.toBusHub.accessMinutes}分)`,
      highlights: [
        busRoadKm >= 380 ? '夜行便なら現地1泊分の宿代を節約可能' : '乗り換えなしで中心部へ直行',
        'WILLERは2ヶ月前 / JRバスは1ヶ月と1日前10:00発売',
      ],
      cautionNote: '週末・連休前夜は価格が上がりやすく早割枠から埋まります',
    };
  }

  return [flightEstimate, shinkansenEstimate, busEstimate, carEstimate];
}
