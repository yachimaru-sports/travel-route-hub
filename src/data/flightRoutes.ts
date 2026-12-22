import { AirlineId, AirportNode, FlightCarrierTier } from '../types';

/**
 * 国内定期直行便が運航されている空港ペア一覧（無向：順不同で判定）。
 * JAL・ANA・スカイマーク・Peach・Jetstar・SPRING JAPAN・AIRDO・ソラシドエア・スターフライヤー・FDA・IBEX の主要定期便を網羅。
 */
const DIRECT_FLIGHT_PAIRS: ReadonlyArray<readonly [string, string]> = [
  // 羽田（HND）発着
  ['HND', 'CTS'],
  ['HND', 'HKD'],
  ['HND', 'AKJ'],
  ['HND', 'OBO'],
  ['HND', 'KUH'],
  ['HND', 'MMB'],
  ['HND', 'WKJ'],
  ['HND', 'AOJ'],
  ['HND', 'MSJ'],
  ['HND', 'AXT'],
  ['HND', 'GAJ'],
  ['HND', 'TOY'],
  ['HND', 'KMQ'],
  ['HND', 'NGO'],
  ['HND', 'ITM'],
  ['HND', 'KIX'],
  ['HND', 'UKB'],
  ['HND', 'SHM'],
  ['HND', 'OKJ'],
  ['HND', 'HIJ'],
  ['HND', 'IWK'],
  ['HND', 'UBJ'],
  ['HND', 'TTJ'],
  ['HND', 'YGJ'],
  ['HND', 'IZO'],
  ['HND', 'TAK'],
  ['HND', 'TKS'],
  ['HND', 'MYJ'],
  ['HND', 'KCZ'],
  ['HND', 'FUK'],
  ['HND', 'KKJ'],
  ['HND', 'HSG'],
  ['HND', 'NGS'],
  ['HND', 'KMJ'],
  ['HND', 'OIT'],
  ['HND', 'KMI'],
  ['HND', 'KOJ'],
  ['HND', 'OKA'],
  ['HND', 'MMY'],
  ['HND', 'ISG'],

  // 成田（NRT）発着
  ['NRT', 'CTS'],
  ['NRT', 'HKD'],
  ['NRT', 'MMB'],
  ['NRT', 'SDJ'],
  ['NRT', 'NGO'],
  ['NRT', 'ITM'],
  ['NRT', 'KIX'],
  ['NRT', 'HIJ'],
  ['NRT', 'TAK'],
  ['NRT', 'MYJ'],
  ['NRT', 'FUK'],
  ['NRT', 'NGS'],
  ['NRT', 'KMJ'],
  ['NRT', 'OIT'],
  ['NRT', 'KMI'],
  ['NRT', 'KOJ'],
  ['NRT', 'OKA'],
  ['NRT', 'ISG'],

  // 茨城（IBR）発着
  ['IBR', 'CTS'],
  ['IBR', 'UKB'],
  ['IBR', 'FUK'],
  ['IBR', 'OKA'],

  // 伊丹（ITM）発着
  ['ITM', 'CTS'],
  ['ITM', 'HKD'],
  ['ITM', 'AOJ'],
  ['ITM', 'MSJ'],
  ['ITM', 'HNA'],
  ['ITM', 'SDJ'],
  ['ITM', 'AXT'],
  ['ITM', 'GAJ'],
  ['ITM', 'FKS'],
  ['ITM', 'KIJ'],
  ['ITM', 'IZO'],
  ['ITM', 'MYJ'],
  ['ITM', 'KCZ'],
  ['ITM', 'FUK'],
  ['ITM', 'NGS'],
  ['ITM', 'KMJ'],
  ['ITM', 'OIT'],
  ['ITM', 'KMI'],
  ['ITM', 'KOJ'],
  ['ITM', 'OKA'],

  // 関西（KIX）発着
  ['KIX', 'CTS'],
  ['KIX', 'HKD'],
  ['KIX', 'MMB'],
  ['KIX', 'KUH'],
  ['KIX', 'SDJ'],
  ['KIX', 'NGS'],
  ['KIX', 'FUK'],
  ['KIX', 'KMI'],
  ['KIX', 'KOJ'],
  ['KIX', 'OKA'],
  ['KIX', 'MMY'],
  ['KIX', 'ISG'],

  // 神戸（UKB）発着
  ['UKB', 'CTS'],
  ['UKB', 'AOJ'],
  ['UKB', 'HNA'],
  ['UKB', 'SDJ'],
  ['UKB', 'MMJ'],
  ['UKB', 'FUK'],
  ['UKB', 'NGS'],
  ['UKB', 'KMJ'],
  ['UKB', 'KOJ'],
  ['UKB', 'OKA'],
  ['UKB', 'MMY'],
  ['UKB', 'ISG'],

  // 中部国際（NGO）発着
  ['NGO', 'CTS'],
  ['NGO', 'HKD'],
  ['NGO', 'AKJ'],
  ['NGO', 'MMB'],
  ['NGO', 'KUH'],
  ['NGO', 'AOJ'],
  ['NGO', 'SDJ'],
  ['NGO', 'AXT'],
  ['NGO', 'FKS'],
  ['NGO', 'MYJ'],
  ['NGO', 'FUK'],
  ['NGO', 'NGS'],
  ['NGO', 'KMJ'],
  ['NGO', 'OIT'],
  ['NGO', 'KMI'],
  ['NGO', 'KOJ'],
  ['NGO', 'OKA'],
  ['NGO', 'MMY'],
  ['NGO', 'ISG'],

  // 県営名古屋・小牧（NKM：FDA中心）発着
  ['NKM', 'AOJ'],
  ['NKM', 'HNA'],
  ['NKM', 'GAJ'],
  ['NKM', 'KIJ'],
  ['NKM', 'IZO'],
  ['NKM', 'KCZ'],
  ['NKM', 'FUK'],
  ['NKM', 'KMJ'],

  // 新千歳（CTS）発着（関東・関西・中部以外の地方直行便）
  ['CTS', 'WKJ'],
  ['CTS', 'MMB'],
  ['CTS', 'KUH'],
  ['CTS', 'HKD'],
  ['CTS', 'AOJ'],
  ['CTS', 'MSJ'],
  ['CTS', 'HNA'],
  ['CTS', 'SDJ'],
  ['CTS', 'AXT'],
  ['CTS', 'GAJ'],
  ['CTS', 'FKS'],
  ['CTS', 'KIJ'],
  ['CTS', 'TOY'],
  ['CTS', 'KMQ'],
  ['CTS', 'MMJ'],
  ['CTS', 'FSZ'],
  ['CTS', 'OKJ'],
  ['CTS', 'HIJ'],
  ['CTS', 'FUK'],
  ['CTS', 'OKA'],

  // 仙台（SDJ）発着（地方直行便）
  ['SDJ', 'KIJ'],
  ['SDJ', 'KMQ'],
  ['SDJ', 'HIJ'],
  ['SDJ', 'FUK'],
  ['SDJ', 'OKA'],

  // 福岡（FUK）発着（地方直行便）
  ['FUK', 'HNA'],
  ['FUK', 'KIJ'],
  ['FUK', 'KMQ'],
  ['FUK', 'MMJ'],
  ['FUK', 'FSZ'],
  ['FUK', 'IZO'],
  ['FUK', 'TKS'],
  ['FUK', 'MYJ'],
  ['FUK', 'KCZ'],
  ['FUK', 'KMI'],
  ['FUK', 'KOJ'],
  ['FUK', 'OKA'],

  // その他地方直行便（静岡・信州まつもと・沖縄離島間等）
  ['FSZ', 'IZO'],
  ['FSZ', 'KOJ'],
  ['FSZ', 'OKA'],
  ['HIJ', 'OKA'],
  ['OKJ', 'OKA'],
  ['IWK', 'OKA'],
  ['UBJ', 'OKA'],
  ['TAK', 'OKA'],
  ['MYJ', 'OKA'],
  ['KKJ', 'OKA'],
  ['KMJ', 'OKA'],
  ['OIT', 'OKA'],
  ['KMI', 'OKA'],
  ['KOJ', 'OKA'],
  ['OKA', 'MMY'],
  ['OKA', 'ISG'],
  ['MMY', 'ISG'],

  // 離島定期路線（屋久島・種子島・奄美・五島福江・対馬・隠岐・利尻）
  ['ITM', 'KUM'],
  ['FUK', 'KUM'],
  ['KOJ', 'KUM'],
  ['FUK', 'TNE'],
  ['KOJ', 'TNE'],
  ['HND', 'ASJ'],
  ['NRT', 'ASJ'],
  ['ITM', 'ASJ'],
  ['KIX', 'ASJ'],
  ['FUK', 'ASJ'],
  ['KOJ', 'ASJ'],
  ['OKA', 'ASJ'],
  ['FUK', 'FUJ'],
  ['NGS', 'FUJ'],
  ['FUK', 'TSJ'],
  ['NGS', 'TSJ'],
  ['ITM', 'OKI'],
  ['IZO', 'OKI'],
  ['CTS', 'RIS'],
];

const toPairKey = (a: string, b: string): string => {
  const x = a.trim().toUpperCase();
  const y = b.trim().toUpperCase();
  return x < y ? `${x}-${y}` : `${y}-${x}`;
};

const FLIGHT_PAIR_SET = new Set<string>(
  DIRECT_FLIGHT_PAIRS.map(([a, b]) => toPairKey(a, b))
);

/**
 * Peach / Jetstar / SPRING JAPAN 等の国内LCCが定期就航する路線ペア
 */
const LCC_FLIGHT_PAIRS: ReadonlyArray<readonly [string, string]> = [
  // 成田（NRT）発着
  ['NRT', 'CTS'],
  ['NRT', 'HKD'],
  ['NRT', 'MMB'],
  ['NRT', 'KIX'],
  ['NRT', 'HIJ'],
  ['NRT', 'TAK'],
  ['NRT', 'MYJ'],
  ['NRT', 'FUK'],
  ['NRT', 'NGS'],
  ['NRT', 'KMJ'],
  ['NRT', 'OIT'],
  ['NRT', 'KMI'],
  ['NRT', 'KOJ'],
  ['NRT', 'OKA'],
  ['NRT', 'ISG'],
  // 関西（KIX）発着
  ['KIX', 'CTS'],
  ['KIX', 'HKD'],
  ['KIX', 'MMB'],
  ['KIX', 'KUH'],
  ['KIX', 'SDJ'],
  ['KIX', 'FUK'],
  ['KIX', 'NGS'],
  ['KIX', 'KMI'],
  ['KIX', 'KOJ'],
  ['KIX', 'OKA'],
  ['KIX', 'MMY'],
  ['KIX', 'ISG'],
  // 中部国際（NGO）発着
  ['NGO', 'CTS'],
  ['NGO', 'SDJ'],
  ['NGO', 'FUK'],
  ['NGO', 'OKA'],
  ['NGO', 'ISG'],
  // その他地方間LCC路線
  ['FUK', 'CTS'],
  ['FUK', 'OKA'],
  ['SDJ', 'CTS'],
  ['SDJ', 'OKA'],
];

/**
 * スカイマーク / AIRDO / ソラシドエア / スターフライヤー / FDA が就航する路線ペア
 */
const MID_TIER_REGIONAL_AIRPORTS = new Set(['IBR', 'UKB', 'NKM', 'FSZ', 'MMJ']);
const MID_TIER_FLIGHT_PAIRS: ReadonlyArray<readonly [string, string]> = [
  // 羽田（HND）発着の中堅競合路線
  ['HND', 'CTS'],
  ['HND', 'HKD'],
  ['HND', 'AKJ'],
  ['HND', 'OBO'],
  ['HND', 'KUH'],
  ['HND', 'MMB'],
  ['HND', 'KIX'],
  ['HND', 'UKB'],
  ['HND', 'UBJ'],
  ['HND', 'FUK'],
  ['HND', 'KKJ'],
  ['HND', 'NGS'],
  ['HND', 'KMJ'],
  ['HND', 'OIT'],
  ['HND', 'KMI'],
  ['HND', 'KOJ'],
  ['HND', 'OKA'],
  // 茨城・神戸・小牧・静岡・松本発着の直行便すべて
  ...DIRECT_FLIGHT_PAIRS.filter(
    ([a, b]) => MID_TIER_REGIONAL_AIRPORTS.has(a) || MID_TIER_REGIONAL_AIRPORTS.has(b)
  ),
  // その他の中堅競合路線
  ['NGO', 'HKD'],
  ['NGO', 'KMJ'],
  ['NGO', 'KMI'],
  ['NGO', 'KOJ'],
  ['SDJ', 'UKB'],
  ['SDJ', 'FUK'],
  ['FUK', 'KOJ'],
  ['OKA', 'KOJ'],
  ['OKA', 'KMJ'],
  ['OKA', 'KMI'],
];

const LCC_PAIR_SET = new Set<string>(LCC_FLIGHT_PAIRS.map(([a, b]) => toPairKey(a, b)));
const MID_TIER_PAIR_SET = new Set<string>(MID_TIER_FLIGHT_PAIRS.map(([a, b]) => toPairKey(a, b)));

const SPRING_PAIR_SET = new Set<string>([toPairKey('NRT', 'HIJ'), toPairKey('NRT', 'CTS')]);
const STARFLYER_PAIR_SET = new Set<string>([
  toPairKey('HND', 'KIX'),
  toPairKey('HND', 'UBJ'),
  toPairKey('HND', 'KKJ'),
  toPairKey('HND', 'FUK'),
  toPairKey('NGO', 'FUK'),
]);
const NRT_FSC_PAIR_SET = new Set<string>([
  toPairKey('NRT', 'ITM'),
  toPairKey('NRT', 'NGO'),
  toPairKey('NRT', 'CTS'),
  toPairKey('NRT', 'FUK'),
]);
const SKYMARK_AIRPORTS = new Set([
  'HND',
  'UKB',
  'IBR',
  'NGO',
  'FUK',
  'CTS',
  'OKA',
  'KOJ',
  'NGS',
  'SDJ',
]);
const SKYMARK_EXTRA_LCC_PAIR_SET = new Set<string>([
  toPairKey('NGO', 'CTS'),
  toPairKey('NGO', 'OKA'),
  toPairKey('FUK', 'CTS'),
  toPairKey('FUK', 'OKA'),
]);
const HOKKAIDO_AIRPORTS = new Set(['CTS', 'HKD', 'AKJ', 'OBO', 'KUH', 'MMB', 'WKJ']);
const KYUSHU_OKINAWA_AIRPORTS = new Set(['KMI', 'KMJ', 'NGS', 'KOJ', 'OIT', 'FUK', 'OKA']);
const FDA_PAIR_AIRPORTS = new Set(['NKM', 'FSZ', 'MMJ', 'UKB']);
const NON_FSC_AIRPORTS = new Set(['IBR', 'NKM', 'MMJ', 'FSZ']);

function calcAirDistanceKm(a: AirportNode, b: AirportNode): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/** 指定の2空港間に国内定期直行便が存在するかを判定する（順不同） */
export function hasDirectFlight(fromCode: string, toCode: string): boolean {
  const a = fromCode.trim().toUpperCase();
  const b = toCode.trim().toUpperCase();
  if (!a || !b || a === b) return false;
  return FLIGHT_PAIR_SET.has(toPairKey(a, b));
}

/** 2空港間の就航キャリア競合区分（LCCあり / 中堅あり / JAL・ANAのみ）を返す */
export function getFlightCarrierTier(fromCode: string, toCode: string): FlightCarrierTier {
  const key = toPairKey(fromCode, toCode);
  if (LCC_PAIR_SET.has(key)) return 'lcc';
  if (MID_TIER_PAIR_SET.has(key)) return 'mid_tier';
  return 'fsc_only';
}

/** 指定キャリアがその空港ペアで実際に定期直行便を運航しているかを判定 */
export function carrierOperatesRoute(
  carrier: AirlineId,
  fromCode: string,
  toCode: string
): boolean {
  const a = fromCode.trim().toUpperCase();
  const b = toCode.trim().toUpperCase();
  if (!hasDirectFlight(a, b)) return false;
  const key = toPairKey(a, b);
  const pair = [a, b];

  switch (carrier) {
    case 'spring':
      return SPRING_PAIR_SET.has(key);
    case 'jetstar':
      if (pair.includes('HND') || pair.includes('ITM')) return false;
      return (
        LCC_PAIR_SET.has(key) &&
        (pair.includes('NRT') || pair.includes('KIX') || pair.includes('NGO'))
      );
    case 'peach':
      if (pair.includes('HND') || pair.includes('ITM')) return false;
      return LCC_PAIR_SET.has(key);
    case 'skymark':
      if (pair.includes('NRT') || pair.includes('ITM') || pair.includes('KIX')) return false;
      if (!SKYMARK_AIRPORTS.has(a) || !SKYMARK_AIRPORTS.has(b)) return false;
      return MID_TIER_PAIR_SET.has(key) || SKYMARK_EXTRA_LCC_PAIR_SET.has(key);
    case 'airdo':
      if (pair.includes('NRT') || pair.includes('ITM') || pair.includes('KIX')) return false;
      return HOKKAIDO_AIRPORTS.has(a) || HOKKAIDO_AIRPORTS.has(b);
    case 'solaseed':
      if (pair.includes('NRT') || pair.includes('ITM') || pair.includes('KIX')) return false;
      if (!KYUSHU_OKINAWA_AIRPORTS.has(a) && !KYUSHU_OKINAWA_AIRPORTS.has(b)) return false;
      return (
        pair.includes('HND') ||
        pair.includes('NGO') ||
        pair.includes('UKB') ||
        pair.includes('OKA')
      );
    case 'starflyer':
      return STARFLYER_PAIR_SET.has(key);
    case 'fda':
      if (
        pair.includes('HND') ||
        pair.includes('NRT') ||
        pair.includes('ITM') ||
        pair.includes('KIX')
      ) {
        return false;
      }
      return FDA_PAIR_AIRPORTS.has(a) || FDA_PAIR_AIRPORTS.has(b);
    case 'jal':
    case 'ana':
      if (NON_FSC_AIRPORTS.has(a) || NON_FSC_AIRPORTS.has(b)) return false;
      if (pair.includes('NRT')) return NRT_FSC_PAIR_SET.has(key);
      return true;
    default:
      return false;
  }
}

/**
 * 選択中の最寄り空港ペアに直行便がない場合、第2・第3候補の中に
 * 直行便が飛んでいる組み合わせがあるか探索して返す。
 */
export function findAlternativeDirectFlightPair(
  fromCandidates: AirportNode[],
  toCandidates: AirportNode[]
): { from: AirportNode; to: AirportNode } | null {
  for (const fromAp of fromCandidates) {
    for (const toAp of toCandidates) {
      if (hasDirectFlight(fromAp.code, toAp.code)) {
        return { from: fromAp, to: toAp };
      }
    }
  }
  return null;
}

const CONNECTING_HUB_CODES = ['KOJ', 'FUK', 'ITM', 'HND', 'OKA', 'CTS', 'NGS', 'IZO'] as const;

/**
 * 直行便がない空港ペア（主に離島空港発着）に対して、国内主要ハブ空港を1回経由する
 * 乗継空路（fromCode -> hub -> toCode）が見つかる場合に最適ハブを返す。
 */
export function findConnectingFlightHub(
  fromAp: AirportNode,
  toAp: AirportNode,
  allAirports: AirportNode[]
): AirportNode | null {
  if (fromAp.code === toAp.code || hasDirectFlight(fromAp.code, toAp.code)) {
    return null;
  }
  const apMap = new Map(allAirports.map((a) => [a.code, a]));
  let bestHub: AirportNode | null = null;
  let bestTotalKm = Infinity;

  for (const hubCode of CONNECTING_HUB_CODES) {
    if (hubCode === fromAp.code || hubCode === toAp.code) continue;
    if (!hasDirectFlight(fromAp.code, hubCode) || !hasDirectFlight(hubCode, toAp.code)) continue;
    const hub = apMap.get(hubCode);
    if (!hub) continue;
    const totalKm = calcAirDistanceKm(fromAp, hub) + calcAirDistanceKm(hub, toAp);
    if (totalKm < bestTotalKm) {
      bestTotalKm = totalKm;
      bestHub = hub;
    }
  }
  return bestHub;
}

/**
 * 選択中の空港ペアがLCC非就航の場合に、周辺候補空港でLCC直行便が飛んでいる
 * 組み合わせ（例: HIJ⇄HND に対する HIJ⇄NRT）を探して返す。
 */
export function findAlternativeLccFlightPair(
  fromCandidates: AirportNode[],
  toCandidates: AirportNode[],
  currentFromCode: string,
  currentToCode: string
): { from: AirportNode; to: AirportNode } | null {
  if (getFlightCarrierTier(currentFromCode, currentToCode) === 'lcc') {
    return null;
  }
  for (const fromAp of fromCandidates) {
    for (const toAp of toCandidates) {
      if (fromAp.code === currentFromCode && toAp.code === currentToCode) continue;
      if (!hasDirectFlight(fromAp.code, toAp.code)) continue;
      if (getFlightCarrierTier(fromAp.code, toAp.code) !== 'lcc') continue;
      const distKm = calcAirDistanceKm(fromAp, toAp);
      if (distKm >= 230 || fromAp.islandGroup !== toAp.islandGroup) {
        return { from: fromAp, to: toAp };
      }
    }
  }
  return null;
}

export interface FlightRouteBenchmark {
  earlyMinOneWayYen: number;
  regularOneWayYen: number;
  flightMinutes: number;
}

const RAW_FLIGHT_BENCHMARKS: ReadonlyArray<readonly [string, string, number, number, number]> = [
  // 羽田発着（北海道・東北・北陸）
  ['HND', 'CTS', 14800, 34500, 95],
  ['HND', 'HKD', 15500, 33500, 85],
  ['HND', 'AKJ', 16800, 36500, 105],
  ['HND', 'OBO', 16500, 36000, 100],
  ['HND', 'KUH', 17500, 37500, 105],
  ['HND', 'MMB', 18000, 38000, 110],
  ['HND', 'WKJ', 21500, 41500, 115],
  ['HND', 'AOJ', 15500, 29500, 80],
  ['HND', 'AXT', 14800, 27500, 70],
  ['HND', 'KMQ', 13500, 24800, 65],
  // 羽田発着（関西・中四国・九州・沖縄）
  ['HND', 'ITM', 13800, 26500, 70],
  ['HND', 'KIX', 12800, 26500, 75],
  ['HND', 'OKJ', 14200, 29500, 80],
  ['HND', 'HIJ', 14200, 31500, 85],
  ['HND', 'UBJ', 15200, 34500, 100],
  ['HND', 'TAK', 14200, 29800, 80],
  ['HND', 'TKS', 14200, 29500, 75],
  ['HND', 'MYJ', 14800, 32500, 90],
  ['HND', 'KCZ', 14800, 32500, 85],
  ['HND', 'FUK', 15500, 36500, 115],
  ['HND', 'KOJ', 16200, 37500, 115],
  ['HND', 'KMJ', 15800, 36500, 115],
  ['HND', 'OKA', 16800, 42000, 165],
  ['HND', 'ISG', 21500, 52000, 195],
  ['HND', 'MMY', 20500, 49500, 185],
  // 成田LCC幹線
  ['NRT', 'CTS', 8800, 24500, 105],
  ['NRT', 'FUK', 9200, 25800, 125],
  ['NRT', 'OKA', 10800, 29800, 180],
  ['NRT', 'HIJ', 7900, 21800, 95],
  ['NRT', 'KOJ', 8800, 24800, 125],
  // 伊丹・関西・中部
  ['ITM', 'CTS', 15800, 38500, 115],
  ['KIX', 'CTS', 9800, 27500, 120],
  ['ITM', 'FUK', 12500, 25500, 75],
  ['ITM', 'OKA', 15500, 34500, 130],
  ['KIX', 'OKA', 9800, 26800, 135],
  ['NGO', 'CTS', 11800, 32500, 105],
  ['NGO', 'FUK', 11200, 26500, 85],
  ['NGO', 'OKA', 12800, 33500, 145],
  // 地方間・道内
  ['CTS', 'WKJ', 12800, 22500, 55],
  ['CTS', 'MMB', 11800, 21500, 50],
  ['CTS', 'KUH', 11800, 21500, 45],
  ['CTS', 'SDJ', 11500, 26500, 75],
  ['CTS', 'HIJ', 18800, 41000, 125],
  ['CTS', 'FUK', 17800, 43500, 145],
  ['HIJ', 'OKA', 14800, 33000, 110],
  ['FUK', 'OKA', 10500, 25800, 105],
];

const FLIGHT_BENCHMARK_MAP = new Map<string, FlightRouteBenchmark>();
for (const [a, b, earlyMin, reg, mins] of RAW_FLIGHT_BENCHMARKS) {
  FLIGHT_BENCHMARK_MAP.set(toPairKey(a, b), {
    earlyMinOneWayYen: earlyMin,
    regularOneWayYen: reg,
    flightMinutes: mins,
  });
}

export function findFlightRouteBenchmark(
  fromCode: string,
  toCode: string
): FlightRouteBenchmark | null {
  return FLIGHT_BENCHMARK_MAP.get(toPairKey(fromCode, toCode)) ?? null;
}
