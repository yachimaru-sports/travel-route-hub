import stationsRaw from '../data/stations.json';
import airportsRaw from '../data/airports.json';
import busHubsRaw from '../data/busHubs.json';
import {
  AirportNode,
  BusHubNode,
  HubCandidate,
  PlacePoint,
  RailStationNode,
  ResolvedRouteHubs,
  SelectedHubOverrides,
  SideHubResolution,
} from '../types';

const stations = stationsRaw as RailStationNode[];
const airports = airportsRaw as AirportNode[];
const busHubs = busHubsRaw as BusHubNode[];

/** 2点間の直線距離（km） */
export function calcDistanceKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function estimateAccessMinutes(distKm: number): number {
  if (distKm < 1.5) return 5;
  const roadKm = distKm * 1.25;
  return Math.max(8, Math.round((roadKm / 40) * 60 + 5));
}

function calcPrefecturePenalty(place: PlacePoint, nodePrefecture?: string): number {
  if (!place.prefecture || place.prefecture === '日本' || !nodePrefecture) return 0;
  // 同一都道府県内のハブを強く優先。他県ハブには海越え・陸路迂回ペナルティ
  return place.prefecture === nodePrefecture ? 0 : 35;
}

/**
 * 任意の場所（自宅・観光地・市町村）から最寄り主要駅・最寄り空港・最寄り高速バス拠点を上位3候補特定する
 */
export function resolveNearestHubs(place: PlacePoint): SideHubResolution {
  // 1. 主要駅候補（同じ島グループ内を優先。新幹線駅・ランク1駅を優遇、同一都道府県を優先）
  const sameIslandStations = stations.filter((s) => s.islandGroup === place.islandGroup);
  const stationPool = sameIslandStations.length > 0 ? sameIslandStations : stations;
  const stationCandidates: HubCandidate<RailStationNode>[] = stationPool
    .map((node) => {
      const distanceKm = Math.round(calcDistanceKm(place, node));
      const bonus = (node.isShinkansen ? 8 : 0) + (node.hubRank === 1 ? 6 : 0);
      const prefPenalty = calcPrefecturePenalty(place, node.prefecture);
      return {
        node,
        distanceKm,
        accessMinutes: estimateAccessMinutes(distanceKm),
        score: distanceKm - bonus + prefPenalty,
      };
    })
    .sort((a, b) => a.score - b.score)
    .slice(0, 3)
    .map(({ node, distanceKm, accessMinutes }) => ({ node, distanceKm, accessMinutes }));

  // 2. 主要空港候補（同じ島グループ内を優先。大規模幹線空港を優遇、同一都道府県を優先）
  const sameIslandAirports = airports.filter((a) => a.islandGroup === place.islandGroup);
  const airportPool = sameIslandAirports.length > 0 ? sameIslandAirports : airports;
  const airportCandidates: HubCandidate<AirportNode>[] = airportPool
    .map((node) => {
      const distanceKm = Math.round(calcDistanceKm(place, node));
      const penalty = node.hubRank === 3 ? 18 : node.hubRank === 2 ? 6 : 0;
      const prefPenalty = calcPrefecturePenalty(place, node.prefecture);
      return {
        node,
        distanceKm,
        accessMinutes: estimateAccessMinutes(distanceKm),
        score: distanceKm + penalty + prefPenalty,
      };
    })
    .sort((a, b) => a.score - b.score)
    .slice(0, 3)
    .map(({ node, distanceKm, accessMinutes }) => ({ node, distanceKm, accessMinutes }));

  // 3. 高速バス拠点候補（同一都道府県を優先）
  const sameIslandBuses = busHubs.filter((b) => b.islandGroup === place.islandGroup);
  const busPool = sameIslandBuses.length > 0 ? sameIslandBuses : busHubs;
  const busCandidates: HubCandidate<BusHubNode>[] = busPool
    .map((node) => {
      const distanceKm = Math.round(calcDistanceKm(place, node));
      const prefPenalty = calcPrefecturePenalty(place, node.prefecture);
      return {
        node,
        distanceKm,
        accessMinutes: estimateAccessMinutes(distanceKm),
        score: distanceKm + prefPenalty,
      };
    })
    .sort((a, b) => a.score - b.score)
    .slice(0, 3)
    .map(({ node, distanceKm, accessMinutes }) => ({ node, distanceKm, accessMinutes }));

  return {
    stations: stationCandidates,
    airports: airportCandidates,
    busHubs: busCandidates,
  };
}

/**
 * 出発側・到着側の候補群とユーザー手動切替(overrides)から、実際に比較に使う主要拠点を決定
 */
export function selectActiveHubs(
  fromPlace: PlacePoint,
  toPlace: PlacePoint,
  overrides: SelectedHubOverrides
): ResolvedRouteHubs {
  const fromCandidates = resolveNearestHubs(fromPlace);
  const toCandidates = resolveNearestHubs(toPlace);

  const fromStation =
    fromCandidates.stations.find((c) => c.node.id === overrides.fromStationId) ||
    fromCandidates.stations[0];
  const toStation =
    toCandidates.stations.find((c) => c.node.id === overrides.toStationId) ||
    toCandidates.stations[0];

  const fromAirport =
    fromCandidates.airports.find((c) => c.node.code === overrides.fromAirportCode) ||
    fromCandidates.airports[0];
  const toAirport =
    toCandidates.airports.find((c) => c.node.code === overrides.toAirportCode) ||
    toCandidates.airports[0];

  const fromBusHub =
    fromCandidates.busHubs.find((c) => c.node.id === overrides.fromBusHubId) ||
    fromCandidates.busHubs[0];
  const toBusHub =
    toCandidates.busHubs.find((c) => c.node.id === overrides.toBusHubId) ||
    toCandidates.busHubs[0];

  return {
    fromStation,
    toStation,
    fromAirport,
    toAirport,
    fromBusHub,
    toBusHub,
    fromCandidates,
    toCandidates,
  };
}
