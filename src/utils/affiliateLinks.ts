import affiliatesRaw from '../data/affiliates.json';
import { hasDirectHighwayBus } from '../data/busRoutes';
import { hasDirectFlight } from '../data/flightRoutes';
import {
  findRakutenCarStationBcid,
  isRakutenAnaPackSupportedAirport,
  toRakutenAirportCode,
  toRakutenPrefCode,
} from '../data/rakutenCodes';
import { AffiliatePartner, PlacePoint, ResolvedRouteHubs, TripQuery } from '../types';
import { calcDistanceKm } from './hubResolver';
import { addDaysYmd, diffDaysYmd, getTodayJstYmd, parseIsoDateParts } from './releaseDateCalculator';

export interface BusReferenceDateResult {
  date: string;
  isShifted: boolean;
  shortLabel: string;
}

/**
 * 高速バスは1ヶ月〜2ヶ月前からしか発売されないため、29日以上先の日付の場合は
 * 直近（14〜20日後）の同じ曜日にシフトして時刻・相場が0件にならないようにする。
 */
export function resolveBusReferenceDate(
  departDate: string,
  nowMs: number = Date.now()
): BusReferenceDateResult {
  const today = getTodayJstYmd(nowMs);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(departDate)) {
    const fallback = addDaysYmd(today, 14);
    return { date: fallback, isShifted: true, shortLabel: formatShortMd(fallback) };
  }
  const diff = diffDaysYmd(today, departDate);
  if (diff <= 28) {
    return { date: departDate, isShifted: false, shortLabel: formatShortMd(departDate) };
  }
  const targetParts = parseIsoDateParts(departDate);
  const baseDate = addDaysYmd(today, 14);
  const baseParts = parseIsoDateParts(baseDate);
  if (!targetParts || !baseParts) {
    return { date: baseDate, isShifted: true, shortLabel: formatShortMd(baseDate) };
  }
  const targetDow = new Date(Date.UTC(targetParts.year, targetParts.month - 1, targetParts.day)).getUTCDay();
  const baseDow = new Date(Date.UTC(baseParts.year, baseParts.month - 1, baseParts.day)).getUTCDay();
  const delta = (targetDow - baseDow + 7) % 7;
  const shifted = addDaysYmd(baseDate, delta);
  return {
    date: shifted,
    isShifted: true,
    shortLabel: formatShortMd(shifted),
  };
}

const affiliates = affiliatesRaw as AffiliatePartner[];

export interface RakutenLinkBuildResult {
  rawUrl: string;
  prefillSummary: string;
  isPrefilled: boolean;
  ctaLabel: string;
  shiftedDateLabel?: string;
}

export interface ResolvedAffiliateLink {
  partner: AffiliatePartner;
  url: string;
  prefillSummary: string;
  isPrefilled: boolean;
  ctaLabel: string;
  shiftedDateLabel?: string;
}

function pad2(value: number | string): string {
  return String(value).padStart(2, '0');
}

function formatShortMd(dateStr: string): string {
  const [, m, d] = dateStr.split('-');
  return `${Number(m)}/${Number(d)}`;
}

function shortPlaceName(name: string): string {
  return name.replace(/（.*）/, '').trim() || name;
}

function shortPrefName(prefecture: string, fallback: string): string {
  return prefecture && prefecture !== '日本' ? prefecture : shortPlaceName(fallback);
}

/**
 * 1. 楽天トラベル（宿・ホテル）
 * UTF-8対応の新検索エンドポイントに目的地の緯度経度（秒単位 f_ido / f_kdo）と日付・人数を自動入力する。
 */
export function buildRakutenHotelLinkInfo(
  to: PlacePoint,
  query: TripQuery
): RakutenLinkBuildResult {
  const checkin = query.departDate;
  const checkout = addDaysYmd(checkin, Math.max(1, query.nights || 1));
  const [ciY, ciM, ciD] = checkin.split('-');
  const [coY, coM, coD] = checkout.split('-');
  const people = Math.max(1, query.people);

  const params = new URLSearchParams({
    f_dai: 'japan',
    f_nen1: ciY,
    f_tuki1: String(Number(ciM)),
    f_hi1: String(Number(ciD)),
    f_nen2: coY,
    f_tuki2: String(Number(coM)),
    f_hi2: String(Number(coD)),
    f_heya_su: '1',
    f_otona_su: String(people),
    f_sort: 'hotel',
  });

  const hasCoords = Number.isFinite(to.lat) && Number.isFinite(to.lng) && to.lat !== 0 && to.lng !== 0;
  const prefCode = toRakutenPrefCode(to.prefecture) ?? toRakutenPrefCode(to.name);

  if (hasCoords) {
    // f_datumType や f_latitude / f_longitude を付けると楽天側で400エラーになるため、秒単位の f_ido / f_kdo のみ渡す
    params.set('f_ido', (to.lat * 3600).toFixed(2));
    params.set('f_kdo', (to.lng * 3600).toFixed(2));
    params.set('f_km', '10');
  } else if (prefCode) {
    params.set('f_chu', prefCode);
  } else {
    return {
      rawUrl: 'https://travel.rakuten.co.jp/',
      prefillSummary: 'トップページから条件を指定',
      isPrefilled: false,
      ctaLabel: '宿・ホテルを見る →',
    };
  }

  return {
    rawUrl: `https://search.travel.rakuten.co.jp/ds/vacant/searchVacant/?${params.toString()}`,
    prefillSummary: `${shortPlaceName(to.name)}周辺・${formatShortMd(checkin)}〜${formatShortMd(checkout)}・${people}名`,
    isPrefilled: true,
    ctaLabel: '空室・料金を見る →',
  };
}

/**
 * 2. 楽天トラベル（航空券＋宿 楽パック）
 * 発着空港・宿泊県・往復搭乗日・チェックイン/アウト日・人数を自動入力する。
 */
export function buildRakutenPackLinkInfo(
  to: PlacePoint,
  query: TripQuery,
  hubs?: ResolvedRouteHubs
): RakutenLinkBuildResult {
  if (!hubs) {
    return {
      rawUrl: 'https://travel.rakuten.co.jp/package/',
      prefillSummary: 'トップページから空港・日付を指定',
      isPrefilled: false,
      ctaLabel: '航空券＋宿を見る →',
    };
  }

  const fromCode = toRakutenAirportCode(hubs.fromAirport.node.code);
  const toCode = toRakutenAirportCode(hubs.toAirport.node.code);
  const toPrefCode =
    toRakutenPrefCode(to.prefecture) ??
    toRakutenPrefCode(hubs.toAirport.node.prefecture) ??
    toRakutenPrefCode(to.name);
  const airportDistanceKm = calcDistanceKm(hubs.fromAirport.node, hubs.toAirport.node);
  const isSameIslandShortHaul =
    hubs.fromAirport.node.islandGroup === hubs.toAirport.node.islandGroup &&
    airportDistanceKm < 350;

  if (!fromCode || !toCode || fromCode === toCode) {
    return {
      rawUrl: 'https://travel.rakuten.co.jp/package/',
      prefillSummary: '近距離・同一空港のためトップから条件指定',
      isPrefilled: false,
      ctaLabel: '航空券＋宿を見る →',
    };
  }

  if (!hasDirectFlight(hubs.fromAirport.node.code, hubs.toAirport.node.code)) {
    return {
      rawUrl: 'https://travel.rakuten.co.jp/package/',
      prefillSummary: '直行便なし（トップから空港・日程を指定）',
      isPrefilled: false,
      ctaLabel: '航空券＋宿を見る →',
    };
  }

  if (
    !isRakutenAnaPackSupportedAirport(hubs.fromAirport.node.code) ||
    !isRakutenAnaPackSupportedAirport(hubs.toAirport.node.code)
  ) {
    return {
      rawUrl: 'https://travel.rakuten.co.jp/package/',
      prefillSummary: 'この空港はトップから航空会社・日程を指定',
      isPrefilled: false,
      ctaLabel: '航空券＋宿を見る →',
    };
  }

  if (isSameIslandShortHaul || !toPrefCode) {
    return {
      rawUrl: 'https://travel.rakuten.co.jp/package/',
      prefillSummary: isSameIslandShortHaul
        ? 'この区間はトップから空港・日程を指定'
        : 'トップページから空港・日付を指定',
      isPrefilled: false,
      ctaLabel: '航空券＋宿を見る →',
    };
  }

  const checkin = query.departDate;
  const checkout = addDaysYmd(checkin, Math.max(1, query.nights || 1));
  const [ciY, ciM, ciD] = checkin.split('-');
  const [coY, coM, coD] = checkout.split('-');
  const people = Math.max(1, query.people);

  const params = new URLSearchParams({
    viewtype: '2',
    searchType: 'hotel',
    fZenpakuCheck: '1',
    fDptab: '1',
    dHatuToujyouYy: ciY,
    dHatuToujyouMm: pad2(Number(ciM)),
    dHatuToujyouDd: pad2(Number(ciD)),
    dTyakuToujyouYy: coY,
    dTyakuToujyouMm: pad2(Number(coM)),
    dTyakuToujyouDd: pad2(Number(coD)),
    cdHatuKuukou: fromCode,
    cdTyakuKuukou: toCode,
    cdHatuKuukouHukuro: toCode,
    cdTyakuKuukouHukuro: fromCode,
    cdTomariTiikiKen: toPrefCode,
    suTomariHeya: '1',
    suOtona: String(people),
    dCheckInYy: ciY,
    dCheckInMm: pad2(Number(ciM)),
    dCheckInDd: pad2(Number(ciD)),
    dCheckOutYy: coY,
    dCheckOutMm: pad2(Number(coM)),
    dCheckOutDd: pad2(Number(coD)),
  });

  const fromLabel = shortPlaceName(hubs.fromAirport.node.name);
  const toLabel = shortPlaceName(hubs.toAirport.node.name);

  return {
    rawUrl: `https://package.travel.rakuten.co.jp/front/app/s/gfs100/direction2?${params.toString()}`,
    prefillSummary: `${fromLabel}⇄${toLabel}・${formatShortMd(checkin)}〜${formatShortMd(checkout)}・${people}名`,
    isPrefilled: true,
    ctaLabel: '航空券＋宿を見る →',
  };
}

/**
 * 3. 楽天トラベル（高速バス・観光バス）
 * 出発都道府県・到着都道府県・乗車日（startYear/startMonth/startDay）・人数を自動入力する。
 */
export function buildRakutenBusLinkInfo(
  from: PlacePoint,
  to: PlacePoint,
  query: TripQuery
): RakutenLinkBuildResult {
  const fromPrefCode = toRakutenPrefCode(from.prefecture) ?? toRakutenPrefCode(from.name);
  const toPrefCode = toRakutenPrefCode(to.prefecture) ?? toRakutenPrefCode(to.name);

  if (!fromPrefCode || !toPrefCode) {
    return {
      rawUrl: 'https://travel.rakuten.co.jp/bus/',
      prefillSummary: 'トップページから乗車地・日付を指定',
      isPrefilled: false,
      ctaLabel: '空席・料金を見る →',
    };
  }

  const straightKm = calcDistanceKm(from, to);
  if (!hasDirectHighwayBus(from.prefecture, to.prefecture, straightKm)) {
    return {
      rawUrl: 'https://travel.rakuten.co.jp/bus/',
      prefillSummary: '直通路線なし（乗継地から検索）',
      isPrefilled: false,
      ctaLabel: '空席・料金を見る →',
    };
  }

  const refDate = resolveBusReferenceDate(query.departDate);
  const [y, m, d] = refDate.date.split('-');
  const people = Math.max(1, query.people);

  const params = new URLSearchParams({
    f_dpcpcd: fromPrefCode,
    f_dpctcd: 'ALL',
    f_dscpcd: toPrefCode,
    f_dsctcd: 'ALL',
    adult: String(people),
    child: '0',
    startYear: y,
    startMonth: String(Number(m)),
    startDay: String(Number(d)),
  });

  return {
    rawUrl: `https://bus.travel.rakuten.co.jp/bus/SearchOpenSeatAction.do?${params.toString()}`,
    prefillSummary: refDate.isShifted
      ? `${shortPrefName(from.prefecture, from.name)}→${shortPrefName(to.prefecture, to.name)}・${refDate.shortLabel}発(同曜日で相場表示)・${people}名`
      : `${shortPrefName(from.prefecture, from.name)}→${shortPrefName(to.prefecture, to.name)}・${refDate.shortLabel}発・${people}名`,
    isPrefilled: true,
    ctaLabel: '空席・料金を見る →',
    shiftedDateLabel: refDate.isShifted ? refDate.shortLabel : undefined,
  };
}

function toBushikakuPrefSlug(prefOrName: string): string | null {
  const code = toRakutenPrefCode(prefOrName);
  if (!code) return null;
  if (code === 'kouchi') return 'kochi';
  if (code === 'ooita') return 'oita';
  return code;
}

/**
 * バス比較なび（全国横断比較：地方路線・発車オ〜ライ・JRバス等をまとめて比較）
 */
export function buildBushikakuBusUrl(
  from: PlacePoint,
  to: PlacePoint,
  query: TripQuery
): { url: string; isPrefilled: boolean; shiftedDateLabel?: string } {
  const fromPrefCode = toBushikakuPrefSlug(from.prefecture) ?? toBushikakuPrefSlug(from.name);
  const toPrefCode = toBushikakuPrefSlug(to.prefecture) ?? toBushikakuPrefSlug(to.name);
  const straightKm = calcDistanceKm(from, to);

  if (!fromPrefCode || !toPrefCode || !hasDirectHighwayBus(from.prefecture, to.prefecture, straightKm)) {
    return { url: 'https://www.bushikaku.net/', isPrefilled: false };
  }

  const refDate = resolveBusReferenceDate(query.departDate);
  const yyyymmdd = refDate.date.replace(/-/g, '');
  return {
    url: `https://www.bushikaku.net/search/${fromPrefCode}_${toPrefCode}/${yyyymmdd}/`,
    isPrefilled: true,
    shiftedDateLabel: refDate.isShifted ? refDate.shortLabel : undefined,
  };
}

/**
 * 4. 楽天トラベル（レンタカー）
 * 目的地の最寄り駅（新幹線・主要駅が近い場合）または最寄り空港を受け取り場所として設定し、
 * 貸出日時（10:00）・返却日時（18:00）を2桁ゼロ埋めで自動入力する。
 */
export function buildRakutenCarLinkInfo(
  query: TripQuery,
  hubs?: ResolvedRouteHubs
): RakutenLinkBuildResult {
  if (!hubs) {
    return {
      rawUrl: 'https://travel.rakuten.co.jp/cars/',
      prefillSummary: 'トップページから受取場所・日時を指定',
      isPrefilled: false,
      ctaLabel: '空車・料金を見る →',
    };
  }

  const pickupDate = query.departDate;
  const returnDate =
    query.nights > 0 ? addDaysYmd(pickupDate, query.nights) : pickupDate;
  const [gY, gM, gD] = pickupDate.split('-');
  const [bY, bM, bD] = returnDate.split('-');

  const stationBcid = findRakutenCarStationBcid(hubs.toStation.node.name);
  const useStation =
    stationBcid !== null && hubs.toStation.distanceKm <= hubs.toAirport.distanceKm;

  const params = new URLSearchParams({
    type: '1',
    subtype: useStation ? '2' : '1',
    goflg: '0',
    gdatey: gY,
    gdatem: pad2(Number(gM)),
    gdated: pad2(Number(gD)),
    gtimeh: '10',
    gtimem: '00',
    bdatey: bY,
    bdatem: pad2(Number(bM)),
    bdated: pad2(Number(bD)),
    btimeh: '18',
    btimem: '00',
    num: '30',
    display: '0',
  });

  let pickupLabel: string;
  if (useStation && stationBcid) {
    params.set('bcid', stationBcid);
    const stName = hubs.toStation.node.name === '大阪駅' ? '新大阪駅' : hubs.toStation.node.name;
    pickupLabel = `${stName}受取`;
  } else {
    params.set('airport', toRakutenAirportCode(hubs.toAirport.node.code));
    pickupLabel = `${shortPlaceName(hubs.toAirport.node.name)}受取`;
  }

  const dateRangeLabel =
    pickupDate === returnDate
      ? `${formatShortMd(pickupDate)} 10時〜18時`
      : `${formatShortMd(pickupDate)} 10時〜${formatShortMd(returnDate)} 18時`;

  return {
    rawUrl: `https://cars.travel.rakuten.co.jp/cars/rcf010a.do?${params.toString()}`,
    prefillSummary: `${pickupLabel}・${dateRangeLabel}`,
    isPrefilled: true,
    ctaLabel: '空車・料金を見る →',
  };
}

function buildRakutenLinkInfo(
  partnerId: string,
  from: PlacePoint,
  to: PlacePoint,
  query: TripQuery,
  hubs?: ResolvedRouteHubs
): RakutenLinkBuildResult {
  if (partnerId === 'rakuten-hotel') {
    return buildRakutenHotelLinkInfo(to, query);
  }
  if (partnerId === 'rakuten-pack') {
    return buildRakutenPackLinkInfo(to, query, hubs);
  }
  if (partnerId === 'rakuten-bus') {
    return buildRakutenBusLinkInfo(from, to, query);
  }
  if (partnerId === 'rakuten-car') {
    return buildRakutenCarLinkInfo(query, hubs);
  }
  return {
    rawUrl: 'https://travel.rakuten.co.jp/',
    prefillSummary: '',
    isPrefilled: false,
    ctaLabel: '空室・料金を見る →',
  };
}

/** 楽天トラベル単体の指定用途リンク（アフィリエイト経由） */
export function buildDirectRakutenTravelUrl(targetUrl: string): string {
  return `https://hb.afl.rakuten.co.jp/hgc/58fb598b.0ed2da59.58fb598c.27018da5/?pc=${encodeURIComponent(targetUrl)}&link_type=picttext`;
}

/** 有効化済み（enabled: true）のアフィリエイト導線リンク一覧を生成 */
export function getEnabledAffiliateLinks(
  from: PlacePoint,
  to: PlacePoint,
  query: TripQuery,
  hubs?: ResolvedRouteHubs
): ResolvedAffiliateLink[] {
  return affiliates
    .filter((p) => p.enabled && p.affiliateUrlTemplate.trim().length > 0)
    .map((partner) => {
      const info = buildRakutenLinkInfo(partner.id, from, to, query, hubs);
      const encodedRaw = encodeURIComponent(info.rawUrl);
      const url = partner.affiliateUrlTemplate
        .replace('{{RAKUTEN_HOTEL_URL}}', encodedRaw)
        .replace('{{RAKUTEN_BUS_URL}}', encodedRaw)
        .replace('{{RAKUTEN_PACK_URL}}', encodedRaw)
        .replace('{{RAKUTEN_CAR_URL}}', encodedRaw)
        .replace('{{FROM}}', encodeURIComponent(from.name))
        .replace('{{TO}}', encodeURIComponent(to.name))
        .replace('{{DATE}}', encodeURIComponent(query.departDate))
        .replace('{{PEOPLE}}', String(query.people));
      return {
        partner,
        url,
        prefillSummary: info.prefillSummary,
        isPrefilled: info.isPrefilled,
        ctaLabel: info.ctaLabel,
      };
    });
}

/** セール画面用の目的地別ホテル検索リンク（旧Shift-JISエンドポイントを廃止し新検索URLを使用） */
export function getHotelSearchUrlForKeyword(keyword: string): string {
  const clean = keyword.replace(/（.*）/, '').trim();
  const prefCode = toRakutenPrefCode(clean);
  const raw = prefCode
    ? `https://search.travel.rakuten.co.jp/ds/undated/search?f_dai=japan&f_chu=${prefCode}&f_sort=hotel`
    : 'https://travel.rakuten.co.jp/';
  return buildDirectRakutenTravelUrl(raw);
}
