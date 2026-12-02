import roadGraphRaw from '../data/roadGraph.json';
import busHubsRaw from '../data/busHubs.json';

interface RoadGraphEdge {
  u: string;
  v: string;
  km: number;
  minutes: number;
  tollYen: number;
  road: string;
}

interface BusHubMeta {
  id: string;
  name: string;
  islandGroup?: string;
}

export interface RoadRoutePlan {
  fromHubId: string;
  toHubId: string;
  roadKm: number;
  driveMinutes: number;
  baseTollYen: number;
  roadSummary: string;
}

const graphData = roadGraphRaw as { nodes: number; edges: RoadGraphEdge[] };
const busHubs = busHubsRaw as BusHubMeta[];

const adjacency = new Map<string, Array<{ to: string; edge: RoadGraphEdge }>>();
for (const h of busHubs) {
  if (h.islandGroup !== 'okinawa') {
    adjacency.set(h.id, []);
  }
}
for (const e of graphData.edges) {
  adjacency.get(e.u)?.push({ to: e.v, edge: e });
  adjacency.get(e.v)?.push({ to: e.u, edge: e });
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
  const roads: string[] = [];
  for (const e of foundPath) {
    roadKm += e.km;
    driveMinutes += e.minutes;
    baseTollYen += e.tollYen;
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
    roadSummary: roads.slice(0, 3).join(' → '),
  };
  roadCache.set(cacheKey, plan);
  return plan;
}
