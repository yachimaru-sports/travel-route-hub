import railGraphRaw from '../data/railGraph.json';
import stationsRaw from '../data/stations.json';

type RailEdgeMode = 'shinkansen_express' | 'shinkansen' | 'limited_express' | 'local';

interface RailGraphEdge {
  u: string;
  v: string;
  km: number;
  minutes: number;
  mode: RailEdgeMode;
  line: string;
}

interface StationMeta {
  id: string;
  name: string;
  islandGroup?: string;
}

export interface RailRoutePlan {
  fromStationId: string;
  toStationId: string;
  totalKm: number;
  shinkansenKm: number;
  limitedExpressKm: number;
  localKm: number;
  rideMinutes: number;
  hasShinkansen: boolean;
  bothShinkansenOnly: boolean;
  transferCount: number;
  transferStations: string[];
  lineSummary: string;
  regularOneWayYen: number;
  minFreeSeatOneWayYen: number;
}

const graphData = railGraphRaw as { nodes: number; edges: RailGraphEdge[] };
const stations = stationsRaw as StationMeta[];
const stationById = new Map<string, StationMeta>(stations.map((s) => [s.id, s]));

const adjacency = new Map<string, Array<{ to: string; edge: RailGraphEdge }>>();
for (const s of stations) {
  adjacency.set(s.id, []);
}
for (const e of graphData.edges) {
  adjacency.get(e.u)?.push({ to: e.v, edge: e });
  adjacency.get(e.v)?.push({ to: e.u, edge: e });
}

function roundTo10(yen: number): number {
  return Math.round(yen / 10) * 10;
}

function calcBaseFareYen(totalKm: number, involvesLocalJrCompany: boolean, involvesHonshiBridge: boolean): number {
  if (totalKm <= 10) return 210;
  if (totalKm <= 50) {
    const base = 190 + totalKm * 16.5;
    return roundTo10(involvesLocalJrCompany ? base * 1.12 : base);
  }

  // JR営業キロ帯の中央値で計算（101〜600kmは20km刻み、601km〜は40km刻み）
  let calcKm = totalKm;
  if (totalKm > 100 && totalKm <= 600) {
    calcKm = Math.ceil((totalKm - 100) / 20) * 20 + 90;
  } else if (totalKm > 600) {
    calcKm = Math.ceil((totalKm - 600) / 40) * 40 + 580;
  }

  const band1 = Math.min(calcKm, 300);
  const band2 = Math.max(0, Math.min(calcKm, 600) - 300);
  const band3 = Math.max(0, calcKm - 600);
  let fare = (band1 * 16.2 + band2 * 12.85 + band3 * 7.05) * 1.1;

  // JR北海道・四国・九州区間を含む場合の運賃水準調整（三島会社加算・改定反映）
  if (involvesLocalJrCompany) {
    fare *= 1.13;
  }
  // 本四備讃線（瀬戸大橋）加算運賃目安
  if (involvesHonshiBridge) {
    fare += 180;
  }
  return Math.max(240, roundTo10(fare));
}

function calcShinkansenExpressFee(km: number, isFreeSeat: boolean): number {
  if (km <= 0) return 0;
  let reserved = 1400;
  if (km <= 50) reserved = 1400;
  else if (km <= 100) reserved = 2290;
  else if (km <= 200) reserved = 3060;
  else if (km <= 300) reserved = 3930;
  else if (km <= 400) reserved = 4730;
  else if (km <= 500) reserved = 5280;
  else if (km <= 600) reserved = 5810;
  else if (km <= 800) reserved = 6930;
  else if (km <= 1000) reserved = 8030;
  else reserved = 9130;

  return isFreeSeat ? Math.max(870, reserved - 530) : reserved;
}

function calcLimitedExpressFee(km: number, isFreeSeat: boolean): number {
  if (km <= 0) return 0;
  // JR在来線 A特急料金（通常期指定席基準）
  let reserved = 1290;
  if (km <= 50) reserved = 1290;
  else if (km <= 100) reserved = 1730;
  else if (km <= 150) reserved = 2390;
  else if (km <= 200) reserved = 2730;
  else if (km <= 300) reserved = 3260;
  else reserved = 3590;

  return isFreeSeat ? Math.max(760, reserved - 530) : reserved;
}

const routeCache = new Map<string, RailRoutePlan | null>();

export function findShortestRailRoute(fromStationId: string, toStationId: string): RailRoutePlan | null {
  if (!fromStationId || !toStationId || fromStationId === toStationId) return null;
  const cacheKey = `${fromStationId}->${toStationId}`;
  if (routeCache.has(cacheKey)) {
    return routeCache.get(cacheKey) ?? null;
  }

  if (!adjacency.has(fromStationId) || !adjacency.has(toStationId)) {
    routeCache.set(cacheKey, null);
    return null;
  }

  // ダイクストラ法（所要時間＋乗換ペナルティ最小化）
  interface StateNode {
    cost: number;
    stationId: string;
    prevMode: RailEdgeMode | null;
    prevLine: string | null;
    path: Array<{ from: string; to: string; edge: RailGraphEdge }>;
  }

  const pq: StateNode[] = [
    { cost: 0, stationId: fromStationId, prevMode: null, prevLine: null, path: [] },
  ];
  const best = new Map<string, number>();
  let foundPath: Array<{ from: string; to: string; edge: RailGraphEdge }> | null = null;
  let totalRideMinutes = 0;

  while (pq.length > 0) {
    let minIdx = 0;
    for (let i = 1; i < pq.length; i++) {
      if (pq[i].cost < pq[minIdx].cost) minIdx = i;
    }
    const cur = pq.splice(minIdx, 1)[0];

    if (cur.stationId === toStationId) {
      foundPath = cur.path;
      totalRideMinutes = cur.cost;
      break;
    }

    const stateKey = `${cur.stationId}|${cur.prevMode ?? ''}`;
    const prevBest = best.get(stateKey);
    if (prevBest !== undefined && prevBest <= cur.cost) continue;
    best.set(stateKey, cur.cost);

    const neighbors = adjacency.get(cur.stationId) ?? [];
    for (const { to, edge } of neighbors) {
      let transferPenalty = 0;
      if (cur.prevMode !== null) {
        const curIsShink = cur.prevMode.startsWith('shinkansen');
        const nextIsShink = edge.mode.startsWith('shinkansen');
        if (curIsShink && nextIsShink && cur.prevMode !== edge.mode) {
          transferPenalty = 6; // のぞみ⇔こだま等
        } else if (curIsShink !== nextIsShink || (cur.prevLine && cur.prevLine !== edge.line && !curIsShink)) {
          transferPenalty = 16; // 新幹線⇔在来線特急、在来線路線乗換
        }
      }
      const nextCost = cur.cost + edge.minutes + transferPenalty;
      pq.push({
        cost: nextCost,
        stationId: to,
        prevMode: edge.mode,
        prevLine: edge.line,
        path: [...cur.path, { from: cur.stationId, to, edge }],
      });
    }
  }

  if (!foundPath || foundPath.length === 0) {
    routeCache.set(cacheKey, null);
    return null;
  }

  let totalKm = 0;
  let shinkansenKm = 0;
  let limitedExpressKm = 0;
  let localKm = 0;
  let involvesHonshiBridge = false;
  let involvesLocalJrCompany = false;
  let involvesSeikanShinkansen = false;

  const shinkBlocks: number[] = [];
  const limExpBlocks: number[] = [];
  let curBlockType: 'shink' | 'lim' | 'loc' | null = null;
  let curBlockLine: string | null = null;
  let curBlockKm = 0;

  const transferStations: string[] = [];
  const lineSequence: string[] = [];

  const flushBlock = () => {
    if (curBlockType === 'shink' && curBlockKm > 0) shinkBlocks.push(curBlockKm);
    if (curBlockType === 'lim' && curBlockKm > 0) limExpBlocks.push(curBlockKm);
    curBlockKm = 0;
  };

  for (let i = 0; i < foundPath.length; i++) {
    const step = foundPath[i];
    const { edge } = step;
    totalKm += edge.km;
    if (edge.line.includes('瀬戸大橋')) involvesHonshiBridge = true;
    if (
      (step.from === 'shinaomori' && step.to === 'shinhakodatehokuto') ||
      (step.from === 'shinhakodatehokuto' && step.to === 'shinaomori')
    ) {
      involvesSeikanShinkansen = true;
    }

    const stFrom = stationById.get(step.from);
    const stTo = stationById.get(step.to);
    if (
      stFrom?.islandGroup === 'shikoku' ||
      stFrom?.islandGroup === 'kyushu' ||
      stFrom?.islandGroup === 'hokkaido' ||
      stTo?.islandGroup === 'shikoku' ||
      stTo?.islandGroup === 'kyushu' ||
      stTo?.islandGroup === 'hokkaido'
    ) {
      involvesLocalJrCompany = true;
    }

    const blockType: 'shink' | 'lim' | 'loc' = edge.mode.startsWith('shinkansen')
      ? 'shink'
      : edge.mode === 'limited_express'
      ? 'lim'
      : 'loc';

    if (blockType === 'shink') shinkansenKm += edge.km;
    else if (blockType === 'lim') limitedExpressKm += edge.km;
    else localKm += edge.km;

    // 在来線特急同士でも別路線・別列車（例: 予讃線しおかぜ → 土讃線南風）に乗り換える場合は特急券を別計算にする
    const isLimLineSwitch =
      curBlockType === 'lim' && blockType === 'lim' && curBlockLine !== null && curBlockLine !== edge.line;

    if (curBlockType !== blockType || isLimLineSwitch) {
      flushBlock();
      if (i > 0 && stFrom && (curBlockType === 'shink' || blockType === 'shink' || curBlockType === 'lim')) {
        if (!transferStations.includes(stFrom.name)) {
          transferStations.push(stFrom.name);
        }
      }
      curBlockType = blockType;
      curBlockLine = edge.line;
    }
    curBlockKm += edge.km;

    const cleanLine = edge.line.replace(/\(.*?\)/g, '');
    if (lineSequence.length === 0 || lineSequence[lineSequence.length - 1] !== cleanLine) {
      lineSequence.push(cleanLine);
    }
  }
  flushBlock();

  const baseFare = calcBaseFareYen(totalKm, involvesLocalJrCompany, involvesHonshiBridge);
  const seikanAddon = involvesSeikanShinkansen ? 2400 : 0;
  const shinkReserved = shinkBlocks.reduce((acc, k) => acc + calcShinkansenExpressFee(k, false), 0) + seikanAddon;
  const shinkFree = shinkBlocks.reduce((acc, k) => acc + calcShinkansenExpressFee(k, true), 0) + seikanAddon;
  const limReserved = limExpBlocks.reduce((acc, k) => acc + calcLimitedExpressFee(k, false), 0);
  const limFree = limExpBlocks.reduce((acc, k) => acc + calcLimitedExpressFee(k, true), 0);

  const regularOneWayYen = roundTo10(baseFare + shinkReserved + limReserved);
  const minFreeSeatOneWayYen = roundTo10(baseFare + shinkFree + limFree);

  const plan: RailRoutePlan = {
    fromStationId,
    toStationId,
    totalKm: Math.round(totalKm * 10) / 10,
    shinkansenKm: Math.round(shinkansenKm * 10) / 10,
    limitedExpressKm: Math.round(limitedExpressKm * 10) / 10,
    localKm: Math.round(localKm * 10) / 10,
    rideMinutes: Math.round(totalRideMinutes),
    hasShinkansen: shinkansenKm > 0,
    bothShinkansenOnly: shinkansenKm > 0 && limitedExpressKm === 0 && localKm <= 10,
    transferCount: transferStations.length,
    transferStations,
    lineSummary: lineSequence.slice(0, 3).join(' → '),
    regularOneWayYen,
    minFreeSeatOneWayYen,
  };

  routeCache.set(cacheKey, plan);
  return plan;
}
