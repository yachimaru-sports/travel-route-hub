import airportsRaw from '../data/airports.json';
import {
  carrierOperatesRoute,
  findAlternativeDirectFlightPair,
  findAlternativeLccFlightPair,
  findConnectingFlightHub,
  findFlightRouteBenchmark,
  getFlightCarrierTier,
  hasDirectFlight,
} from '../data/flightRoutes';
import { hasDirectHighwayBus } from '../data/busRoutes';
import { findRailRouteBenchmark } from '../data/railRoutes';
import { detectRemoteIsland } from './islandHelper';
import {
  AirportNode,
  BookingAdvice,
  BookingAdviceAction,
  EtcDiscountMode,
  FlightCarrierTier,
  PlacePoint,
  RailStationNode,
  ResolvedRouteHubs,
  TravelSale,
  TransportEstimate,
  TripQuery,
} from '../types';

export const BOOKING_ADVICE_STYLE: Record<
  BookingAdviceAction,
  { box: string; badge: string; tile: string }
> = {
  buy_now: {
    box: 'border-slate-200 bg-slate-50/90',
    badge: 'bg-slate-700 text-white',
    tile: 'border-slate-300 bg-slate-100 text-slate-700',
  },
  buy_early: {
    box: 'border-emerald-200 bg-emerald-50/85',
    badge: 'bg-emerald-600 text-white',
    tile: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
  sale_live: {
    box: 'border-rose-200 bg-rose-50/85',
    badge: 'bg-rose-600 text-white',
    tile: 'border-rose-200 bg-rose-50 text-rose-700',
  },
  wait_sale: {
    box: 'border-amber-200 bg-amber-50/85',
    badge: 'bg-amber-600 text-white',
    tile: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  wait_release: {
    box: 'border-indigo-200 bg-indigo-50/85',
    badge: 'bg-[#4338CA] text-white',
    tile: 'border-indigo-200 bg-indigo-50 text-[#4338CA]',
  },
};

export function getQuickLeadDateOptions(
  nowMs: number = Date.now()
): { id: string; label: string; date: string }[] {
  const today = getTodayJstYmd(nowMs);
  return [
    { id: 'lead-5', label: '5日後(直前)', date: addDaysYmd(today, 5) },
    { id: 'lead-75', label: '75日後(早割)', date: addDaysYmd(today, 75) },
  ];
}
import { calcDistanceKm } from './hubResolver';
import { lookupCityToPlaceRoad, lookupLastMileRoad } from './osrmLookup';
import { findShortestRailRoute } from './railNetwork';
import { findNearestRoadNode, findShortestRoadRoute } from './roadNetwork';
import { FUEL_TYPE_META, VEHICLE_CLASS_META } from './carProfile';
import {
  addDaysYmd,
  diffDaysYmd,
  formatJpDateWithWeekday,
  getTodayJstYmd,
  parseIsoDateParts,
  subtractMonthsJrRule,
} from './releaseDateCalculator';
import { formatSaleDateRange, getSaleStatus } from './salesStatus';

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
  priceTierLabel: string;
} {
  if (daysUntilDepart >= 55) {
    return {
      minMul: 0.96,
      maxMul: 0.84,
      label: '早割75/55帯',
      priceTierLabel: '早割75/55 割引価格',
    };
  }
  if (daysUntilDepart >= 28) {
    return {
      minMul: 1.08,
      maxMul: 0.94,
      label: '早割45/28帯',
      priceTierLabel: '早割45/28 割引価格',
    };
  }
  if (daysUntilDepart >= 14) {
    return {
      minMul: 1.28,
      maxMul: 1.08,
      label: '直前手前・準早割',
      priceTierLabel: '直前手前・準早割',
    };
  }
  return {
    minMul: 1.55,
    maxMul: 1.25,
    label: '直前・通常運賃帯',
    priceTierLabel: '通常・直前価格',
  };
}

type SeasonType = 'peak' | 'weekend' | 'normal';

function getSeasonFactor(departDate: string): { mul: number; label: string; type: SeasonType } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(departDate)) {
    return { mul: 1.0, label: '通常平日', type: 'normal' };
  }
  const { year, month, day } = parseIsoDateParts(departDate);
  const isGw = (month === 4 && day >= 28) || (month === 5 && day <= 6);
  const isObon = month === 8 && day >= 9 && day <= 17;
  const isNewYear = (month === 12 && day >= 26) || (month === 1 && day <= 5);
  if (isGw || isObon || isNewYear) {
    return { mul: 1.38, label: '繁忙期ピーク', type: 'peak' };
  }
  const dow = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  if (dow === 5 || dow === 6 || dow === 0) {
    return { mul: 1.1, label: '週末需要', type: 'weekend' };
  }
  return { mul: 1.0, label: '通常平日', type: 'normal' };
}

/** YYYY-MM-DD を「12/03(木)」形式へ短縮 */
function formatShortMd(ymd: string): string {
  const full = formatJpDateWithWeekday(ymd); // e.g. 2026/12/03 (木)
  const parts = full.split('/');
  if (parts.length !== 3) return full;
  return `${Number(parts[1])}/${parts[2].replace(' (', '(')}`;
}

/** ISO日時文字列を JST の「12/3 00:00」形式へ整形 */
function formatIsoMdHmJst(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const jst = new Date(d.getTime() + 9 * 60 * 60 * 1000);
  const m = jst.getUTCMonth() + 1;
  const day = jst.getUTCDate();
  const hh = String(jst.getUTCHours()).padStart(2, '0');
  const mm = String(jst.getUTCMinutes()).padStart(2, '0');
  return `${m}/${day} ${hh}:${mm}`;
}

/** 指定日がセールの対象搭乗・乗車期間内に含まれるか判定 */
function isDepartDateInSalePeriod(departDate: string, travelPeriod: string): boolean {
  if (!travelPeriod || travelPeriod.includes('通年')) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(departDate)) return true;

  const m = travelPeriod.match(/(\d{4})年(\d{1,2})月\s*[〜～\-]\s*(?:(\d{4})年)?(\d{1,2})月/);
  if (!m) return true;

  const startY = Number(m[1]);
  const startM = Number(m[2]);
  const endM = Number(m[4]);
  const endY = m[3] ? Number(m[3]) : endM < startM ? startY + 1 : startY;

  const { year, month } = parseIsoDateParts(departDate);
  const ym = year * 12 + month;
  return ym >= startY * 12 + startM && ym <= endY * 12 + endM;
}

/** 次回の「ANAにキュン！（毎月29日 0:00 JST）」開始予定を算出 */
function getNextAnaKyunSale(nowMs: number): {
  ymd: string;
  iso: string;
  label: string;
  daysUntil: number;
} {
  const today = getTodayJstYmd(nowMs);
  const { year, month, day } = parseIsoDateParts(today);

  let targetY = year;
  let targetM = month;
  if (day > 29 || (targetM === 2 && new Date(Date.UTC(targetY, 2, 0)).getUTCDate() < 29)) {
    targetM += 1;
    if (targetM > 12) {
      targetM = 1;
      targetY += 1;
    }
    if (targetM === 2 && new Date(Date.UTC(targetY, 2, 0)).getUTCDate() < 29) {
      targetM = 3;
    }
  }

  const ymd = `${String(targetY).padStart(4, '0')}-${String(targetM).padStart(2, '0')}-29`;
  const iso = `${ymd}T00:00:00+09:00`;
  const daysUntil = Math.max(0, diffDaysYmd(today, ymd));
  return {
    ymd,
    iso,
    label: `${targetM}/29 00:00`,
    daysUntil,
  };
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
  regularOneWay: number;
  daysUntilDepart: number;
  seasonType: SeasonType;
  seasonLabel: string;
  priceTierLabel: string;
  pricingBasisLabel: string;
} {
  const tier = getFlightCarrierTier(fromCode, toCode);
  const tierMeta = CARRIER_TIER_META[tier];
  const benchmark = findFlightRouteBenchmark(fromCode, toCode);
  const baseMin = benchmark ? benchmark.earlyMinOneWayYen : tierMeta.calcBaseMin(airKm);
  const baseMax = benchmark ? Math.round(benchmark.regularOneWayYen * 0.85) : tierMeta.calcBaseMax(airKm);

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
  const regularOneWay = benchmark
    ? Math.max(maxOneWay, roundTo100(benchmark.regularOneWayYen * season.mul))
    : Math.max(maxOneWay, roundTo100(baseMax * 1.15 * season.mul));

  return {
    tier,
    minOneWay,
    maxOneWay,
    regularOneWay,
    daysUntilDepart,
    seasonType: season.type,
    seasonLabel: season.label,
    priceTierLabel: lead.priceTierLabel,
    pricingBasisLabel: `${tierMeta.label} / あと${daysUntilDepart}日（${lead.label}） / ${season.label}`,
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

const JP_HOLIDAYS = new Set([
  // 2026年
  '2026-01-01', '2026-01-12', '2026-02-11', '2026-02-23', '2026-03-20',
  '2026-04-29', '2026-05-03', '2026-05-04', '2026-05-05', '2026-05-06',
  '2026-07-20', '2026-08-11', '2026-09-21', '2026-09-22', '2026-09-23',
  '2026-10-12', '2026-11-03', '2026-11-23',
  // 2027年
  '2027-01-01', '2027-01-11', '2027-02-11', '2027-02-23', '2027-03-21', '2027-03-22',
  '2027-04-29', '2027-05-03', '2027-05-04', '2027-05-05',
  '2027-07-19', '2027-08-11', '2027-09-20', '2027-09-23',
  '2027-10-11', '2027-11-03', '2027-11-23',
]);

function isWeekendOrHolidayYmd(ymd: string): boolean {
  if (JP_HOLIDAYS.has(ymd)) return true;
  const parts = parseIsoDateParts(ymd);
  if (!parts) return false;
  const dow = new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay();
  return dow === 0 || dow === 6;
}

function isEtcHolidayExcludedDate(ymd: string): { excluded: boolean; reason: string } {
  const parts = parseIsoDateParts(ymd);
  if (!parts) return { excluded: false, reason: '' };
  const mmdd = `${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
  if ((mmdd >= '04-29' && mmdd <= '05-06') || (mmdd >= '08-09' && mmdd <= '08-17') || mmdd >= '12-28' || mmdd <= '01-04') {
    return { excluded: true, reason: 'GW・お盆・年末年始のため休日割引除外' };
  }
  if (!isWeekendOrHolidayYmd(ymd)) {
    return { excluded: true, reason: '平日のため休日割引対象外' };
  }
  // 3連休以上の連続休日ブロックに属するかチェック
  let streak = 1;
  for (let d = -1; d >= -3; d--) {
    if (isWeekendOrHolidayYmd(addDaysYmd(ymd, d))) streak++;
    else break;
  }
  for (let d = 1; d <= 3; d++) {
    if (isWeekendOrHolidayYmd(addDaysYmd(ymd, d))) streak++;
    else break;
  }
  if (streak >= 3) {
    return { excluded: true, reason: '3連休以上はETC休日割引の適用除外日' };
  }
  return { excluded: false, reason: '' };
}

function resolveEffectiveEtcDiscount(
  mode: EtcDiscountMode,
  departYmd: string
): { rate: number; bridgeMode: 'normal' | 'holiday' | 'night'; label: string } {
  const base = ETC_DISCOUNT_MULTIPLIER[mode] || ETC_DISCOUNT_MULTIPLIER.normal;
  if (mode === 'night') {
    return { rate: 0.7, bridgeMode: 'night', label: base.label };
  }
  if (mode === 'holiday') {
    const check = isEtcHolidayExcludedDate(departYmd);
    if (check.excluded) {
      return { rate: 1.0, bridgeMode: 'normal', label: `ETC通常料金（${check.reason}）` };
    }
    return { rate: 0.7, bridgeMode: 'holiday', label: 'ETC休日割引（本四橋・NEXCO適用）' };
  }
  return { rate: 1.0, bridgeMode: 'normal', label: base.label };
}

function expandAirportCityAliases(ap: AirportNode, place: PlacePoint): string[] {
  const keys = [place.name, ap.shortName, ap.prefecture.replace(/[都道府県]$/, '')];
  if (ap.code === 'HND') keys.push('羽田', '東京');
  if (ap.code === 'NRT') keys.push('成田', '千葉', '東京');
  if (ap.code === 'ITM') keys.push('伊丹', '大阪', '関西');
  if (ap.code === 'KIX') keys.push('関空', '関西空港', '大阪', '関西');
  if (ap.code === 'UKB') keys.push('神戸');
  if (ap.code === 'NGO' || ap.code === 'NKM') keys.push('名古屋', '中部', '小牧');
  if (ap.code === 'CTS') keys.push('札幌', '新千歳');
  if (ap.code === 'OKA') keys.push('沖縄', '那覇');
  return keys.filter(Boolean);
}

function matchAirportCityText(text: string, keys: string[], ap: AirportNode): boolean {
  if (text.includes('成田') && ap.code !== 'NRT') return false;
  if (text.includes('羽田') && ap.code !== 'HND') return false;
  if (text.includes('伊丹') && ap.code !== 'ITM') return false;
  if (text.includes('関空') && ap.code !== 'KIX') return false;
  return keys.some((k) => k && (text.includes(k) || k.includes(text)));
}

function getFlightSaleRoutePrice(
  sale: TravelSale,
  fromKeys: string[],
  toKeys: string[],
  fromAirport: AirportNode,
  toAirport: AirportNode
): number | null {
  const hit = sale.featuredRoutes.find(
    (r) =>
      (matchAirportCityText(r.from, fromKeys, fromAirport) &&
        matchAirportCityText(r.to, toKeys, toAirport)) ||
      (matchAirportCityText(r.from, toKeys, toAirport) &&
        matchAirportCityText(r.to, fromKeys, fromAirport))
  );
  return hit?.priceYen ?? sale.minPriceYen ?? null;
}

/**
 * 該当ルートと出発時期に合致する開催中または近日開催の早期割引セールを抽出。
 * 1) 直行便あり 2) 当該航空会社が選択中の発着空港ペアへ実際に定期就航している
 * の両方を満たすセールのみ採用（羽田HNDへ成田NRTのLCCセールを混同しない）。
 */
export function findMatchedFlightSale(
  fromPlace: PlacePoint,
  toPlace: PlacePoint,
  fromAirport: AirportNode,
  toAirport: AirportNode,
  sales: TravelSale[],
  nowMs: number = Date.now(),
  departDate: string = ''
): TravelSale | null {
  if (!hasDirectFlight(fromAirport.code, toAirport.code)) {
    return null;
  }

  const activeFlightSales = sales.filter((s) => {
    if (s.category !== 'flight') return false;
    if (s.saleEnd && new Date(s.saleEnd).getTime() < nowMs) return false;
    if (!carrierOperatesRoute(s.carrier, fromAirport.code, toAirport.code)) return false;
    if (departDate && !isDepartDateInSalePeriod(departDate, s.travelPeriod)) return false;
    return true;
  });

  if (activeFlightSales.length === 0) return null;

  const fromKeys = expandAirportCityAliases(fromAirport, fromPlace);
  const toKeys = expandAirportCityAliases(toAirport, toPlace);

  const sortByPriority = (a: TravelSale, b: TravelSale) => {
    const statusOrder = (s: TravelSale) => {
      const st = getSaleStatus(s, nowMs);
      if (st === 'live') return 0;
      if (st === 'upcoming') return 1;
      return 2;
    };
    const sa = statusOrder(a);
    const sb = statusOrder(b);
    if (sa !== sb) return sa - sb;
    return (a.minPriceYen ?? 99999) - (b.minPriceYen ?? 99999);
  };

  const routeExact = activeFlightSales
    .filter((s) =>
      s.featuredRoutes.some(
        (r) =>
          (matchAirportCityText(r.from, fromKeys, fromAirport) &&
            matchAirportCityText(r.to, toKeys, toAirport)) ||
          (matchAirportCityText(r.from, toKeys, toAirport) &&
            matchAirportCityText(r.to, fromKeys, fromAirport))
      )
    )
    .sort(sortByPriority);

  if (routeExact.length > 0) return routeExact[0];

  const hubMatches = activeFlightSales
    .filter(
      (s) =>
        s.departureHubs.includes('全国') ||
        s.departureHubs.some((h) => fromKeys.some((k) => h.includes(k) || k.includes(h)))
    )
    .sort(sortByPriority);

  return hubMatches[0] ?? activeFlightSales.sort(sortByPriority)[0] ?? null;
}

/** 該当新幹線・特急ルートに適合する早特・トクだ値セール情報を抽出 */
function findMatchedRailSale(
  fromSt: RailStationNode,
  toSt: RailStationNode,
  sales: TravelSale[],
  nowMs: number
): TravelSale | null {
  const railSales = sales.filter((s) => {
    if (s.category !== 'shinkansen') return false;
    if (s.saleEnd && new Date(s.saleEnd).getTime() < nowMs) return false;
    return true;
  });
  if (railSales.length === 0) return null;

  const isEastNorth = /東北|秋田|山形|上越|北陸|北海道/.test(fromSt.line + toSt.line);
  const preferredId = isEastNorth ? 'jr-ekinet-tokudane' : 'jr-ex-hayatoku';
  return railSales.find((s) => s.id.includes(preferredId)) ?? railSales[0] ?? null;
}

/** 該当高速バス区間・乗車時期に適合するセール情報を抽出 */
function findMatchedBusSale(
  sales: TravelSale[],
  departDate: string,
  nowMs: number
): TravelSale | null {
  return (
    sales.find((s) => {
      if (s.category !== 'bus') return false;
      if (s.saleEnd && new Date(s.saleEnd).getTime() < nowMs) return false;
      if (departDate && !isDepartDateInSalePeriod(departDate, s.travelPeriod)) return false;
      return true;
    }) ?? null
  );
}

/**
 * 3ステップ設計に基づく4大移動手段の見積り計算：
 * - 自家用車：自宅(fromPlace) → 本来の目的地(toPlace)を直接結ぶドアtoドア計算
 * - 飛行機/新幹線/高速バス：Step2で特定された主要拠点間 + 自宅/目的地のラストワンマイルアクセス時間を合算
 */
export function isOverseasPlace(place: PlacePoint): boolean {
  if (!place) return false;
  if (place.prefecture === '海外' || place.id.startsWith('url:overseas:')) return true;
  if (place.lat !== 0 || place.lng !== 0) {
    if (place.lat < 20 || place.lat > 46 || place.lng < 122 || place.lng > 154) return true;
  }
  return false;
}

export function calculateHubTransportEstimates(
  fromPlace: PlacePoint,
  toPlace: PlacePoint,
  hubs: ResolvedRouteHubs,
  query: TripQuery,
  sales: TravelSale[],
  nowMs: number = Date.now(),
  actualFlightTotalYen?: number | null
): TransportEstimate[] {
  if (isOverseasPlace(fromPlace) || isOverseasPlace(toPlace)) {
    const reason = '海外エリアのため国内移動比較の対象外です（国際線航空券等をご利用ください）';
    return [
      {
        mode: 'flight',
        label: '飛行機（国内線）',
        available: false,
        unavailableReason: reason,
        totalPriceYen: 0,
        perPersonPriceYen: 0,
        durationMinutes: 0,
        durationLabel: '—',
        headline: '海外・対象外',
        subline: '国内線比較の対象外',
        routeSummary: '海外エリア',
        highlights: ['海外発着のため国内比較を非表示'],
      },
      {
        mode: 'shinkansen',
        label: 'JR・新幹線',
        available: false,
        unavailableReason: reason,
        totalPriceYen: 0,
        perPersonPriceYen: 0,
        durationMinutes: 0,
        durationLabel: '—',
        headline: '海外・対象外',
        subline: '国内鉄道の対象外',
        routeSummary: '海外エリア',
        highlights: ['海外発着のため国内比較を非表示'],
      },
      {
        mode: 'bus',
        label: '高速バス（昼行・夜行）',
        available: false,
        unavailableReason: reason,
        totalPriceYen: 0,
        perPersonPriceYen: 0,
        durationMinutes: 0,
        durationLabel: '—',
        headline: '海外・対象外',
        subline: '国内高速バスの対象外',
        routeSummary: '海外エリア',
        highlights: ['海外発着のため国内比較を非表示'],
      },
      {
        mode: 'car',
        label: '自家用車（マイカー）',
        available: false,
        unavailableReason: reason,
        totalPriceYen: 0,
        perPersonPriceYen: 0,
        durationMinutes: 0,
        durationLabel: '—',
        headline: '海外・対象外',
        subline: '国内陸路の対象外',
        routeSummary: '海外エリア',
        highlights: ['海外発着のため国内比較を非表示'],
      },
    ];
  }

  const tripFactor = query.roundTrip ? 2 : 1;
  const people = Math.max(1, query.people);
  const todayJst = getTodayJstYmd(nowMs);
  const safeDepartDate = /^\d{4}-\d{2}-\d{2}$/.test(query.departDate)
    ? query.departDate
    : addDaysYmd(todayJst, 35);
  const daysUntilDepart = Math.max(0, diffDaysYmd(todayJst, safeDepartDate));
  const season = getSeasonFactor(safeDepartDate);
  const fromRoadNode = findNearestRoadNode(fromPlace);
  const toRoadNode = findNearestRoadNode(toPlace);
  const osrmDirect = lookupCityToPlaceRoad(fromPlace, toPlace, hubs.fromStation.node.id);
  const roadPlan =
    fromRoadNode && toRoadNode
      ? findShortestRoadRoute(fromRoadNode.node.id, toRoadNode.node.id)
      : findShortestRoadRoute(hubs.fromBusHub.node.id, hubs.toBusHub.node.id);
  const directKm = Math.max(10, calcDistanceKm(fromPlace, toPlace));
  const osrmFromAccess = fromRoadNode
    ? lookupLastMileRoad(fromPlace, 'roadNodes', fromRoadNode.node.id)
    : null;
  const osrmToAccess = toRoadNode
    ? lookupLastMileRoad(toPlace, 'roadNodes', toRoadNode.node.id)
    : null;
  const localAccessKm =
    fromRoadNode && toRoadNode
      ? Math.round(
          (osrmFromAccess ? osrmFromAccess.km : fromRoadNode.distanceKm * 1.18) +
            (osrmToAccess ? osrmToAccess.km : toRoadNode.distanceKm * 1.18)
        )
      : Math.round((hubs.fromBusHub.distanceKm + hubs.toBusHub.distanceKm) * 1.18);
  const directRoadKm = osrmDirect
    ? Math.max(10, Math.round(osrmDirect.km))
    : roadPlan && roadPlan.roadKm > 0
    ? Math.max(15, Math.round(roadPlan.roadKm + localAccessKm))
    : Math.max(15, Math.round(directKm * 1.24));

  const fromIsOkinawa =
    fromPlace.islandGroup === 'okinawa' ||
    fromPlace.prefecture === '沖縄県' ||
    hubs.fromAirport.node.islandGroup === 'okinawa';
  const toIsOkinawa =
    toPlace.islandGroup === 'okinawa' ||
    toPlace.prefecture === '沖縄県' ||
    hubs.toAirport.node.islandGroup === 'okinawa';
  const involvesOkinawa = (fromIsOkinawa || toIsOkinawa) && fromIsOkinawa !== toIsOkinawa;

  const fromIsHokkaido =
    fromPlace.islandGroup === 'hokkaido' ||
    fromPlace.prefecture === '北海道' ||
    hubs.fromAirport.node.islandGroup === 'hokkaido';
  const toIsHokkaido =
    toPlace.islandGroup === 'hokkaido' ||
    toPlace.prefecture === '北海道' ||
    hubs.toAirport.node.islandGroup === 'hokkaido';
  const involvesHokkaidoCross =
    (fromIsHokkaido || toIsHokkaido) && fromIsHokkaido !== toIsHokkaido;

  const fromIsShikoku =
    fromPlace.islandGroup === 'shikoku' ||
    /^(徳島県|香川県|愛媛県|高知県)$/.test(fromPlace.prefecture || '') ||
    hubs.fromAirport.node.islandGroup === 'shikoku';
  const toIsShikoku =
    toPlace.islandGroup === 'shikoku' ||
    /^(徳島県|香川県|愛媛県|高知県)$/.test(toPlace.prefecture || '') ||
    hubs.toAirport.node.islandGroup === 'shikoku';
  const involvesShikokuCross =
    (fromIsShikoku || toIsShikoku) && fromIsShikoku !== toIsShikoku;

  const fromRemoteIsland = detectRemoteIsland(fromPlace);
  const toRemoteIsland = detectRemoteIsland(toPlace);
  const activeRemoteIsland = toRemoteIsland ?? fromRemoteIsland;
  const isSameRemoteIsland = Boolean(
    fromRemoteIsland && toRemoteIsland && fromRemoteIsland.id === toRemoteIsland.id
  );
  const involvesNonOkinawaIslandSeaCross = Boolean(
    activeRemoteIsland && activeRemoteIsland.id !== 'okinawa' && !isSameRemoteIsland
  );

  // 1. 自家用車（自宅 → 本来の目的地を直行）
  const vehicleMeta = VEHICLE_CLASS_META[query.carVehicleClass] || VEHICLE_CLASS_META.standard;
  const fuelMeta = FUEL_TYPE_META[query.carFuelType] || FUEL_TYPE_META.regular;
  const carTitleLabel = query.carNickname?.trim()
    ? `マイカー：${query.carNickname.trim()}（${vehicleMeta.label}）`
    : `自家用車：${vehicleMeta.label}（高速＋${fuelMeta.costLabel}）`;

  let carEstimate: TransportEstimate;
  if (involvesOkinawa || involvesNonOkinawaIslandSeaCross) {
    const islandLabel = activeRemoteIsland?.label ?? '沖縄本島';
    carEstimate = {
      mode: 'car',
      label: carTitleLabel,
      available: false,
      unavailableReason: `${islandLabel}と本土間は車のみでは移動不可（空路・高速船/フェリー＋現地レンタカー推奨）`,
      totalPriceYen: 0,
      perPersonPriceYen: 0,
      durationMinutes: 0,
      durationLabel: '—',
      headline: '陸路移動不可',
      subline: '飛行機またはフェリー＋現地レンタカーをご利用ください',
      routeSummary: `${fromPlace.name} → ${toPlace.name}`,
      highlights: [`${islandLabel}発着の離島ルートのため車両航送なし計算`],
    };
  } else {
    const etcInfo = resolveEffectiveEtcDiscount(query.etcDiscount, safeDepartDate);
    const hasGraphRoad = Boolean(roadPlan && roadPlan.roadKm > 0);
    const highwayRatio = directRoadKm >= 120 ? 0.85 : directRoadKm >= 50 ? 0.65 : 0.25;
    const highwayKm = hasGraphRoad ? Math.round(roadPlan!.roadKm) : Math.round(directRoadKm * highwayRatio);
    const isSeikanFerry = Boolean(hasGraphRoad && roadPlan!.roadSummary.includes('青函フェリー'));
    const effectiveBridgeTollYen = !hasGraphRoad
      ? 0
      : isSeikanFerry
      ? roadPlan!.bridgeTollYen
      : etcInfo.bridgeMode === 'holiday'
      ? roadPlan!.bridgeHolidayTollYen
      : etcInfo.bridgeMode === 'night'
      ? Math.round((roadPlan!.bridgeTollYen * 0.7) / 10) * 10
      : roadPlan!.bridgeTollYen;

    const hasExactTollKm = osrmDirect && typeof osrmDirect.tollKm === 'number';
    const exactTollKm = hasExactTollKm ? osrmDirect!.tollKm! : 0;
    const nexcoTollKm =
      hasExactTollKm && effectiveBridgeTollYen > 0 && !isSeikanFerry
        ? Math.max(0, exactTollKm - 32)
        : exactTollKm;
    const nexcoLongDiscount = nexcoTollKm > 200 ? 0.78 : nexcoTollKm > 100 ? 0.88 : 1.0;

    const baseHighwayOneWay = hasExactTollKm
      ? Math.round(
          (((nexcoTollKm > 0 ? (nexcoTollKm * 24.6 * nexcoLongDiscount + 150) * 1.1 : 0) *
            etcInfo.rate +
            effectiveBridgeTollYen) *
            vehicleMeta.tollRate) /
            10
        ) * 10
      : hasGraphRoad
      ? Math.round(
          ((roadPlan!.baseTollYen * etcInfo.rate + effectiveBridgeTollYen) * vehicleMeta.tollRate) / 10
        ) * 10
      : highwayKm > 0
      ? Math.round(((highwayKm * 24.6 + 150) * 1.1 * vehicleMeta.tollRate * etcInfo.rate) / 10) *
        10
      : 0;

    let extraCrossingOneWay = 0;
    let ferryOrBridgeNote: string | null = null;
    let extraMinutes = 0;

    if (hasGraphRoad && roadPlan!.roadSummary.includes('青函フェリー')) {
      ferryOrBridgeNote = `青函フェリー車両航送を含む実道路・海路ルート（${roadPlan!.roadSummary}）`;
    } else if (hasGraphRoad && /瀬戸大橋|しまなみ|明石海峡/.test(roadPlan!.roadSummary)) {
      ferryOrBridgeNote = `本四連絡橋料金を含む実道路ルート（${roadPlan!.roadSummary}）`;
    } else if (!hasGraphRoad && involvesHokkaidoCross) {
      extraCrossingOneWay = vehicleMeta.seikanFerryYen;
      extraMinutes = 230;
      ferryOrBridgeNote = `青函フェリー車両航送（${vehicleMeta.label}約${formatYen(extraCrossingOneWay)}/片道・約3時間50分）を加算`;
    } else if (!hasGraphRoad && involvesShikokuCross) {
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

    const driveMinutes = osrmDirect
      ? osrmDirect.minutes + Math.floor(directRoadKm / 180) * 15
      : hasGraphRoad
      ? roadPlan!.driveMinutes +
        ((osrmFromAccess?.minutes ?? Math.round(((fromRoadNode?.distanceKm ?? 0) * 1.18) / 36 * 60)) +
          (osrmToAccess?.minutes ?? Math.round(((toRoadNode?.distanceKm ?? 0) * 1.18) / 36 * 60))) +
        Math.floor(directRoadKm / 180) * 15
      : Math.round((highwayKm / 82) * 60 + ((directRoadKm - highwayKm) / 40) * 60) +
        Math.floor(directRoadKm / 180) * 15 +
        extraMinutes;

    carEstimate = {
      mode: 'car',
      label: carTitleLabel,
      available: true,
      totalPriceYen: totalCarPrice,
      oneWayPriceYen: oneWayCarTotal,
      oneWayPerPersonPriceYen: Math.round(oneWayCarTotal / people),
      perPersonPriceYen: perPersonCar,
      durationMinutes: driveMinutes,
      durationLabel: formatDuration(driveMinutes),
      headline: `車1台 ${formatYen(oneWayCarTotal)}`,
      subline:
        people > 1
          ? `${people}人割 1人片道 ${formatYen(Math.round(oneWayCarTotal / people))}${
              query.roundTrip ? `（往復 ${formatYen(perPersonCar)}）` : ''
            }`
          : `片道約${directRoadKm.toLocaleString()}km${
              query.roundTrip ? `（往復 ${formatYen(totalCarPrice)}）` : 'の直行目安'
            }`,
      routeSummary: `${fromPlace.name} ⇄ ${toPlace.name}（ドアtoドア直行）`,
      lastMileNote: '乗換や空港・駅からの現地移動が不要です',
      highlights: [
        `高速代目安 片道 ${formatYen(highwayFeeOneWay)}${
          query.roundTrip ? `（往復 ${formatYen(highwayFeeOneWay * tripFactor)}）` : ''
        }・${vehicleMeta.label} ${vehicleMeta.tollBadge}`,
        `${fuelMeta.costLabel} 片道 ${formatYen(gasolineFeeOneWay)}${
          query.roundTrip ? `（往復 ${formatYen(gasolineFeeOneWay * tripFactor)}）` : ''
        }（${fuelMeta.label} ${fuelEff}${fuelMeta.effUnit}・${fuelPrice}${fuelMeta.priceUnit}）`,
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

  // 2. 飛行機（最寄り出発空港 ⇄ 最寄り到着空港 + ラストワンマイル、離島は乗継も探索）
  const fromAp = hubs.fromAirport.node;
  const toAp = hubs.toAirport.node;
  const airKm = Math.max(10, calcDistanceKm(fromAp, toAp));
  const hasDirectAir = hasDirectFlight(fromAp.code, toAp.code);
  const connectingHub = !hasDirectAir
    ? findConnectingFlightHub(fromAp, toAp, airportsRaw as AirportNode[])
    : null;
  const isConnectingFlight = !hasDirectAir && Boolean(connectingHub);
  const flightAllowed =
    (hasDirectAir || isConnectingFlight) &&
    (airKm >= 230 || involvesOkinawa || involvesHokkaidoCross || involvesNonOkinawaIslandSeaCross);
  const matchedSale = hasDirectAir && flightAllowed
    ? findMatchedFlightSale(fromPlace, toPlace, fromAp, toAp, sales, nowMs, safeDepartDate)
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
    const market = isConnectingFlight && connectingHub
      ? (() => {
          const leg1Km = Math.max(10, calcDistanceKm(fromAp, connectingHub));
          const leg2Km = Math.max(10, calcDistanceKm(connectingHub, toAp));
          const m1 = estimateMarketFlightRange(leg1Km, fromAp.code, connectingHub.code, safeDepartDate, nowMs);
          const m2 = estimateMarketFlightRange(leg2Km, connectingHub.code, toAp.code, safeDepartDate, nowMs);
          return {
            minOneWay: roundTo100((m1.minOneWay + m2.minOneWay) * 0.92),
            maxOneWay: roundTo100((m1.maxOneWay + m2.maxOneWay) * 0.92),
            regularOneWay: roundTo100((m1.regularOneWay + m2.regularOneWay) * 0.95),
            tier: m1.tier === 'fsc_only' || m2.tier === 'fsc_only' ? ('fsc_only' as FlightCarrierTier) : m1.tier,
            priceTierLabel: `${connectingHub.shortName}乗継相場`,
            pricingBasisLabel: `${m1.pricingBasisLabel}（${connectingHub.code}乗継合算）`,
          };
        })()
      : estimateMarketFlightRange(
          airKm,
          fromAp.code,
          toAp.code,
          safeDepartDate,
          nowMs
        );
    const lccAlt = !isConnectingFlight
      ? findAlternativeLccFlightPair(
          hubs.fromCandidates.airports.map((c) => c.node),
          hubs.toCandidates.airports.map((c) => c.node),
          fromAp.code,
          toAp.code
        )
      : null;
    const lccAlternativePair = lccAlt
      ? {
          fromCode: lccAlt.from.code,
          fromName: lccAlt.from.shortName,
          toCode: lccAlt.to.code,
          toName: lccAlt.to.shortName,
        }
      : null;

    const airMinutes = isConnectingFlight && connectingHub
      ? (() => {
          const b1 = findFlightRouteBenchmark(fromAp.code, connectingHub.code);
          const b2 = findFlightRouteBenchmark(connectingHub.code, toAp.code);
          const m1 = b1 ? b1.flightMinutes : Math.round((calcDistanceKm(fromAp, connectingHub) / 760) * 60 + 25);
          const m2 = b2 ? b2.flightMinutes : Math.round((calcDistanceKm(connectingHub, toAp) / 760) * 60 + 25);
          return m1 + m2 + 55 + 60; // 2区間フライト + 乗継55分 + 保安検査60分
        })()
      : (findFlightRouteBenchmark(fromAp.code, toAp.code)?.flightMinutes ??
          Math.round((airKm / 760) * 60 + 25)) + 60;
    const totalMinutes =
      airMinutes + hubs.fromAirport.accessMinutes + hubs.toAirport.accessMinutes;

    const hasActualPrice =
      typeof actualFlightTotalYen === 'number' &&
      Number.isFinite(actualFlightTotalYen) &&
      actualFlightTotalYen > 0;

    // 確定実価格が入力されている場合はその値で比較し、未入力時は指定日連動の実勢相場を算出
    const perPersonMin = hasActualPrice
      ? Math.round(actualFlightTotalYen! / people)
      : market.minOneWay * tripFactor;
    const perPersonMax = market.maxOneWay * tripFactor;
    const totalMin = hasActualPrice ? Math.round(actualFlightTotalYen!) : perPersonMin * people;
    const totalMax = hasActualPrice ? undefined : perPersonMax * people;
    const regularTotalCandidate = market.regularOneWay * tripFactor * people;
    const regularTotalPriceYen =
      !hasActualPrice && daysUntilDepart >= 21 && regularTotalCandidate - totalMin >= 1000
        ? regularTotalCandidate
        : undefined;

    const fromKeys = expandAirportCityAliases(fromAp, fromPlace);
    const toKeys = expandAirportCityAliases(toAp, toPlace);
    const saleOneWay = matchedSale
      ? getFlightSaleRoutePrice(matchedSale, fromKeys, toKeys, fromAp, toAp) ?? 7700
      : null;
    const saleTotalEst = saleOneWay !== null ? saleOneWay * tripFactor * people : null;
    const saleSavingsYen =
      saleTotalEst !== null ? Math.max(0, totalMin - saleTotalEst) : 0;

    let flightAdvice: BookingAdvice;
    if (daysUntilDepart <= 13) {
      flightAdvice = {
        action: 'buy_now',
        verdictBadge: '通常価格・今すぐ確保',
        tileShortBadge: '今確保',
        headline: '直前・通常運賃帯。セールを待たず今すぐ予約が最安',
        reason: `出発まであと${daysUntilDepart}日のためタイムセール対象外です。直前ほど運賃上昇・満席になりやすいため、今のうちに確保するのが安全です。`,
      };
    } else if (matchedSale && getSaleStatus(matchedSale, nowMs) === 'live') {
      const endLabel = matchedSale.saleEnd ? `${formatIsoMdHmJst(matchedSale.saleEnd)}まで` : '期間限定';
      flightAdvice = {
        action: 'sale_live',
        verdictBadge: 'セール開催中・今が買い時',
        tileShortBadge: 'セール中',
        headline: `${matchedSale.carrierName}セール実施中！（片道${formatYen(saleOneWay!)}〜）`,
        reason: `${endLabel}販売中。数席限定の枠が残っていれば通常相場より約${formatYen(saleSavingsYen)}安くなるため、まず公式セール確認がおすすめです。`,
        estimatedSavingsYen: saleSavingsYen > 0 ? saleSavingsYen : undefined,
        nextTimingLabel: `販売期間: ${formatSaleDateRange(matchedSale.saleStart, matchedSale.saleEnd)}`,
        nextTimingUrl: matchedSale.officialUrl,
      };
    } else if (
      matchedSale &&
      getSaleStatus(matchedSale, nowMs) === 'upcoming' &&
      matchedSale.saleStart &&
      daysUntilDepart >= 21
    ) {
      const startHm = formatIsoMdHmJst(matchedSale.saleStart);
      const daysToSale = Math.max(0, diffDaysYmd(todayJst, matchedSale.saleStart.slice(0, 10)));
      if (season.type === 'peak') {
        flightAdvice = {
          action: 'buy_early',
          verdictBadge: '繁忙期は早割確保推奨',
          tileShortBadge: '早割時',
          headline: `連休ピーク期のため早割確保推奨（参考: ${matchedSale.carrierName} ${startHm}開始）`,
          reason: `GW・お盆・年末年始はセール対象外・即完売が多いため早割確保が安全です。念のため${startHm}開始のセール通知も登録できます。`,
          nextTimingLabel: `セール開始予定: ${startHm}（あと${daysToSale}日）`,
          nextTimingIso: matchedSale.saleStart,
          nextTimingTitle: `【セール開始】${matchedSale.carrierName} ${matchedSale.title}`,
          nextTimingUrl: matchedSale.officialUrl,
        };
      } else {
        flightAdvice = {
          action: 'wait_sale',
          verdictBadge: '今は待ってセール狙い',
          tileShortBadge: 'セール待',
          headline: `今は契約せず、${startHm}の${matchedSale.carrierName}セール待ちがお得`,
          reason: `あと${daysToSale}日で片道${formatYen(saleOneWay!)}〜のセールが開始予定。通常相場より約${formatYen(saleSavingsYen)}安くなる見込みのため、開始通知を登録して待つのがおすすめです。`,
          estimatedSavingsYen: saleSavingsYen > 0 ? saleSavingsYen : undefined,
          nextTimingLabel: `セール開始: ${startHm}（あと${daysToSale}日）`,
          nextTimingIso: matchedSale.saleStart,
          nextTimingTitle: `【セール開始】${matchedSale.carrierName} ${matchedSale.title}`,
          nextTimingUrl: matchedSale.officialUrl,
        };
      }
    } else if (daysUntilDepart >= 55) {
      if (season.type === 'peak') {
        flightAdvice = {
          action: 'buy_early',
          verdictBadge: '繁忙期は早割確保推奨',
          tileShortBadge: '早割時',
          headline: '連休ピークはセール除外が多いため、早割75/55で今確保が安全',
          reason: 'GW・お盆・年末年始はタイムセール対象外や争奪戦になりやすいため、早割帯のうちに予約する方が結果的に安くなりやすいです。',
        };
      } else {
        const nextKyun = getNextAnaKyunSale(nowMs);
        const targetSaleTotal = (market.tier === 'lcc' ? 5000 : 7700) * tripFactor * people;
        const estSave = Math.max(2000, totalMin - targetSaleTotal);
        flightAdvice = {
          action: 'wait_sale',
          verdictBadge: '今は待ってセール狙い',
          tileShortBadge: 'セール待',
          headline: `2ヶ月以上先のため今すぐ通常契約せず、次回セール待ち（${nextKyun.label}頃〜）がおすすめ`,
          reason: `出発まであと${daysUntilDepart}日あります。毎月のANAにキュン！（次回 ${nextKyun.label}）やJAL・LCCタイムセール（出発2〜3ヶ月前）で片道6,600〜8,500円前後まで下がる可能性が高いため、通常契約は待ってセールを狙うのがお得です。`,
          estimatedSavingsYen: estSave,
          nextTimingLabel: `次回定期セール目安: ${nextKyun.label}（あと${nextKyun.daysUntil}日）`,
          nextTimingIso: nextKyun.iso,
          nextTimingTitle: '【定期セール】ANAにキュン！毎月29日国内線セール確認',
          nextTimingUrl: 'https://www.ana.co.jp/ja/jp/mycampaign/',
        };
      }
    } else if (daysUntilDepart >= 28) {
      flightAdvice = {
        action: 'buy_early',
        verdictBadge: '早割で今のうち確保',
        tileShortBadge: '早割時',
        headline: '早割45/28の割引価格帯。28日前を切る前に確保がおすすめ',
        reason: `出発まであと${daysUntilDepart}日。28日前を過ぎると運賃が大きく上がるため、目立ったタイムセール予定がなければ早割での確保が有利です。`,
      };
    } else {
      flightAdvice = {
        action: 'buy_now',
        verdictBadge: '早めの確保推奨',
        tileShortBadge: '今確保',
        headline: '早割28は締切済み。直前値上がり前に確保が安全',
        reason: `出発まであと${daysUntilDepart}日のため割引枠が限られています。残席減少による値上がり前の予約がおすすめです。`,
      };
    }

    const modeTitle = isConnectingFlight && connectingHub
      ? `飛行機（${connectingHub.shortName}乗継）`
      : market.tier === 'fsc_only'
      ? '飛行機（JAL・ANA）'
      : market.tier === 'mid_tier'
      ? '飛行機（大手・中堅）'
      : '飛行機（LCC・大手）';

    const oneWayFlightTotal = Math.round(totalMin / tripFactor);
    const oneWayFlightMax = totalMax !== undefined ? Math.round(totalMax / tripFactor) : undefined;
    const oneWayFlightPerPerson = Math.round(perPersonMin / tripFactor);

    flightEstimate = {
      mode: 'flight',
      label: modeTitle,
      available: true,
      totalPriceYen: totalMin,
      totalPriceMaxYen: totalMax,
      oneWayPriceYen: oneWayFlightTotal,
      oneWayPriceMaxYen: oneWayFlightMax,
      oneWayPerPersonPriceYen: oneWayFlightPerPerson,
      perPersonPriceYen: perPersonMin,
      perPersonPriceMaxYen: hasActualPrice ? undefined : perPersonMax,
      durationMinutes: totalMinutes,
      durationLabel: formatDuration(totalMinutes),
      headline: hasActualPrice
        ? formatYen(oneWayFlightTotal)
        : `${formatYen(oneWayFlightTotal)}〜${formatYen(oneWayFlightMax!)}`,
      subline: hasActualPrice
        ? people > 1
          ? `実価格反映中 1人片道 ${formatYen(oneWayFlightPerPerson)}${
              query.roundTrip ? `（往復 ${formatYen(totalMin)}）` : ''
            }`
          : `Googleフライト等 実価格${query.roundTrip ? `（往復 ${formatYen(totalMin)}）` : ''}`
        : people > 1
        ? `${market.priceTierLabel} 1人片道 ${formatYen(oneWayFlightPerPerson)}〜${
            query.roundTrip ? `（往復 ${formatYen(totalMin)}〜）` : ''
          }`
        : `${market.priceTierLabel}${
            query.roundTrip ? `（往復 ${formatYen(totalMin)}〜${formatYen(totalMax!)}）` : `（${fromAp.code} ⇄ ${toAp.code}）`
          }`,
      routeSummary:
        isConnectingFlight && connectingHub
          ? `${fromAp.shortName}空港 (${fromAp.code}) → ${connectingHub.shortName} (${connectingHub.code}) 乗継 → ${toAp.shortName}空港 (${toAp.code})`
          : `${fromAp.name} (${fromAp.code}) ⇄ ${toAp.name} (${toAp.code})`,
      lastMileNote: `出発側: ${fromPlace.name}→${fromAp.shortName}空港(約${hubs.fromAirport.accessMinutes}分) / 到着側: ${toAp.shortName}空港→${toPlace.name}(約${hubs.toAirport.accessMinutes}分)`,
      pricingBasisLabel: market.pricingBasisLabel,
      daysUntilDepart,
      priceTierLabel: hasActualPrice ? '実価格反映中' : market.priceTierLabel,
      regularTotalPriceYen,
      bookingAdvice: flightAdvice,
      isActualPrice: hasActualPrice,
      lccAlternativePair,
      highlights: [
        hasActualPrice
          ? `指定日片道相場 ${formatYen(market.minOneWay * people)}〜（実価格で上書き比較中）`
          : `指定日相場目安 ${formatYen(market.minOneWay)}〜${formatYen(market.maxOneWay)}/片道`,
        isConnectingFlight && connectingHub
          ? `${connectingHub.shortName}空港（${connectingHub.code}）乗継（乗継待ち約55分＋検査込み）`
          : `空港間距離 約${Math.round(airKm)}km（フライト+検査 約${formatDuration(airMinutes)}）`,
      ],
      matchedSale,
      cautionNote:
        market.tier === 'lcc'
          ? '空港アクセス費・LCCの受託手荷物や座席指定/決済手数料は別途加算されます'
          : '空港までの現地アクセス交通費は別途加算されます（実際の空席運賃はGoogleフライトでご確認ください）',
    };
  }

  // 3. JR基本（特急・在来線）＋ 新幹線が使える区間のみ新幹線を追加（全国鉄道路線グラフDB使用）
  const fromSt = hubs.fromStation.node;
  const toSt = hubs.toStation.node;
  const railPlan = findShortestRailRoute(fromSt.id, toSt.id);
  const railKm = railPlan ? railPlan.totalKm : 0;
  const isSameStation = fromSt.id === toSt.id;
  const isTooShortForRail =
    isSameStation ||
    !railPlan ||
    (fromPlace.prefecture === toPlace.prefecture && railKm < 45);
  const isShikokuIntra =
    fromIsShikoku && toIsShikoku;
  const bothShinkansen = !isShikokuIntra && Boolean(railPlan?.bothShinkansenOnly);
  const hasShinkansen = !isShikokuIntra && Boolean(railPlan?.hasShinkansen);

  let shinkansenEstimate: TransportEstimate;
  if (involvesOkinawa) {
    shinkansenEstimate = {
      mode: 'shinkansen',
      label: 'JR・新幹線',
      available: false,
      unavailableReason: '沖縄本島にはJR・新幹線連絡路線がありません',
      totalPriceYen: 0,
      perPersonPriceYen: 0,
      durationMinutes: 0,
      durationLabel: '—',
      headline: '対象外区間',
      subline: '空路をご利用ください',
      routeSummary: '対象外',
      highlights: ['沖縄発着'],
    };
  } else if (isTooShortForRail) {
    shinkansenEstimate = {
      mode: 'shinkansen',
      label: hasShinkansen ? 'JR・新幹線' : 'JR（特急・在来線）',
      available: false,
      unavailableReason: isSameStation
        ? `最寄り主要駅が同一（${fromSt.name}）のため特急・新幹線の利用区間外です`
        : `営業キロ 約${Math.round(railKm)}kmの近距離エリアのため特急・新幹線の対象外です（自家用車またはJR普通列車をご利用ください）`,
      totalPriceYen: 0,
      perPersonPriceYen: 0,
      durationMinutes: 0,
      durationLabel: '—',
      headline: '近距離・車/在来線推奨',
      subline: isSameStation
        ? '自家用車またはJR在来線のご利用が便利です'
        : 'この距離は自家用車での直行またはJR普通・快速列車が現実的です',
      routeSummary: '近距離・特急利用なし',
      highlights: [
        `営業キロ 約${Math.round(railKm)}km（特急・新幹線不要）`,
        '自家用車（マイカー）またはJR在来線＋ローカルアクセスが最適です',
      ],
    };
  } else if (!hasShinkansen) {
    // 四国内同士など、新幹線が通っていない区間はJR（特急・在来線）のみで算出
    const benchmark = findRailRouteBenchmark(fromSt.id, toSt.id);
    const regularOneWay = benchmark
      ? benchmark.regularOneWayYen
      : railPlan!.regularOneWayYen;
    const minRailOneWay = benchmark?.freeSeatOneWayYen
      ? benchmark.freeSeatOneWayYen
      : benchmark
      ? Math.max(800, roundTo100(regularOneWay * 0.92))
      : Math.max(800, Math.min(regularOneWay, railPlan!.minFreeSeatOneWayYen));
    const maxRailOneWay = regularOneWay + (season.type === 'peak' ? 200 : 0);
    const seaAddMin = involvesNonOkinawaIslandSeaCross && activeRemoteIsland ? activeRemoteIsland.seaMinutes + 25 : 0;
    const seaAddFareOneWay = involvesNonOkinawaIslandSeaCross && activeRemoteIsland ? activeRemoteIsland.seaOneWayFareYen : 0;
    const perPersonMin = (minRailOneWay + seaAddFareOneWay) * tripFactor;
    const perPersonMax = (maxRailOneWay + seaAddFareOneWay) * tripFactor;
    const totalMin = perPersonMin * people;
    const totalMax = perPersonMax * people;
    const oneWayMinTotal = (minRailOneWay + seaAddFareOneWay) * people;
    const oneWayMaxTotal = (maxRailOneWay + seaAddFareOneWay) * people;
    const rideMinutes = benchmark
      ? benchmark.rideMinutes
      : railPlan!.rideMinutes;
    const totalMinutes =
      rideMinutes + hubs.fromStation.accessMinutes + hubs.toStation.accessMinutes + seaAddMin;
    const releaseDateStr = subtractMonthsJrRule(safeDepartDate, 1);

    shinkansenEstimate = {
      mode: 'shinkansen',
      label: involvesNonOkinawaIslandSeaCross && activeRemoteIsland
        ? `JR特急＋${activeRemoteIsland.vesselLabel}`
        : 'JR（特急・在来線）',
      available: true,
      totalPriceYen: totalMin,
      totalPriceMaxYen: totalMax,
      oneWayPriceYen: oneWayMinTotal,
      oneWayPriceMaxYen: oneWayMaxTotal,
      oneWayPerPersonPriceYen: minRailOneWay + seaAddFareOneWay,
      perPersonPriceYen: perPersonMin,
      perPersonPriceMaxYen: perPersonMax,
      durationMinutes: totalMinutes,
      durationLabel: formatDuration(totalMinutes),
      headline:
        oneWayMinTotal === oneWayMaxTotal
          ? formatYen(oneWayMinTotal)
          : `${formatYen(oneWayMinTotal)}〜${formatYen(oneWayMaxTotal)}`,
      subline:
        people > 1
          ? `JR特急目安 1人片道 ${formatYen(minRailOneWay + seaAddFareOneWay)}〜${
              query.roundTrip ? `（往復 ${formatYen(totalMin)}〜）` : ''
            }`
          : query.roundTrip
          ? `片道目安（往復 ${formatYen(totalMin)}〜${formatYen(totalMax)}）`
          : benchmark
          ? `${benchmark.routeLabel}（JR特急・在来線）`
          : `JR特急自由席・指定席目安（営業キロ ${railPlan!.totalKm}km）`,
      routeSummary:
        involvesNonOkinawaIslandSeaCross && activeRemoteIsland
          ? `${fromSt.name} → ${toSt.name} → ${activeRemoteIsland.mainlandPortName}（${activeRemoteIsland.vesselLabel}）→ ${activeRemoteIsland.label}`
          : railPlan!.transferStations.length > 0
          ? `${fromSt.name} ⇄ ${toSt.name}（${railPlan!.transferStations[0]}乗換）`
          : `${fromSt.name} ⇄ ${toSt.name}`,
      lastMileNote:
        involvesNonOkinawaIslandSeaCross && activeRemoteIsland
          ? `本土側: ${fromPlace.name}→${fromSt.name}(約${hubs.fromStation.accessMinutes}分) / 海路: ${activeRemoteIsland.mainlandPortName}→${activeRemoteIsland.label}(${activeRemoteIsland.vesselLabel} 約${formatDuration(activeRemoteIsland.seaMinutes)}・片道目安${formatYen(activeRemoteIsland.seaOneWayFareYen)})`
          : `出発側: ${fromPlace.name}→${fromSt.name}(約${hubs.fromStation.accessMinutes}分) / 到着側: ${toSt.name}→${toPlace.name}(約${hubs.toStation.accessMinutes}分)`,
      pricingBasisLabel: benchmark
        ? `基準運賃辞書(${benchmark.routeLabel}) / ${season.label}`
        : `JR路線グラフ(${railPlan!.totalKm}km) / ${season.label}`,
      daysUntilDepart,
      priceTierLabel: 'JR特急・在来線',
      bookingAdvice: {
        action: 'buy_now',
        verdictBadge: 'JR特急・在来線区間',
        tileShortBadge: 'JR特急',
        headline: 'JR特急・在来線での移動区間です（自由席・指定席）',
        reason: `JR在来線・特急の運行区間（${railPlan!.lineSummary}・約${railPlan!.totalKm}km）です。特急指定席（${formatShortMd(releaseDateStr)} 10:00発売）または自由席・高速バス・マイカーと比較してご判断ください。`,
      },
      highlights: [
        `${railPlan!.lineSummary}（実路線 約${railPlan!.totalKm}km${railPlan!.transferStations.length > 0 ? ` / ${railPlan!.transferStations.join('・')}乗換` : ''}）`,
        `JR片道目安（自由席〜指定席） ${formatYen(minRailOneWay)}〜${formatYen(maxRailOneWay)}/片道`,
      ],
      cautionNote: '特急利用時は乗車券＋特急券（乗換時は列車ごとの合算）が必要です。高速バスや普通列車も比較してご確認ください',
    };
  } else {
    const isEastNorth = /東北|秋田|山形|上越|北陸|北海道/.test(fromSt.line + toSt.line);
    const earlyBrandName = isEastNorth ? 'えきねっとトクだ値' : 'EX早特21/28（スマートEX）';
    const earlyBrandUrl = isEastNorth
      ? 'https://www.eki-net.com/top/tokudane/'
      : 'https://smart-ex.jp/';

    const benchmark = findRailRouteBenchmark(fromSt.id, toSt.id);
    const baseRailOneWay = benchmark
      ? benchmark.regularOneWayYen
      : railPlan!.regularOneWayYen;
    const seasonAdd = season.type === 'peak' ? 400 : season.type === 'weekend' ? 200 : 0;
    const regularOneWay = baseRailOneWay + seasonAdd;
    const regularTotal = regularOneWay * tripFactor * people;

    const releaseDateStr = subtractMonthsJrRule(safeDepartDate, 1);
    const preDateStr = addDaysYmd(releaseDateStr, -7);
    const releaseAtIso = `${releaseDateStr}T10:00:00+09:00`;
    const preAtIso = `${preDateStr}T14:00:00+09:00`;
    const releaseAtMs = new Date(releaseAtIso).getTime();
    const preAtMs = new Date(preAtIso).getTime();
    const daysUntilRelease = Math.max(0, diffDaysYmd(todayJst, releaseDateStr));
    const isBeforeRelease = daysUntilDepart >= 31 && releaseAtMs > nowMs;

    let minRailOneWay: number;
    let maxRailOneWay: number = regularOneWay;
    let railTierLabel: string;
    let railBasisLabel: string;
    let railAdvice: BookingAdvice;
    const matchedRailSale =
      daysUntilDepart >= 14 ? findMatchedRailSale(fromSt, toSt, sales, nowMs) : null;

    if (daysUntilDepart <= 6) {
      minRailOneWay = Math.max(1600, regularOneWay - 200);
      railTierLabel = '通常指定席価格（早特締切）';
      railBasisLabel = `あと${daysUntilDepart}日（早特締切・通常指定席） / ${season.label}`;
      railAdvice = {
        action: 'buy_now',
        verdictBadge: '通常価格・今すぐ予約',
        tileShortBadge: '通常価格',
        headline: '早特は締切済み。通常指定席での予約が必要です',
        reason: `乗車まであと${daysUntilDepart}日のため早特割引は終了しています。希望時間帯の窓側席から埋まるため、今すぐ確保が確実です。`,
      };
    } else if (daysUntilDepart <= 13) {
      minRailOneWay = roundTo100(regularOneWay * 0.94);
      railTierLabel = '準早特〜通常価格';
      railBasisLabel = `あと${daysUntilDepart}日（早特14締切・通常中心） / ${season.label}`;
      railAdvice = {
        action: 'buy_now',
        verdictBadge: '早めの確保推奨',
        tileShortBadge: '今確保',
        headline: '大幅早特（14〜21日前）は終了。今すぐ予約がおすすめ',
        reason: `トクだ値14やEX早特21は締切済みです。直前になって安くなる割引はないため、今のうちに予約するのが安心です。`,
      };
    } else if (daysUntilDepart <= 20) {
      const rate = bothShinkansen ? (season.type === 'peak' ? 0.93 : 0.87) : (season.type === 'peak' ? 0.95 : 0.91);
      minRailOneWay = Math.max(railPlan!.minFreeSeatOneWayYen, roundTo100(regularOneWay * rate));
      railTierLabel = '早特14 割引価格';
      railBasisLabel = `あと${daysUntilDepart}日（早特14適用帯） / ${season.label}`;
      const savings = Math.max(0, regularTotal - minRailOneWay * tripFactor * people);
      railAdvice = {
        action: 'buy_early',
        verdictBadge: '早特受付中・今が買い時',
        tileShortBadge: '早特時',
        headline: `${earlyBrandName}の締切間近！通常より約${formatYen(savings)}安く今予約がお得`,
        reason: `出発14日前を切ると通常指定席（${formatYen(regularTotal)}）に戻ります。割引席数には限りがあるため、今のうちの予約がおすすめです。`,
        estimatedSavingsYen: savings > 0 ? savings : undefined,
        nextTimingUrl: earlyBrandUrl,
      };
    } else if (!isBeforeRelease) {
      const rate = bothShinkansen ? (season.type === 'peak' ? 0.9 : 0.82) : (season.type === 'peak' ? 0.93 : 0.89);
      minRailOneWay = Math.max(railPlan!.minFreeSeatOneWayYen, roundTo100(regularOneWay * rate));
      railTierLabel = '早特21/28 割引価格';
      railBasisLabel = `あと${daysUntilDepart}日（発売中・早特21/28帯） / ${season.label}`;
      const savings = Math.max(0, regularTotal - minRailOneWay * tripFactor * people);
      railAdvice = {
        action: 'buy_early',
        verdictBadge: '早特受付中・今が買い時',
        tileShortBadge: '早特時',
        headline: `発売中＆${earlyBrandName}が狙えるベスト期間！今すぐ予約がお得`,
        reason: `通常指定席より約${formatYen(savings)}安くなる早特が利用可能な時期です。早特枠は先着で埋まるため早めの予約がおすすめです。`,
        estimatedSavingsYen: savings > 0 ? savings : undefined,
        nextTimingUrl: earlyBrandUrl,
      };
    } else {
      const rate = bothShinkansen ? (season.type === 'peak' ? 0.9 : 0.8) : (season.type === 'peak' ? 0.93 : 0.88);
      minRailOneWay = Math.max(railPlan!.minFreeSeatOneWayYen, roundTo100(regularOneWay * rate));
      railTierLabel = '発売前（早特見込み価格）';
      railBasisLabel = `あと${daysUntilDepart}日（発売前・${formatShortMd(releaseDateStr)} 10:00発売） / ${season.label}`;
      const savings = Math.max(0, regularTotal - minRailOneWay * tripFactor * people);
      const notifyPre = preAtMs > nowMs;
      railAdvice = {
        action: 'wait_release',
        verdictBadge: '発売開始待ち（予約前）',
        tileShortBadge: '発売待',
        headline: `まだ発売前！${formatShortMd(preDateStr)} 14:00事前申込・${formatShortMd(releaseDateStr)} 10:00発売待ち`,
        reason: `JR指定席は1ヶ月前10:00発売（あと${daysUntilRelease}日）。まだ購入できないため、事前申込・発売開始に合わせて${earlyBrandName}を狙うと通常より約${formatYen(savings)}お得です。`,
        estimatedSavingsYen: savings > 0 ? savings : undefined,
        nextTimingLabel: notifyPre
          ? `事前申込開始: ${formatShortMd(preDateStr)} 14:00`
          : `一般発売開始: ${formatShortMd(releaseDateStr)} 10:00`,
        nextTimingIso: notifyPre ? preAtIso : releaseAtIso,
        nextTimingTitle: notifyPre
          ? `【新幹線事前申込】${fromSt.name}→${toSt.name}（${earlyBrandName}狙い）`
          : `【新幹線10時打ち】${fromSt.name}→${toSt.name} 指定席発売開始`,
        nextTimingUrl: earlyBrandUrl,
      };
    }

    const seaAddMin = involvesNonOkinawaIslandSeaCross && activeRemoteIsland ? activeRemoteIsland.seaMinutes + 25 : 0;
    const seaAddFareOneWay = involvesNonOkinawaIslandSeaCross && activeRemoteIsland ? activeRemoteIsland.seaOneWayFareYen : 0;
    const perPersonMin = (minRailOneWay + seaAddFareOneWay) * tripFactor;
    const perPersonMax = (maxRailOneWay + seaAddFareOneWay) * tripFactor;
    const totalMin = perPersonMin * people;
    const totalMax = perPersonMax * people;
    const oneWayMinTotal = (minRailOneWay + seaAddFareOneWay) * people;
    const oneWayMaxTotal = (maxRailOneWay + seaAddFareOneWay) * people;
    const railRegularDisplay =
      daysUntilDepart >= 14 && (regularTotal + seaAddFareOneWay * tripFactor * people) - totalMin >= 1000
        ? regularTotal + seaAddFareOneWay * tripFactor * people
        : undefined;
    const benchmarkForTime = findRailRouteBenchmark(fromSt.id, toSt.id);
    const rideMinutes = benchmarkForTime
      ? benchmarkForTime.rideMinutes
      : railPlan!.rideMinutes;
    const totalMinutes =
      rideMinutes + hubs.fromStation.accessMinutes + hubs.toStation.accessMinutes + seaAddMin;

    shinkansenEstimate = {
      mode: 'shinkansen',
      label: involvesNonOkinawaIslandSeaCross && activeRemoteIsland
        ? `${bothShinkansen ? '新幹線' : 'JR'}＋${activeRemoteIsland.vesselLabel}`
        : bothShinkansen
        ? '新幹線（JR＋新幹線指定席）'
        : 'JR（在来線・特急＋新幹線）',
      available: true,
      totalPriceYen: totalMin,
      totalPriceMaxYen: totalMax,
      oneWayPriceYen: oneWayMinTotal,
      oneWayPriceMaxYen: oneWayMaxTotal,
      oneWayPerPersonPriceYen: minRailOneWay + seaAddFareOneWay,
      perPersonPriceYen: perPersonMin,
      perPersonPriceMaxYen: perPersonMax,
      durationMinutes: totalMinutes,
      durationLabel: formatDuration(totalMinutes),
      headline:
        oneWayMinTotal === oneWayMaxTotal
          ? formatYen(oneWayMinTotal)
          : `${formatYen(oneWayMinTotal)}〜${formatYen(oneWayMaxTotal)}`,
      subline:
        people > 1
          ? `${railTierLabel} 1人片道 ${formatYen(minRailOneWay + seaAddFareOneWay)}〜${
              query.roundTrip ? `（往復 ${formatYen(totalMin)}〜）` : ''
            }`
          : query.roundTrip
          ? `${railTierLabel}（往復 ${formatYen(totalMin)}〜${formatYen(totalMax)}）`
          : `${railTierLabel}（${formatShortMd(releaseDateStr)} 10:00発売対象）`,
      routeSummary:
        involvesNonOkinawaIslandSeaCross && activeRemoteIsland
          ? `${fromSt.name} → ${toSt.name} → ${activeRemoteIsland.mainlandPortName}（${activeRemoteIsland.vesselLabel}）→ ${activeRemoteIsland.label}`
          : railPlan!.transferStations.length > 0
          ? `${fromSt.name} ⇄ ${toSt.name}（${railPlan!.transferStations.slice(0, 2).join('・')}乗換）`
          : `${fromSt.name} ⇄ ${toSt.name}`,
      lastMileNote:
        involvesNonOkinawaIslandSeaCross && activeRemoteIsland
          ? `本土側: ${fromPlace.name}→${fromSt.name}(約${hubs.fromStation.accessMinutes}分) / 海路: ${activeRemoteIsland.mainlandPortName}→${activeRemoteIsland.label}(${activeRemoteIsland.vesselLabel} 約${formatDuration(activeRemoteIsland.seaMinutes)}・片道目安${formatYen(activeRemoteIsland.seaOneWayFareYen)})`
          : `出発側: ${fromPlace.name}→${fromSt.name}(約${hubs.fromStation.accessMinutes}分) / 到着側: ${toSt.name}→${toPlace.name}(約${hubs.toStation.accessMinutes}分)`,
      pricingBasisLabel: benchmarkForTime
        ? railBasisLabel
        : `${railBasisLabel} / 路線グラフ(${railPlan!.totalKm}km)`,
      daysUntilDepart,
      priceTierLabel: railTierLabel,
      regularTotalPriceYen: railRegularDisplay,
      bookingAdvice: railAdvice,
      matchedSale: matchedRailSale,
      highlights: [
        `${railPlan!.lineSummary}（実営業キロ 約${railPlan!.totalKm}km）`,
        `指定日片道目安 ${formatYen(minRailOneWay)}${minRailOneWay !== maxRailOneWay ? `〜${formatYen(maxRailOneWay)}` : ''}/片道`,
      ],
      cautionNote: '繁忙期は指定席＋200〜400円変動。駅からのバス・在来線運賃は別途',
    };
  }

  // 4. 高速バス（全国道路ネットワークDB使用：最寄り出発BT ⇄ 最寄り到着BT + ラストワンマイル）
  const fromBus = hubs.fromBusHub.node;
  const toBus = hubs.toBusHub.node;
  const busRoadPlan = findShortestRoadRoute(fromBus.id, toBus.id);
  const isSameBusHub = fromBus.id === toBus.id;
  const busRoadKm = busRoadPlan && busRoadPlan.roadKm > 0 ? Math.round(busRoadPlan.roadKm) : Math.round(directRoadKm);
  const isTooShortForBus = isSameBusHub || busRoadKm < 50;
  const fromBusPref =
    fromPlace.prefecture && fromPlace.prefecture !== '日本'
      ? fromPlace.prefecture
      : fromBus.prefecture;
  const toBusPref =
    toPlace.prefecture && toPlace.prefecture !== '日本'
      ? toPlace.prefecture
      : toBus.prefecture;
  const hasDirectBus = !isTooShortForBus && hasDirectHighwayBus(fromBusPref, toBusPref, busRoadKm);

  let busEstimate: TransportEstimate;
  if (!hasDirectBus) {
    busEstimate = {
      mode: 'bus',
      label: '高速バス（昼行・夜行）',
      available: false,
      unavailableReason: isSameBusHub
        ? `最寄りバスターミナルが同一（${fromBus.name}）のため都市間高速バスの対象外です（JR在来線または自家用車をご利用ください）`
        : busRoadKm < 50
        ? `道路距離 約${busRoadKm}kmの近距離エリアのため都市間高速バスの運行はありません（自家用車またはJR在来線をご利用ください）`
        : involvesOkinawa
        ? '沖縄発着の本土直通高速バスはありません'
        : involvesHokkaidoCross
        ? '本州・北海道間の直通高速バス設定はありません'
        : `${fromBusPref} ⇄ ${toBusPref} を直接結ぶ高速バス路線はありません`,
      totalPriceYen: 0,
      perPersonPriceYen: 0,
      durationMinutes: 0,
      durationLabel: '—',
      headline: isTooShortForBus ? '近距離・在来線/マイカー推奨' : '直通高速バスなし',
      subline: isTooShortForBus
        ? '近距離のため都市間高速バスは運行されていません。自家用車（マイカー）またはJR在来線のご利用が最適です'
        : '大阪・東京・名古屋等での乗り継ぎ、または新幹線・自家用車をご検討ください',
      routeSummary: isTooShortForBus ? '近距離・高速バスなし' : '直通路線なし',
      highlights: [
        isTooShortForBus
          ? `道路距離 約${busRoadKm}km（都市間高速バス運行外）`
          : involvesOkinawa || involvesHokkaidoCross
          ? '海越え長距離区間'
          : `${fromBusPref}⇄${toBusPref}間の定期直通路線なし`,
      ],
    };
  } else {
    const baseBusMinOneWay = Math.min(
      11500,
      Math.max(1800, Math.round((1300 + busRoadKm * 9.5) / 100) * 100)
    );
    const baseBusMaxOneWay = Math.min(
      16500,
      Math.max(baseBusMinOneWay + 2000, Math.round((2400 + busRoadKm * 15.5) / 100) * 100)
    );
    const busSeasonMul = season.type === 'peak' ? 1.38 : season.type === 'weekend' ? 1.16 : 1.0;
    const regularBusOneWay = roundTo100(baseBusMinOneWay * 1.25 * busSeasonMul);
    const regularBusTotal = regularBusOneWay * tripFactor * people;

    const willerDateStr = subtractMonthsJrRule(safeDepartDate, 2);
    const jrBusDateStr = addDaysYmd(subtractMonthsJrRule(safeDepartDate, 1), -1);
    const willerAtIso = `${willerDateStr}T10:00:00+09:00`;
    const willerAtMs = new Date(willerAtIso).getTime();
    const daysUntilWiller = Math.max(0, diffDaysYmd(todayJst, willerDateStr));
    const isBusBeforeRelease = daysUntilDepart >= 61 && willerAtMs > nowMs;

    let busMinOneWay: number;
    let busMaxOneWay: number;
    let busTierLabel: string;
    let busBasisLabel: string;
    let busAdvice: BookingAdvice;
    const matchedBusSale =
      daysUntilDepart >= 14 ? findMatchedBusSale(sales, safeDepartDate, nowMs) : null;

    if (daysUntilDepart <= 6) {
      busMinOneWay = roundTo100(baseBusMinOneWay * 1.25 * busSeasonMul);
      busMaxOneWay = Math.max(
        busMinOneWay + 2000,
        roundTo100(baseBusMaxOneWay * 1.2 * busSeasonMul)
      );
      busTierLabel = '直前・通常価格';
      busBasisLabel = `あと${daysUntilDepart}日（早割締切・直前運賃帯） / ${season.label}`;
      busAdvice = {
        action: 'buy_now',
        verdictBadge: '通常価格・今すぐ確保',
        tileShortBadge: '今確保',
        headline: '早割終了＆直前値上がり帯。空席があるうちに確保推奨',
        reason: `出発まであと${daysUntilDepart}日は直前変動で運賃が上がりやすく、3列独立シート等から順に満席になります。`,
      };
    } else if (daysUntilDepart <= 20) {
      busMinOneWay = roundTo100(baseBusMinOneWay * 1.06 * busSeasonMul);
      busMaxOneWay = Math.max(
        busMinOneWay + 2000,
        roundTo100(baseBusMaxOneWay * 1.06 * busSeasonMul)
      );
      busTierLabel = '通常〜準早割価格';
      busBasisLabel = `あと${daysUntilDepart}日（準早割〜通常帯） / ${season.label}`;
      busAdvice = {
        action: 'buy_now',
        verdictBadge: '値上がり前に確保',
        tileShortBadge: '今確保',
        headline: '早割枠が減少中。直前値上がり前の予約がおすすめ',
        reason: `出発日が近づくほど段階的に値上がりする傾向があるため、予定が決まっていれば早めの予約が安心です。`,
      };
    } else if (!isBusBeforeRelease) {
      busMinOneWay = roundTo100(baseBusMinOneWay * 0.82 * busSeasonMul);
      busMaxOneWay = Math.max(
        busMinOneWay + 2000,
        roundTo100(baseBusMaxOneWay * 0.92 * busSeasonMul)
      );
      busTierLabel = '早割適用価格';
      busBasisLabel = `あと${daysUntilDepart}日（早割ベスト帯） / ${season.label}`;
      const savings = Math.max(0, regularBusTotal - busMinOneWay * tripFactor * people);
      const isBusSaleLive = matchedBusSale && getSaleStatus(matchedBusSale, nowMs) === 'live';
      busAdvice = {
        action: isBusSaleLive ? 'sale_live' : 'buy_early',
        verdictBadge: isBusSaleLive ? '早割セール実施中' : '早割受付中・今が買い時',
        tileShortBadge: isBusSaleLive ? 'セール中' : '早割時',
        headline: `早割で直前通常より約${formatYen(savings)}お得！今が予約の狙い目`,
        reason: isBusSaleLive
          ? `${matchedBusSale!.carrierName}で早割企画が公開中。人気座席ランクは早割から埋まるため、今のうちに予約するのがベストです。`
          : `WILLERやJR高速バスの早割枠が予約可能な時期です。直前になると段階的に高くなるため早めの確保がお得です。`,
        estimatedSavingsYen: savings > 0 ? savings : undefined,
        nextTimingUrl: matchedBusSale?.officialUrl ?? 'https://travel.willer.co.jp/',
      };
    } else {
      busMinOneWay = roundTo100(baseBusMinOneWay * 0.78 * busSeasonMul);
      busMaxOneWay = Math.max(
        busMinOneWay + 2000,
        roundTo100(baseBusMaxOneWay * 0.88 * busSeasonMul)
      );
      busTierLabel = '発売前（早割見込み価格）';
      busBasisLabel = `あと${daysUntilDepart}日（発売前・WILLER ${formatShortMd(willerDateStr)}頃発売） / ${season.label}`;
      const savings = Math.max(0, regularBusTotal - busMinOneWay * tripFactor * people);
      busAdvice = {
        action: 'wait_release',
        verdictBadge: '発売開始待ちが最安',
        tileShortBadge: '発売待',
        headline: `今は待って、${formatShortMd(willerDateStr)}頃のWILLER発売・早割枠を狙うのがお得`,
        reason: `主要高速バスは2ヶ月前（WILLERあと${daysUntilWiller}日）・1ヶ月と1日前（JRバス ${formatShortMd(jrBusDateStr)} 10:00）から発売開始。発売直後の早割枠なら通常より約${formatYen(savings)}安くなります。`,
        estimatedSavingsYen: savings > 0 ? savings : undefined,
        nextTimingLabel: `WILLER発売目安: ${formatShortMd(willerDateStr)} 10:00（あと${daysUntilWiller}日）`,
        nextTimingIso: willerAtIso,
        nextTimingTitle: `【予約開始】WILLER高速バス発売開始（${fromBus.city}→${toBus.city}）`,
        nextTimingUrl: 'https://travel.willer.co.jp/',
      };
    }

    const seaAddMin = involvesNonOkinawaIslandSeaCross && activeRemoteIsland ? activeRemoteIsland.seaMinutes + 25 : 0;
    const seaAddFareOneWay = involvesNonOkinawaIslandSeaCross && activeRemoteIsland ? activeRemoteIsland.seaOneWayFareYen : 0;
    const perPersonMin = (busMinOneWay + seaAddFareOneWay) * tripFactor;
    const perPersonMax = (busMaxOneWay + seaAddFareOneWay) * tripFactor;
    const totalMin = perPersonMin * people;
    const totalMax = perPersonMax * people;
    const oneWayMinTotal = (busMinOneWay + seaAddFareOneWay) * people;
    const oneWayMaxTotal = (busMaxOneWay + seaAddFareOneWay) * people;
    const busRegularDisplay =
      daysUntilDepart >= 21 && (regularBusTotal + seaAddFareOneWay * tripFactor * people) - totalMin >= 1000
        ? regularBusTotal + seaAddFareOneWay * tripFactor * people
        : undefined;
    const busMinutes =
      (busRoadPlan && busRoadPlan.driveMinutes > 0
        ? Math.round(busRoadPlan.driveMinutes * 1.12) + 20
        : Math.round((busRoadKm / 65) * 60 + 20)) +
      hubs.fromBusHub.accessMinutes +
      hubs.toBusHub.accessMinutes +
      seaAddMin;

    busEstimate = {
      mode: 'bus',
      label: involvesNonOkinawaIslandSeaCross && activeRemoteIsland
        ? `高速バス＋${activeRemoteIsland.vesselLabel}`
        : busRoadKm >= 380
        ? '高速バス（夜行・3列/4列）'
        : '高速バス（昼行便）',
      available: true,
      totalPriceYen: totalMin,
      totalPriceMaxYen: totalMax,
      oneWayPriceYen: oneWayMinTotal,
      oneWayPriceMaxYen: oneWayMaxTotal,
      oneWayPerPersonPriceYen: busMinOneWay + seaAddFareOneWay,
      perPersonPriceYen: perPersonMin,
      perPersonPriceMaxYen: perPersonMax,
      durationMinutes: busMinutes,
      durationLabel: formatDuration(busMinutes),
      headline: `${formatYen(oneWayMinTotal)}〜${formatYen(oneWayMaxTotal)}`,
      subline:
        people > 1
          ? `${busTierLabel} 1人片道 ${formatYen(busMinOneWay + seaAddFareOneWay)}〜${
              query.roundTrip ? `（往復 ${formatYen(totalMin)}〜）` : ''
            }`
          : query.roundTrip
          ? `${busTierLabel}（往復 ${formatYen(totalMin)}〜${formatYen(totalMax)}）`
          : `${busTierLabel}（ターミナル間目安）`,
      routeSummary:
        involvesNonOkinawaIslandSeaCross && activeRemoteIsland
          ? `${fromBus.name} → ${toBus.name} → ${activeRemoteIsland.mainlandPortName}（${activeRemoteIsland.vesselLabel}）→ ${activeRemoteIsland.label}`
          : `${fromBus.name} ⇄ ${toBus.name}`,
      lastMileNote:
        involvesNonOkinawaIslandSeaCross && activeRemoteIsland
          ? `本土側: ${fromPlace.name}→${fromBus.city}(約${hubs.fromBusHub.accessMinutes}分) / 海路: ${activeRemoteIsland.mainlandPortName}→${activeRemoteIsland.label}(${activeRemoteIsland.vesselLabel} 約${formatDuration(activeRemoteIsland.seaMinutes)}・片道目安${formatYen(activeRemoteIsland.seaOneWayFareYen)})`
          : `出発側: ${fromPlace.name}→${fromBus.city}(約${hubs.fromBusHub.accessMinutes}分) / 到着側: ${toBus.city}→${toPlace.name}(約${hubs.toBusHub.accessMinutes}分)`,
      pricingBasisLabel: busBasisLabel,
      daysUntilDepart,
      priceTierLabel: busTierLabel,
      regularTotalPriceYen: busRegularDisplay,
      bookingAdvice: busAdvice,
      matchedSale: matchedBusSale,
      highlights: [
        busRoadKm >= 380 ? '夜行便なら現地1泊分の宿代を節約可能' : '乗り換えなしで中心部へ直行',
        'WILLERは2ヶ月前 / JRバスは1ヶ月と1日前10:00発売',
      ],
      cautionNote: '週末・連休前夜は価格が上がりやすく早割枠から埋まります',
    };
  }

  return [flightEstimate, shinkansenEstimate, busEstimate, carEstimate];
}
