import { CarProfile, EtcDiscountMode, PlacePoint } from '../types';
import { DEFAULT_CAR_PROFILE } from './carProfile';

const KEYS = {
  homePlace: 'travel_route_hub_home_place_v1',
  destinationHistory: 'travel_route_hub_dest_history_v1',
  carProfile: 'travel_route_hub_car_profile_v1',
  legacyCarSettings: 'travel_route_hub_car_settings_v1',
  savedSales: 'travel_route_hub_saved_sales_v1',
};

const MAX_DEST_HISTORY = 8;

export interface SavedCarSettings {
  carFuelEfficiency: number;
  fuelPrice: number;
  etcDiscount: EtcDiscountMode;
}

export function loadHomePlace(): PlacePoint | null {
  try {
    const raw = localStorage.getItem(KEYS.homePlace);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<PlacePoint>;
    if (
      p &&
      typeof p.name === 'string' &&
      typeof p.lat === 'number' &&
      typeof p.lng === 'number' &&
      p.islandGroup
    ) {
      return p as PlacePoint;
    }
  } catch {
    // ignore
  }
  return null;
}

export function saveHomePlace(place: PlacePoint): void {
  try {
    localStorage.setItem(KEYS.homePlace, JSON.stringify(place));
  } catch {
    // ignore
  }
}

export function loadCarProfile(): CarProfile {
  try {
    const raw = localStorage.getItem(KEYS.carProfile);
    if (raw) {
      const p = JSON.parse(raw) as Partial<CarProfile>;
      return {
        nickname: typeof p.nickname === 'string' ? p.nickname : '',
        vehicleClass:
          p.vehicleClass === 'kei' ||
          p.vehicleClass === 'motorcycle' ||
          p.vehicleClass === 'medium' ||
          p.vehicleClass === 'standard'
            ? p.vehicleClass
            : DEFAULT_CAR_PROFILE.vehicleClass,
        fuelType:
          p.fuelType === 'premium' ||
          p.fuelType === 'diesel' ||
          p.fuelType === 'ev' ||
          p.fuelType === 'regular'
            ? p.fuelType
            : DEFAULT_CAR_PROFILE.fuelType,
        fuelEfficiency: Number(p.fuelEfficiency) || DEFAULT_CAR_PROFILE.fuelEfficiency,
        fuelPrice: Number(p.fuelPrice) || DEFAULT_CAR_PROFILE.fuelPrice,
        etcDiscount:
          p.etcDiscount === 'normal' || p.etcDiscount === 'night' || p.etcDiscount === 'holiday'
            ? p.etcDiscount
            : DEFAULT_CAR_PROFILE.etcDiscount,
      };
    }
    // 旧形式のマイグレーション
    const legacyRaw = localStorage.getItem(KEYS.legacyCarSettings);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as Partial<SavedCarSettings>;
      return {
        ...DEFAULT_CAR_PROFILE,
        fuelEfficiency: Number(legacy.carFuelEfficiency) || DEFAULT_CAR_PROFILE.fuelEfficiency,
        fuelPrice: Number(legacy.fuelPrice) || DEFAULT_CAR_PROFILE.fuelPrice,
        etcDiscount:
          legacy.etcDiscount === 'normal' ||
          legacy.etcDiscount === 'night' ||
          legacy.etcDiscount === 'holiday'
            ? legacy.etcDiscount
            : DEFAULT_CAR_PROFILE.etcDiscount,
      };
    }
  } catch {
    // ignore
  }
  return { ...DEFAULT_CAR_PROFILE };
}

export function saveCarProfile(profile: CarProfile): void {
  try {
    localStorage.setItem(KEYS.carProfile, JSON.stringify(profile));
  } catch {
    // ignore
  }
}

export function loadSavedSaleIds(): string[] {
  try {
    const raw = localStorage.getItem(KEYS.savedSales);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

export function saveSaleIds(ids: string[]): void {
  try {
    localStorage.setItem(KEYS.savedSales, JSON.stringify(ids));
  } catch {
    // ignore
  }
}

function isValidPlacePoint(p: unknown): p is PlacePoint {
  if (!p || typeof p !== 'object') return false;
  const item = p as Partial<PlacePoint>;
  return (
    typeof item.name === 'string' &&
    item.name.trim().length > 0 &&
    typeof item.lat === 'number' &&
    Number.isFinite(item.lat) &&
    typeof item.lng === 'number' &&
    Number.isFinite(item.lng) &&
    typeof item.islandGroup === 'string'
  );
}

function isSameDestination(a: PlacePoint, b: PlacePoint): boolean {
  return `${a.prefecture}:${a.name}` === `${b.prefecture}:${b.name}`;
}

/** 目的地の入力履歴を最大8件まで読み込む（先頭が直近の入力） */
export function loadDestinationHistory(): PlacePoint[] {
  try {
    const raw = localStorage.getItem(KEYS.destinationHistory);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidPlacePoint).slice(0, MAX_DEST_HISTORY);
  } catch {
    return [];
  }
}

/** 目的地を重複排除して履歴の先頭へ追加し、localStorageへ保存して返す */
export function pushDestinationHistory(place: PlacePoint, prev?: PlacePoint[]): PlacePoint[] {
  if (!isValidPlacePoint(place)) {
    return prev ?? loadDestinationHistory();
  }
  const current = prev ?? loadDestinationHistory();
  const next = [place, ...current.filter((item) => !isSameDestination(item, place))].slice(
    0,
    MAX_DEST_HISTORY
  );
  try {
    localStorage.setItem(KEYS.destinationHistory, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

/** 指定した目的地を履歴から1件削除して保存・返却する */
export function removeDestinationHistoryItem(
  target: PlacePoint,
  prev?: PlacePoint[]
): PlacePoint[] {
  const current = prev ?? loadDestinationHistory();
  const next = current.filter((item) => !isSameDestination(item, target));
  try {
    localStorage.setItem(KEYS.destinationHistory, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

/** 目的地履歴をすべて消去する */
export function clearDestinationHistory(): void {
  try {
    localStorage.removeItem(KEYS.destinationHistory);
  } catch {
    // ignore
  }
}
