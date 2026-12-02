import { CarProfile, PlacePoint, TripQuery } from '../types';
import { DEFAULT_CAR_PROFILE } from './carProfile';
import { addDaysYmd, getTodayJstYmd } from './releaseDateCalculator';
import {
  DEFAULT_DEST_PLACE,
  DEFAULT_HOME_PLACE,
  findBestLocalPlaceByText,
  inferIslandGroupFromPrefecture,
} from './placeSearch';

export type AppTab = 'planner' | 'sales';

export function getDefaultTripQuery(
  savedHome?: PlacePoint | null,
  savedCar?: CarProfile | null,
  lastDestination?: PlacePoint | null
): TripQuery {
  const fromPlace = savedHome || DEFAULT_HOME_PLACE;
  const fallbackDest =
    fromPlace.name === DEFAULT_DEST_PLACE.name
      ? findBestLocalPlaceByText('東京駅') || DEFAULT_DEST_PLACE
      : DEFAULT_DEST_PLACE;
  const toPlace = lastDestination || fallbackDest;
  const defaultDate = addDaysYmd(getTodayJstYmd(), 35);
  const car = savedCar || DEFAULT_CAR_PROFILE;

  return {
    fromPlace,
    toPlace,
    hubOverrides: {},
    departDate: defaultDate,
    nights: 1,
    people: 1,
    roundTrip: true,
    eventName: null,
    carNickname: car.nickname,
    carVehicleClass: car.vehicleClass,
    carFuelType: car.fuelType,
    carFuelEfficiency: car.fuelEfficiency,
    fuelPrice: car.fuelPrice,
    etcDiscount: car.etcDiscount,
  };
}

export function resolvePlaceFromUrlParams(
  nameParam: string | null,
  latParam: string | null,
  lngParam: string | null,
  prefParam: string | null
): PlacePoint | null {
  if (!nameParam) return null;
  const lat = Number(latParam);
  const lng = Number(lngParam);
  const pref = (prefParam || '').trim();
  const hasValidCoords = latParam !== null && lngParam !== null && Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0);
  const isJapanBounds = hasValidCoords && lat >= 20 && lat <= 46 && lng >= 122 && lng <= 154;

  if (pref === '海外' || (hasValidCoords && !isJapanBounds)) {
    return {
      id: `url:overseas:${nameParam}`,
      name: nameParam.trim(),
      prefecture: '海外',
      subtitle: '海外エリア',
      lat: hasValidCoords ? lat : 0,
      lng: hasValidCoords ? lng : 0,
      islandGroup: 'honshu',
      kind: 'spot',
    };
  }

  if (isJapanBounds) {
    return {
      id: `url:${nameParam}`,
      name: nameParam.trim(),
      prefecture: pref || '日本',
      subtitle: pref || '指定地',
      lat,
      lng,
      islandGroup: inferIslandGroupFromPrefecture(pref),
      kind: 'spot',
    };
  }
  return findBestLocalPlaceByText(nameParam);
}

export function parseInitialStateFromUrl(
  search: string,
  defaults: TripQuery
): { query: TripQuery; tab: AppTab } {
  const params = new URLSearchParams(search);
  const fromResolved = resolvePlaceFromUrlParams(
    params.get('from'),
    params.get('fromLat'),
    params.get('fromLng'),
    params.get('fromPref')
  );
  const toResolved = resolvePlaceFromUrlParams(
    params.get('to'),
    params.get('toLat'),
    params.get('toLng'),
    params.get('toPref')
  );

  const dateParam = params.get('date');
  const validDate =
    dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : defaults.departDate;

  const nightsParam = params.get('nights');
  const peopleParam = params.get('people');
  const nightsNum = nightsParam !== null && nightsParam !== '' ? Number(nightsParam) : NaN;
  const peopleNum = peopleParam !== null && peopleParam !== '' ? Number(peopleParam) : NaN;
  const rtParam = params.get('roundTrip');
  const eventParam = params.get('event');
  const tabParam = params.get('tab');

  const tab: AppTab = tabParam === 'sales' ? 'sales' : 'planner';

  return {
    tab,
    query: {
      ...defaults,
      fromPlace: fromResolved || defaults.fromPlace,
      toPlace: toResolved || defaults.toPlace,
      hubOverrides: {},
      departDate: validDate,
      nights:
        Number.isFinite(nightsNum) && nightsNum >= 0 && nightsNum <= 14 ? nightsNum : defaults.nights,
      people:
        Number.isFinite(peopleNum) && peopleNum >= 1 && peopleNum <= 10 ? peopleNum : defaults.people,
      roundTrip: rtParam === '0' || rtParam === 'false' ? false : defaults.roundTrip,
      eventName: eventParam ? eventParam.trim().slice(0, 80) : null,
    },
  };
}

export function buildShareUrl(query: TripQuery): string {
  const url = new URL(window.location.href);
  url.search = '';
  url.searchParams.set('from', query.fromPlace.name);
  url.searchParams.set('fromLat', query.fromPlace.lat.toFixed(4));
  url.searchParams.set('fromLng', query.fromPlace.lng.toFixed(4));
  if (query.fromPlace.prefecture) url.searchParams.set('fromPref', query.fromPlace.prefecture);

  url.searchParams.set('to', query.toPlace.name);
  url.searchParams.set('toLat', query.toPlace.lat.toFixed(4));
  url.searchParams.set('toLng', query.toPlace.lng.toFixed(4));
  if (query.toPlace.prefecture) url.searchParams.set('toPref', query.toPlace.prefecture);

  url.searchParams.set('date', query.departDate);
  url.searchParams.set('nights', String(query.nights));
  url.searchParams.set('people', String(query.people));
  url.searchParams.set('roundTrip', query.roundTrip ? '1' : '0');
  if (query.eventName) url.searchParams.set('event', query.eventName);
  return url.toString();
}
