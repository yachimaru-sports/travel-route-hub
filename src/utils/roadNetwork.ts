import roadGraphRaw from '../data/roadGraph.json';
import { PlacePoint } from '../types';
import { calcDistanceKm } from './hubResolver';

interface RoadGraphNode {
  id: string;
  name: string;
  prefecture: string;
  lat: number;
  lng: number;
  islandGroup?: string;
}

interface RoadGraphEdge {
  u: string;
  v: string;
  km: number;
  minutes: number;
  tollYen: number;
  bridgeTollYen?: number;
  bridgeHolidayTollYen?: number;
  road: string;
}

export interface RoadRoutePlan {
  fromHubId: string;
  toHubId: string;
  roadKm: number;
  driveMinutes: number;
  baseTollYen: number;
  bridgeTollYen: number;
  bridgeHolidayTollYen: number;
  roadSummary: string;
}

const graphData = roadGraphRaw as { nodes: RoadGraphNode[]; edges: RoadGraphEdge[] };

const adjacency = new Map<string, Array<{ to: string; edge: RoadGraphEdge }>>();
for (const n of graphData.nodes) {
  adjacency.set(n.id, []);
}
for (const e of graphData.edges) {
  adjacency.get(e.u)?.push({ to: e.v, edge: e });
  adjacency.get(e.v)?.push({ to: e.u, edge: e });
}

export function findNearestRoadNode(place: PlacePoint): { node: RoadGraphNode; distanceKm: number } | null {
  if (place.islandGroup === 'okinawa' || place.prefecture === '沖縄県') return null;
  let bestNode: RoadGraphNode | null = null;
  let bestScore = Infinity;
  let bestDist = 0;

  for (const n of graphData.nodes) {
    if (place.islandGroup && n.islandGroup && place.islandGroup !== n.islandGroup) continue;
    const d = calcDistanceKm(place, n);
    const prefPenalty = place.prefecture && n.prefecture && place.prefecture !== n.prefecture ? 25 : 0;
    const score = d + prefPenalty;
    if (score < bestScore) {
      bestScore = score;
      bestNode = n;
      bestDist = d;
    }
  }
  if (!bestNode) {
    for (const n of graphData.nodes) {
      const d = calcDistanceKm(place, n);
      if (d < bestScore) {
        bestScore = d;
        bestNode = n;
        bestDist = d;
      }
    }
  }
  return bestNode ? { node: bestNode, distanceKm: bestDist } : null;
}

const roadCache = new Map<string, RoadRoutePlan | null>();

export function findShortestRoadRoute(fromHubId: string, toHubId: string): RoadRoutePlan | null {
  if (!fromHubId || !toHubId) return null;
  if (fromHubId === toHubId) {
    return {
      fromHubId,
      toHubId,
      roadKm: 0,
      driveMinutes: 0,
      baseTollYen: 0,
      bridgeTollYen: 0,
      bridgeHolidayTollYen: 0,
      roadSummary: '同一エリア内（一般道・近距離移動）',
    };
  }
  const cacheKey = `${fromHubId}->${toHubId}`;
  if (roadCache.has(cacheKey)) {
    return roadCache.get(cacheKey) ?? null;
  }
  if (!adjacency.has(fromHubId) || !adjacency.has(toHubId)) {
    roadCache.set(cacheKey, null);
    return null;
  }

  interface NodeState {
    cost: number;
    id: string;
    path: RoadGraphEdge[];
  }
  const pq: NodeState[] = [{ cost: 0, id: fromHubId, path: [] }];
  const best = new Map<string, number>();
  let foundPath: RoadGraphEdge[] | null = null;

  while (pq.length > 0) {
    let minIdx = 0;
    for (let i = 1; i < pq.length; i++) {
      if (pq[i].cost < pq[minIdx].cost) minIdx = i;
    }
    const cur = pq.splice(minIdx, 1)[0];
    if (cur.id === toHubId) {
      foundPath = cur.path;
      break;
    }
    const prev = best.get(cur.id);
    if (prev !== undefined && prev <= cur.cost) continue;
    best.set(cur.id, cur.cost);

    for (const { to, edge } of adjacency.get(cur.id) ?? []) {
      pq.push({
        cost: cur.cost + edge.minutes,
        id: to,
        path: [...cur.path, edge],
      });
    }
  }

  if (!foundPath || foundPath.length === 0) {
    roadCache.set(cacheKey, null);
    return null;
  }

  let roadKm = 0;
  let driveMinutes = 0;
  let baseTollYen = 0;
  let bridgeTollYen = 0;
  let bridgeHolidayTollYen = 0;
  const roads: string[] = [];
  for (const e of foundPath) {
    roadKm += e.km;
    driveMinutes += e.minutes;
    baseTollYen += e.tollYen;
    bridgeTollYen += e.bridgeTollYen ?? 0;
    bridgeHolidayTollYen += e.bridgeHolidayTollYen ?? e.bridgeTollYen ?? 0;
    if (roads.length === 0 || roads[roads.length - 1] !== e.road) {
      roads.push(e.road);
    }
  }

  const plan: RoadRoutePlan = {
    fromHubId,
    toHubId,
    roadKm: Math.round(roadKm * 10) / 10,
    driveMinutes: Math.round(driveMinutes),
    baseTollYen: Math.round(baseTollYen / 10) * 10,
    bridgeTollYen: Math.round(bridgeTollYen / 10) * 10,
    bridgeHolidayTollYen: Math.round(bridgeHolidayTollYen / 10) * 10,
    roadSummary: roads.slice(0, 3).join(' → '),
  };
  roadCache.set(cacheKey, plan);
  return plan;
}
