import { PlacePoint, ResolvedRouteHubs, TripQuery } from '../types';
import { resolveBusReferenceDate } from './affiliateLinks';
import { addDaysYmd } from './releaseDateCalculator';
import {
  buildDirectRakutenTravelUrl,
  buildRakutenBusLinkInfo,
  buildRakutenPackLinkInfo,
} from './affiliateLinks';

function pad2(n: number | string): string {
  return String(n).padStart(2, '0');
}

/**
 * 飛行機：Googleフライト（選択中の発着空港コード＋日付＋往復を自動入力）
 */
export function buildGoogleFlightsUrl(
  hubs: ResolvedRouteHubs,
  query: TripQuery
): string {
  const fromCode = hubs.fromAirport.node.code;
  const toCode = hubs.toAirport.node.code;
  const returnDate = addDaysYmd(query.departDate, Math.max(0, query.nights));
  const textQuery = query.roundTrip
    ? `Flights from ${fromCode} to ${toCode} on ${query.departDate} return ${returnDate}`
    : `Flights from ${fromCode} to ${toCode} on ${query.departDate}`;
  return `https://www.google.com/travel/flights?q=${encodeURIComponent(textQuery)}&curr=JPY&hl=ja`;
}

/**
 * 新幹線・特急：Yahoo!路線情報（選択中の出発駅 → 目的地側最寄り駅 ＋ 必須パラメータを自動入力）
 */
export function buildYahooTransitRailUrl(
  hubs: ResolvedRouteHubs,
  _toPlace: PlacePoint,
  query: TripQuery
): string {
  const fromStation = hubs.fromStation.node.name;
  const toStation = hubs.toStation.node.name;

  const [y, m, d] = query.departDate.split('-');
  const params = new URLSearchParams({
    from: fromStation,
    to: toStation,
    y,
    m: pad2(Number(m)),
    d: pad2(Number(d)),
    hh: '09',
    m1: '0',
    m2: '0',
    type: '1',
    ticket: 'ic',
    expkind: '1',
    userpass: '1',
    ws: '3',
    s: '0',
    al: '0',
    shin: '1',
    ex: '1',
    hb: '1',
    lb: '1',
    sr: '1',
  });
  return `https://transit.yahoo.co.jp/search/result?${params.toString()}`;
}

/**
 * 高速バス：Yahoo!路線情報（バス優先、主要拠点駅間 ＋ 必須パラメータを自動入力）
 */
export function buildYahooTransitBusUrl(
  hubs: ResolvedRouteHubs,
  _toPlace: PlacePoint,
  query: TripQuery
): string {
  const fromStation = hubs.fromStation.node.name;
  const toStation = hubs.toStation.node.name;
  const refDate = resolveBusReferenceDate(query.departDate);
  const [y, m, d] = refDate.date.split('-');
  const params = new URLSearchParams({
    from: fromStation,
    to: toStation,
    y,
    m: pad2(Number(m)),
    d: pad2(Number(d)),
    hh: '09',
    m1: '0',
    m2: '0',
    type: '1',
    ticket: 'ic',
    expkind: '1',
    userpass: '1',
    ws: '3',
    s: '0',
    al: '0',
    shin: '0',
    ex: '0',
    hb: '1',
    lb: '1',
    sr: '1',
  });
  return `https://transit.yahoo.co.jp/search/result?${params.toString()}`;
}

export interface CarRouteStops {
  restAreaName?: string | null;
  convenienceName?: string | null;
  onsenName?: string | null;
}

const GENERIC_FACILITY_NAMES = new Set([
  'セブン-イレブン',
  'セブンイレブン',
  'ローソン',
  'ファミリーマート',
  'ミニストップ',
  'デイリーヤマザキ',
  'セイコーマート',
  'ポプラ',
  'newdays',
  'ニューデイズ',
  'fresco',
  'ampm',
  '休憩所',
  '足湯',
  '温泉',
]);

function cleanPlaceNameForMaps(name: string): string {
  return name
    .replace(/[（(][^）)]*[）)]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isEventOrCoordinatePlace(place: PlacePoint): boolean {
  return (
    (place.id.startsWith('event:') || place.id.startsWith('url:')) &&
    Number.isFinite(place.lat) &&
    Number.isFinite(place.lng)
  );
}

function formatPlaceForMaps(place: PlacePoint): string {
  if (isEventOrCoordinatePlace(place)) {
    return `${place.lat.toFixed(6)},${place.lng.toFixed(6)}`;
  }
  const cleanName = cleanPlaceNameForMaps(place.name) || place.name;
  return place.prefecture && place.prefecture !== '日本'
    ? `${place.prefecture} ${cleanName}`
    : cleanName;
}

function formatFacilityQuery(rawName: string, toPlace: PlacePoint): string {
  const cleaned = rawName
    .replace(/[（(]閉館しました[）)]/g, '')
    .replace(/[（(]閉館[）)]/g, '')
    .replace(/[;；]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const pref = toPlace.prefecture && toPlace.prefecture !== '日本' ? toPlace.prefecture : '';
  if (GENERIC_FACILITY_NAMES.has(cleaned.toLowerCase())) {
    if (isEventOrCoordinatePlace(toPlace)) {
      return `${cleaned} ${toPlace.lat.toFixed(5)},${toPlace.lng.toFixed(5)}`;
    }
    const cleanTarget = cleanPlaceNameForMaps(toPlace.name) || toPlace.name;
    return `${pref ? `${pref} ` : ''}${cleanTarget} ${cleaned}`;
  }

  if (pref) {
    const shortPref = pref.replace(/[都道府県]$/, '');
    if (!cleaned.includes(pref) && (!shortPref || !cleaned.includes(shortPref))) {
      return `${pref} ${cleaned}`;
    }
  }
  return cleaned;
}

/**
 * 施設単体のGoogleマップ検索URL
 */
export function buildGoogleMapsPlaceSearchUrl(
  facilityName: string,
  toPlace: PlacePoint
): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    formatFacilityQuery(facilityName, toPlace)
  )}`;
}

/**
 * 自家用車：Googleマップ ルート検索
 * stops指定時は「出発地 → 道の駅・SA → コンビニ → 現地 → 温泉」の順で経由地・目的地を構成
 */
export function buildGoogleMapsDrivingUrl(
  fromPlace: PlacePoint,
  toPlace: PlacePoint,
  stops?: CarRouteStops
): string {
  const origin = formatPlaceForMaps(fromPlace);
  const venue = formatPlaceForMaps(toPlace);

  const preVenueStops: string[] = [];
  if (stops?.restAreaName?.trim()) {
    preVenueStops.push(formatFacilityQuery(stops.restAreaName, toPlace));
  }
  if (stops?.convenienceName?.trim()) {
    preVenueStops.push(formatFacilityQuery(stops.convenienceName, toPlace));
  }

  const hasOnsen = Boolean(stops?.onsenName?.trim());
  const waypoints = hasOnsen ? [...preVenueStops, venue] : preVenueStops;
  const destination = hasOnsen ? formatFacilityQuery(stops!.onsenName!, toPlace) : venue;

  // Google Maps URLs api=1 では waypoints の区切り文字 '|' をエンコードせず連結する
  const waypointsParam =
    waypoints.length > 0
      ? `&waypoints=${waypoints.map((w) => encodeURIComponent(w)).join('|')}`
      : '';
  return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(destination)}${waypointsParam}&travelmode=driving`;
}

/** ドラぷら（NEXCO 高速料金・ルート検索） */
export const DRIVEPLAZA_URL = 'https://www.driveplaza.com/dp/SearchTop';

/** 楽天楽パック（条件入力済・アフィリエイト経由） */
export function buildRakutenPackAffiliateUrl(
  toPlace: PlacePoint,
  query: TripQuery,
  hubs?: ResolvedRouteHubs
): { url: string; isPrefilled: boolean } {
  const info = buildRakutenPackLinkInfo(toPlace, query, hubs);
  return {
    url: buildDirectRakutenTravelUrl(info.rawUrl),
    isPrefilled: info.isPrefilled,
  };
}

/** 楽天トラベル高速バス（条件入力済・アフィリエイト経由） */
export function buildRakutenBusAffiliateUrl(
  fromPlace: PlacePoint,
  toPlace: PlacePoint,
  query: TripQuery
): { url: string; isPrefilled: boolean; shiftedDateLabel?: string } {
  const info = buildRakutenBusLinkInfo(fromPlace, toPlace, query);
  return {
    url: buildDirectRakutenTravelUrl(info.rawUrl),
    isPrefilled: info.isPrefilled,
    shiftedDateLabel: info.shiftedDateLabel,
  };
}
