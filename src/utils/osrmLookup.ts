import osrmRaw from '../data/osrmPrecomputed.json';
import { PlacePoint } from '../types';

type HubKind = 'stations' | 'airports' | 'busHubs' | 'roadNodes';

interface OsrmPrecomputedData {
  generatedAt: string | null;
  lastMile: Record<string, Partial<Record<HubKind, Record<string, [number, number]>>>>;
  cityToPlace: Record<string, Record<string, [number, number]>>;
}

const osrmData = osrmRaw as unknown as OsrmPrecomputedData;

function getPlaceKeyCandidates(place: PlacePoint): string[] {
  const id = place.id || '';
  if (!id) return [];
  if (id.startsWith('city:') || id.startsWith('spot:') || id.startsWith('event:')) {
    return [id];
  }
  return [`city:${id}`, `spot:${id}`, `event:${id}`, id];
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
  toPlace: PlacePoint
): { km: number; minutes: number } | null {
  for (const fromKey of getPlaceKeyCandidates(fromPlace)) {
    const row = osrmData.cityToPlace?.[fromKey];
    if (!row) continue;
    for (const toKey of getPlaceKeyCandidates(toPlace)) {
      const entry = row[toKey];
      if (Array.isArray(entry) && entry.length === 2) {
        return { km: entry[0], minutes: entry[1] };
      }
    }
  }
  return null;
}
