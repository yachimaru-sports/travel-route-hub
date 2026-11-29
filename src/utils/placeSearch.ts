import stationsRaw from '../data/stations.json';
import airportsRaw from '../data/airports.json';
import popularSpotsRaw from '../data/popularSpots.json';
import citiesRaw from '../data/cities.json';
import {
  AirportNode,
  CityNode,
  IslandGroup,
  PlacePoint,
  PopularSpotNode,
  RailStationNode,
} from '../types';

const stations = stationsRaw as RailStationNode[];
const airports = airportsRaw as AirportNode[];
const popularSpots = popularSpotsRaw as PopularSpotNode[];
const cities = citiesRaw as CityNode[];

const SHIKOKU_PREFS = new Set(['徳島県', '香川県', '愛媛県', '高知県']);
const KYUSHU_PREFS = new Set([
  '福岡県',
  '佐賀県',
  '長崎県',
  '熊本県',
  '大分県',
  '宮崎県',
  '鹿児島県',
]);

export function inferIslandGroupFromPrefecture(prefecture: string): IslandGroup {
  if (prefecture.includes('北海道')) return 'hokkaido';
  if (prefecture.includes('沖縄')) return 'okinawa';
  if (SHIKOKU_PREFS.has(prefecture)) return 'shikoku';
  if (KYUSHU_PREFS.has(prefecture)) return 'kyushu';
  return 'honshu';
}

function stationToPlace(s: RailStationNode): PlacePoint {
  return {
    id: `station:${s.id}`,
    name: s.name,
    prefecture: s.prefecture,
    subtitle: s.line,
    lat: s.lat,
    lng: s.lng,
    islandGroup: s.islandGroup,
    kind: 'station',
  };
}

function airportToPlace(a: AirportNode): PlacePoint {
  return {
    id: `airport:${a.code}`,
    name: a.name,
    prefecture: a.prefecture,
    subtitle: `空港 (${a.code})`,
    lat: a.lat,
    lng: a.lng,
    islandGroup: a.islandGroup,
    kind: 'airport',
  };
}

function spotToPlace(sp: PopularSpotNode): PlacePoint {
  return {
    id: `spot:${sp.id}`,
    name: sp.name,
    prefecture: sp.prefecture,
    subtitle: sp.category,
    lat: sp.lat,
    lng: sp.lng,
    islandGroup: sp.islandGroup,
    kind: 'spot',
  };
}

function cityToPlace(c: CityNode): PlacePoint {
  return {
    id: `city:${c.id}`,
    name: c.name.replace(/（.*）/, ''),
    prefecture: c.prefecture,
    subtitle: `${c.prefecture} 中心エリア`,
    lat: c.lat,
    lng: c.lng,
    islandGroup: c.islandGroup,
    kind: 'city',
  };
}

const ALL_LOCAL_PLACES: PlacePoint[] = [
  ...popularSpots.map(spotToPlace),
  ...stations.map(stationToPlace),
  ...airports.map(airportToPlace),
  ...cities.map(cityToPlace),
];

export const DEFAULT_HOME_PLACE: PlacePoint = spotToPlace(
  popularSpots.find((s) => s.id === 'spot-higashihiroshima') || popularSpots[0]
);

export const DEFAULT_DEST_PLACE: PlacePoint = spotToPlace(
  popularSpots.find((s) => s.id === 'spot-hakuba') || popularSpots[0]
);

export const POPULAR_DESTINATION_PLACES: PlacePoint[] = [
  'spot-hakuba',
  'spot-karuizawa',
  'spot-kawaguchiko',
  'spot-yufuin',
  'spot-miyajima',
  'spot-niseko',
  'spot-churaumi',
]
  .map((id) => popularSpots.find((s) => s.id === id))
  .filter((s): s is PopularSpotNode => Boolean(s))
  .map(spotToPlace);

export const POPULAR_ORIGIN_PLACES: PlacePoint[] = [
  stationToPlace(stations.find((s) => s.id === 'tokyo')!),
  stationToPlace(stations.find((s) => s.id === 'shinosaka')!),
  stationToPlace(stations.find((s) => s.id === 'nagoya')!),
  stationToPlace(stations.find((s) => s.id === 'hiroshima')!),
  stationToPlace(stations.find((s) => s.id === 'hakata')!),
  stationToPlace(stations.find((s) => s.id === 'sapporo')!),
];

/**
 * テキストから内蔵マスタを高速検索する（0ms・オフライン動作）
 */
export function searchLocalPlaces(queryText: string, limit = 10): PlacePoint[] {
  const q = queryText.trim().toLowerCase();
  if (!q) {
    return [...POPULAR_DESTINATION_PLACES.slice(0, 5), ...POPULAR_ORIGIN_PLACES.slice(0, 5)].slice(
      0,
      limit
    );
  }

  const scored: { place: PlacePoint; score: number }[] = [];
  const seenNames = new Set<string>();

  for (const spot of popularSpots) {
    const p = spotToPlace(spot);
    const nameL = p.name.toLowerCase();
    const prefL = p.prefecture.toLowerCase();
    const kwMatch = spot.keywords.some((k) => k.toLowerCase().includes(q) || q.includes(k.toLowerCase()));
    let score = 0;
    if (nameL === q) score = 100;
    else if (nameL.startsWith(q)) score = 90;
    else if (nameL.includes(q) || kwMatch) score = 80;
    else if (prefL.includes(q)) score = 45;
    if (score > 0 && !seenNames.has(p.name)) {
      seenNames.add(p.name);
      scored.push({ place: p, score });
    }
  }

  for (const st of stations) {
    const p = stationToPlace(st);
    const nameL = p.name.toLowerCase();
    const prefL = p.prefecture.toLowerCase();
    let score = 0;
    if (nameL === q || nameL.replace(/駅$/, '') === q) score = 98;
    else if (nameL.startsWith(q)) score = 88;
    else if (nameL.includes(q)) score = 76;
    else if (prefL.includes(q)) score = st.hubRank === 1 ? 50 : 35;
    if (score > 0 && !seenNames.has(p.name)) {
      seenNames.add(p.name);
      scored.push({ place: p, score });
    }
  }

  for (const ap of airports) {
    const p = airportToPlace(ap);
    const nameL = p.name.toLowerCase();
    const codeL = ap.code.toLowerCase();
    let score = 0;
    if (codeL === q || nameL === q) score = 96;
    else if (nameL.includes(q) || ap.shortName.toLowerCase().includes(q)) score = 74;
    else if (ap.prefecture.toLowerCase().includes(q)) score = 40;
    if (score > 0 && !seenNames.has(p.name)) {
      seenNames.add(p.name);
      scored.push({ place: p, score });
    }
  }

  for (const c of cities) {
    const p = cityToPlace(c);
    const nameL = p.name.toLowerCase();
    const prefL = p.prefecture.toLowerCase();
    let score = 0;
    if (nameL === q || prefL === q || prefL.replace(/[都道府県]$/, '') === q) score = 72;
    else if (nameL.includes(q) || prefL.includes(q)) score = 48;
    if (score > 0 && !seenNames.has(p.name)) {
      seenNames.add(p.name);
      scored.push({ place: p, score });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.place);
}

/**
 * URLパラメータや初期テキストからローカルマスタの最良一致PlacePointを同期解決する
 */
export function findBestLocalPlaceByText(rawText: string | null | undefined): PlacePoint | null {
  if (!rawText) return null;
  const q = rawText.trim();
  if (!q) return null;
  const qNorm = q.replace(/[都道府県]$/, '').toLowerCase();

  // ID一致
  const byId = ALL_LOCAL_PLACES.find(
    (p) => p.id.toLowerCase() === q.toLowerCase() || p.id.split(':')[1]?.toLowerCase() === q.toLowerCase()
  );
  if (byId) return byId;

  // 都市IDまたは都道府県完全一致はまず駅・都市を優先
  const cityExact = cities.find(
    (c) =>
      c.id.toLowerCase() === qNorm ||
      c.name.replace(/（.*）/, '').toLowerCase() === qNorm ||
      c.prefecture.toLowerCase() === q.toLowerCase() ||
      c.prefecture.replace(/[都道府県]$/, '').toLowerCase() === qNorm
  );

  const hits = searchLocalPlaces(q, 5);
  if (hits.length > 0) {
    // ただし "長野県" 等は city / 中心地より先に同県庁駅や人気地名が出るので、県名完全一致なら代表都市を返す
    if (cityExact && (q.endsWith('県') || q.endsWith('府') || q.endsWith('都') || q === '北海道')) {
      return cityToPlace(cityExact);
    }
    return hits[0];
  }
  return cityExact ? cityToPlace(cityExact) : null;
}

/**
 * 国土地理院 住所検索API（完全無料・CORS *）で全国の市町村・町名・住所を検索
 */
export async function searchRemoteGsiPlaces(
  queryText: string,
  signal?: AbortSignal
): Promise<PlacePoint[]> {
  const q = queryText.trim();
  if (q.length < 2) return [];

  try {
    const url = `https://msearch.gsi.go.jp/address-search/AddressSearch?q=${encodeURIComponent(q)}`;
    const res = await fetch(url, { signal });
    if (!res.ok) return [];
    const data = (await res.json()) as Array<{
      geometry?: { coordinates?: [number, number] };
      properties?: { title?: string };
    }>;
    if (!Array.isArray(data)) return [];

    const results: PlacePoint[] = [];
    const seen = new Set<string>();

    for (const item of data.slice(0, 8)) {
      const title = item.properties?.title?.trim();
      const coords = item.geometry?.coordinates;
      if (!title || !coords || coords.length < 2) continue;

      const prefMatch = title.match(/^(北海道|東京都|大阪府|京都府|.{2,3}県)/);
      const prefecture = prefMatch ? prefMatch[1] : '';
      const shortName = prefecture ? title.slice(prefecture.length) || prefecture : title;
      if (seen.has(title)) continue;
      seen.add(title);

      results.push({
        id: `gsi:${title}`,
        name: shortName,
        prefecture: prefecture || '日本',
        subtitle: prefecture ? `${prefecture}（国土地理院地名）` : '全国地名検索',
        lng: Number(coords[0]),
        lat: Number(coords[1]),
        islandGroup: inferIslandGroupFromPrefecture(prefecture),
        kind: 'address',
      });
    }
    return results;
  } catch {
    return [];
  }
}
