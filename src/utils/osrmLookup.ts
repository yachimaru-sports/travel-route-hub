import osrmRaw from '../data/osrmPrecomputed.json';
import facilitiesRaw from '../data/venueFacilities.json';
import { toRakutenPrefCode } from '../data/rakutenCodes';
import { PlacePoint } from '../types';

type HubKind = 'stations' | 'airports' | 'busHubs' | 'roadNodes';

type RouteTuple = [number, number] | [number, number, number];

interface OsrmPrecomputedData {
  generatedAt: string | null;
  lastMile: Record<string, Partial<Record<HubKind, Record<string, [number, number]>>>>;
  cityToPlace: Record<string, Record<string, RouteTuple>>;
}

export interface FacilityItem {
  name: string;
  km: number;
}

export interface VenueFacilities {
  lat?: number;
  lng?: number;
  ics: FacilityItem[];
  restAreas: FacilityItem[];
  onsens: FacilityItem[];
  conveniences?: FacilityItem[];
}

const osrmData = osrmRaw as unknown as OsrmPrecomputedData;
const facilitiesData = facilitiesRaw as unknown as Record<string, VenueFacilities>;

// オンデマンド取得した都道府県別実道路チャンクのメモリキャッシュ
const loadedPrefChunks = new Map<string, Record<string, Record<string, RouteTuple>>>();
const loadingPromises = new Map<string, Promise<boolean>>();
const ENABLE_REMOTE_ROAD_CHUNKS = false; // public/data/road-chunks 未配置時の404防止

function toChunkPrefSlug(place: PlacePoint): string | null {
  const code = toRakutenPrefCode(place.prefecture) ?? toRakutenPrefCode(place.name);
  if (!code) return null;
  if (code === 'kouchi') return 'kochi';
  if (code === 'ooita') return 'oita';
  return code;
}

/**
 * 出発地の都道府県チャンク (public/data/road-chunks/<pref>.json) を裏で非同期取得する。
 * 初期ロードには含めないため、初期表示速度を一切落とさずに地方都市発の実道路ルートを補完できる。
 */
export async function preloadRoadChunkForPlace(place: PlacePoint): Promise<boolean> {
  if (!ENABLE_REMOTE_ROAD_CHUNKS) return false;
  if (typeof window === 'undefined' || typeof fetch !== 'function') return false;
  const slug = toChunkPrefSlug(place);
  if (!slug) return false;
  if (loadedPrefChunks.has(slug)) return true;
  if (loadingPromises.has(slug)) return loadingPromises.get(slug)!;

  const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  const url = `${base.replace(/\/$/, '')}/data/road-chunks/${slug}.json`;

  const p = fetch(url)
    .then(async (res) => {
      if (!res.ok) return false;
      const json = (await res.json()) as Record<string, Record<string, [number, number]>>;
      loadedPrefChunks.set(slug, json);
      return true;
    })
    .catch(() => false)
    .finally(() => {
      loadingPromises.delete(slug);
    });

  loadingPromises.set(slug, p);
  return p;
}

const MAX_COORD_FALLBACK_KM = 3.0;

function calcApproxDistKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = Math.PI / 180;
  const avgLatRad = ((lat1 + lat2) * 0.5) * rad;
  const dLatKm = (lat2 - lat1) * 111.32;
  const dLngKm = (lng2 - lng1) * 111.32 * Math.cos(avgLatRad);
  return Math.hypot(dLatKm, dLngKm);
}

function hasValidFacilityItems(f: VenueFacilities | undefined): f is VenueFacilities {
  return Boolean(
    f &&
      (f.ics?.length > 0 ||
        f.restAreas?.length > 0 ||
        f.onsens?.length > 0 ||
        (f.conveniences?.length ?? 0) > 0)
  );
}

function resolveClosestKnownPlace(
  place: PlacePoint
): { key: string; facilities: VenueFacilities } | null {
  if (
    !Number.isFinite(place.lat) ||
    !Number.isFinite(place.lng) ||
    (place.lat === 0 && place.lng === 0)
  ) {
    return null;
  }

  let bestKey = '';
  let bestFacilities: VenueFacilities | null = null;
  let bestDistKm = MAX_COORD_FALLBACK_KM;

  for (const [key, entry] of Object.entries(facilitiesData)) {
    if (
      typeof entry.lat !== 'number' ||
      typeof entry.lng !== 'number' ||
      !hasValidFacilityItems(entry)
    ) {
      continue;
    }
    // 高速な事前フィルタ（約3km圏外を即除外）
    if (Math.abs(entry.lat - place.lat) > 0.04 || Math.abs(entry.lng - place.lng) > 0.05) {
      continue;
    }
    const distKm = calcApproxDistKm(place.lat, place.lng, entry.lat, entry.lng);
    if (distKm <= bestDistKm) {
      bestDistKm = distKm;
      bestKey = key;
      bestFacilities = entry;
    }
  }

  return bestFacilities ? { key: bestKey, facilities: bestFacilities } : null;
}

function getPlaceKeyCandidates(place: PlacePoint): string[] {
  const id = place.id || '';
  if (!id) {
    const closest = resolveClosestKnownPlace(place);
    return closest ? [closest.key] : [];
  }
  if (id.startsWith('city:') || id.startsWith('spot:') || id.startsWith('event:') || id.startsWith('storigin:')) {
    return [id];
  }
  const candidates = [`city:${id}`, `spot:${id}`, `event:${id}`, `storigin:${id}`, id];
  const closest = resolveClosestKnownPlace(place);
  if (closest && !candidates.includes(closest.key)) {
    candidates.push(closest.key);
  }
  return candidates;
}

export function lookupLastMileRoad(
  place: PlacePoint,
  hubKind: HubKind,
  hubId: string
): { km: number; minutes: number } | null {
  for (const key of getPlaceKeyCandidates(place)) {
    const entry = osrmData.lastMile?.[key]?.[hubKind]?.[hubId];
    if (Array.isArray(entry) && entry.length === 2) {
      return { km: entry[0], minutes: entry[1] };
    }
  }
  return null;
}

export function lookupCityToPlaceRoad(
  fromPlace: PlacePoint,
  toPlace: PlacePoint,
  nearestFromStationId?: string
): { km: number; minutes: number; tollKm?: number } | null {
  // 1. コア49都市マトリクス
  for (const fromKey of getPlaceKeyCandidates(fromPlace)) {
    const row = osrmData.cityToPlace?.[fromKey];
    if (!row) continue;
    for (const toKey of getPlaceKeyCandidates(toPlace)) {
      const entry = row[toKey];
      if (Array.isArray(entry) && entry.length >= 2) {
        return {
          km: entry[0],
          minutes: entry[1],
          tollKm: typeof entry[2] === 'number' ? entry[2] : undefined,
        };
      }
    }
  }

  // 2. オンデマンド取得済みの都道府県チャンク（地方駅拠点マトリクス）
  const slug = toChunkPrefSlug(fromPlace);
  if (slug && loadedPrefChunks.has(slug)) {
    const chunk = loadedPrefChunks.get(slug)!;
    const candidates = [
      ...getPlaceKeyCandidates(fromPlace),
      ...(nearestFromStationId ? [`storigin:${nearestFromStationId}`] : []),
    ];
    for (const fromKey of candidates) {
      const row = chunk[fromKey];
      if (!row) continue;
      for (const toKey of getPlaceKeyCandidates(toPlace)) {
        const entry = row[toKey];
        if (Array.isArray(entry) && entry.length >= 2) {
          return {
            km: entry[0],
            minutes: entry[1],
            tollKm: typeof entry[2] === 'number' ? entry[2] : undefined,
          };
        }
      }
    }
  }

  return null;
}

export function lookupVenueFacilities(place: PlacePoint): VenueFacilities | null {
  for (const key of getPlaceKeyCandidates(place)) {
    const f = facilitiesData[key];
    if (hasValidFacilityItems(f)) {
      return f;
    }
  }
  return resolveClosestKnownPlace(place)?.facilities ?? null;
}
