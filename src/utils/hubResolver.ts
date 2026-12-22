import stationsRaw from '../data/stations.json';
import airportsRaw from '../data/airports.json';
import busHubsRaw from '../data/busHubs.json';
import { lookupLastMileRoad } from './osrmLookup';
import { detectRemoteIsland } from './islandHelper';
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
  const remoteIsland = detectRemoteIsland(place);
  // 離島（沖縄除く）で駅・バス拠点が島内にない場合、本土側拠点港の座標を基準に最寄り駅・バス拠点を選ぶ
  const mainlandAnchor =
    remoteIsland && remoteIsland.id !== 'okinawa'
      ? { lat: remoteIsland.mainlandPortLat, lng: remoteIsland.mainlandPortLng }
      : place;

  // 1. 主要駅候補（同じ島グループ内を優先。新幹線駅・ランク1駅を優遇、同一都道府県を優先）
  const sameIslandStations = stations.filter((s) => s.islandGroup === place.islandGroup);
  const stationPool = sameIslandStations.length > 0 ? sameIslandStations : stations;
  const stationCandidates: HubCandidate<RailStationNode>[] = stationPool
    .map((node) => {
      const distanceKm = Math.round(calcDistanceKm(mainlandAnchor, node));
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
    .map(({ node, distanceKm, accessMinutes }) => {
      const osrm = !remoteIsland ? lookupLastMileRoad(place, 'stations', node.id) : null;
      return {
        node,
        distanceKm: osrm && osrm.minutes < 180 ? Math.round(osrm.km) : distanceKm,
        accessMinutes: osrm && osrm.minutes < 180 ? Math.max(5, osrm.minutes) : accessMinutes,
      };
    });

  // 2. 主要空港候補（同じ島グループ内を優先。離島では島内空港を最優先）
  const sameIslandAirports = airports.filter((a) => a.islandGroup === place.islandGroup);
  const airportPool = sameIslandAirports.length > 0 ? sameIslandAirports : airports;
  const airportCandidates: HubCandidate<AirportNode>[] = airportPool
    .map((node) => {
      const distanceKm = Math.round(calcDistanceKm(place, node));
      // 離島で島内空港（概ね65km以内）がある場合は、本土大型空港のランク優遇で負けないよう距離優先にする
      const isLocalIslandAirport = Boolean(remoteIsland && distanceKm <= 65);
      const penalty = isLocalIslandAirport ? 0 : node.hubRank === 3 ? 18 : node.hubRank === 2 ? 6 : 0;
      const prefPenalty = calcPrefecturePenalty(place, node.prefecture);
      const seaCrossPenalty = remoteIsland && !isLocalIslandAirport ? 500 : 0;
      return {
        node,
        distanceKm,
        accessMinutes: estimateAccessMinutes(distanceKm),
        score: distanceKm + penalty + prefPenalty + seaCrossPenalty,
      };
    })
    .sort((a, b) => a.score - b.score)
    .slice(0, 3)
    .map(({ node, distanceKm, accessMinutes }) => {
      const osrm = lookupLastMileRoad(place, 'airports', node.code);
      const validOsrm = osrm && (!remoteIsland || osrm.minutes < 180);
      return {
        node,
        distanceKm: validOsrm ? Math.round(osrm.km) : distanceKm,
        accessMinutes: validOsrm ? Math.max(8, osrm.minutes) : accessMinutes,
      };
    });

  // 3. 高速バス拠点候補（同一都道府県を優先）
  const sameIslandBuses = busHubs.filter((b) => b.islandGroup === place.islandGroup);
  const busPool = sameIslandBuses.length > 0 ? sameIslandBuses : busHubs;
  const busCandidates: HubCandidate<BusHubNode>[] = busPool
    .map((node) => {
      const distanceKm = Math.round(calcDistanceKm(mainlandAnchor, node));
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
    .map(({ node, distanceKm, accessMinutes }) => {
      const osrm = !remoteIsland ? lookupLastMileRoad(place, 'busHubs', node.id) : null;
      return {
        node,
        distanceKm: osrm && osrm.minutes < 180 ? Math.round(osrm.km) : distanceKm,
        accessMinutes: osrm && osrm.minutes < 180 ? Math.max(5, osrm.minutes) : accessMinutes,
      };
    });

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
  const tripStraightKm = calcDistanceKm(fromPlace, toPlace);
  const fromCandidates = resolveNearestHubs(fromPlace);
  const toCandidatesRaw = resolveNearestHubs(toPlace);

  // 目的地側ハブのフィルタリング：
  // 出発地からの距離の方が出発地よりも手前にある（dFrom < dTo）拠点は、手前逆行のため優先度を下げる
  const filterToCandidates = <T extends { lat: number; lng: number }>(
    list: HubCandidate<T>[]
  ): HubCandidate<T>[] => {
    return [...list].sort((a, b) => {
      const aFromD = calcDistanceKm(fromPlace, a.node);
      const aToD = calcDistanceKm(toPlace, a.node);
      const bFromD = calcDistanceKm(fromPlace, b.node);
      const bToD = calcDistanceKm(toPlace, b.node);
      const aIsBackward = aFromD < aToD;
      const bIsBackward = bFromD < bToD;
      if (aIsBackward !== bIsBackward) {
        return aIsBackward ? 1 : -1;
      }
      return a.distanceKm - b.distanceKm;
    });
  };

  const toCandidates: SideHubResolution = {
    stations: filterToCandidates(toCandidatesRaw.stations),
    airports: filterToCandidates(toCandidatesRaw.airports),
    busHubs: filterToCandidates(toCandidatesRaw.busHubs),
  };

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

  // 1. 飛行機適用判定：直線距離200km以上（または海越え別島）かつ直行便あり
  const airKm = calcDistanceKm(fromAirport.node, toAirport.node);
  const involvesSeaCross = fromAirport.node.islandGroup !== toAirport.node.islandGroup;
  const isFlightApplicable =
    tripStraightKm >= 200 &&
    (airKm >= 200 || involvesSeaCross) &&
    fromAirport.node.code !== toAirport.node.code;
  const flightInapplicableReason = !isFlightApplicable
    ? `区間距離 約${Math.round(tripStraightKm)}km（近距離のため国内線対象外・陸路推奨）`
    : undefined;

  // 2. JR・新幹線適用判定：直線距離50km以上かつ同一駅でなく駅間40km以上（新幹線駅有無に関わらずJR特急・在来線比較が可能）
  const railKm = calcDistanceKm(fromStation.node, toStation.node);
  const isShinkansenApplicable =
    tripStraightKm >= 50 &&
    railKm >= 40 &&
    fromStation.node.id !== toStation.node.id;
  const shinkansenInapplicableReason = !isShinkansenApplicable
    ? `区間距離 約${Math.round(tripStraightKm)}km（近距離のため特急・新幹線対象外・普通列車や車推奨）`
    : undefined;

  // 3. 高速バス適用判定：直線距離50km以上かつ同一バスターミナルでない
  const isBusApplicable =
    tripStraightKm >= 50 &&
    fromBusHub.node.id !== toBusHub.node.id;
  const busInapplicableReason = !isBusApplicable
    ? `区間距離 約${Math.round(tripStraightKm)}km（近距離のため都市間高速バス運行外）`
    : undefined;

  return {
    fromStation,
    toStation,
    fromAirport,
    toAirport,
    fromBusHub,
    toBusHub,
    fromCandidates,
    toCandidates,
    isFlightApplicable,
    isShinkansenApplicable,
    isBusApplicable,
    flightInapplicableReason,
    shinkansenInapplicableReason,
    busInapplicableReason,
  };
}
