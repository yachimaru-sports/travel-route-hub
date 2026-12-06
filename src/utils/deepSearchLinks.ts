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

/**
 * 自家用車：Googleマップ ルート検索（自宅 → 本来の目的地を直行）
 */
export function buildGoogleMapsDrivingUrl(fromPlace: PlacePoint, toPlace: PlacePoint): string {
  const origin =
    fromPlace.prefecture && fromPlace.prefecture !== '日本'
      ? `${fromPlace.prefecture} ${fromPlace.name}`
      : fromPlace.name;
  const destination =
    toPlace.prefecture && toPlace.prefecture !== '日本'
      ? `${toPlace.prefecture} ${toPlace.name}`
      : toPlace.name;
  return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(destination)}&travelmode=driving`;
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
