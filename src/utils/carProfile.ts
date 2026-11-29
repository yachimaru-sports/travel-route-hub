import { CarProfile, FuelType, VehicleClass } from '../types';

export const VEHICLE_CLASS_META: Record<
  VehicleClass,
  {
    label: string;
    shortDesc: string;
    tollRate: number;
    tollBadge: string;
    seikanFerryYen: number;
    honshiBridgeYen: number;
  }
> = {
  standard: {
    label: '普通車',
    shortDesc: 'セダン・SUV・ミニバン・HV',
    tollRate: 1.0,
    tollBadge: '1.0x',
    seikanFerryYen: 18000,
    honshiBridgeYen: 2500,
  },
  kei: {
    label: '軽自動車',
    shortDesc: '軽バン・軽トールワゴン等',
    tollRate: 0.8,
    tollBadge: '0.8x（約2割安）',
    seikanFerryYen: 14500,
    honshiBridgeYen: 2000,
  },
  motorcycle: {
    label: '二輪車（バイク）',
    shortDesc: '高速道路通行可能バイク',
    tollRate: 0.8,
    tollBadge: '0.8x（軽と同額）',
    seikanFerryYen: 6500,
    honshiBridgeYen: 1500,
  },
  medium: {
    label: '中型車',
    shortDesc: 'キャンピングカー・マイクロ等',
    tollRate: 1.2,
    tollBadge: '1.2x',
    seikanFerryYen: 24000,
    honshiBridgeYen: 3000,
  },
};

export const FUEL_TYPE_META: Record<
  FuelType,
  {
    label: string;
    defaultPrice: number;
    priceUnit: string;
    effUnit: string;
    defaultEfficiency: number;
    costLabel: string;
  }
> = {
  regular: {
    label: 'レギュラー',
    defaultPrice: 175,
    priceUnit: '円/L',
    effUnit: 'km/L',
    defaultEfficiency: 16,
    costLabel: 'ガソリン代',
  },
  premium: {
    label: 'ハイオク',
    defaultPrice: 186,
    priceUnit: '円/L',
    effUnit: 'km/L',
    defaultEfficiency: 13,
    costLabel: 'ガソリン代',
  },
  diesel: {
    label: '軽油',
    defaultPrice: 155,
    priceUnit: '円/L',
    effUnit: 'km/L',
    defaultEfficiency: 16,
    costLabel: '燃料代（軽油）',
  },
  ev: {
    label: '電気 (EV)',
    defaultPrice: 38,
    priceUnit: '円/kWh',
    effUnit: 'km/kWh',
    defaultEfficiency: 6.5,
    costLabel: '電気代',
  },
};

export interface CarPreset {
  id: string;
  label: string;
  sub: string;
  profile: Omit<CarProfile, 'nickname' | 'etcDiscount'>;
}

export const CAR_PRESETS: CarPreset[] = [
  {
    id: 'hybrid',
    label: 'ハイブリッド普通車',
    sub: '普通車 · 24 km/L · レギュラー',
    profile: {
      vehicleClass: 'standard',
      fuelType: 'regular',
      fuelEfficiency: 24,
      fuelPrice: 175,
    },
  },
  {
    id: 'gasoline',
    label: 'ガソリン普通車・SUV',
    sub: '普通車 · 15 km/L · レギュラー',
    profile: {
      vehicleClass: 'standard',
      fuelType: 'regular',
      fuelEfficiency: 15,
      fuelPrice: 175,
    },
  },
  {
    id: 'kei',
    label: '軽自動車',
    sub: '軽自動車(0.8x) · 20 km/L · レギュラー',
    profile: {
      vehicleClass: 'kei',
      fuelType: 'regular',
      fuelEfficiency: 20,
      fuelPrice: 175,
    },
  },
  {
    id: 'diesel',
    label: 'ディーゼルSUV・ミニバン',
    sub: '普通車 · 16 km/L · 軽油',
    profile: {
      vehicleClass: 'standard',
      fuelType: 'diesel',
      fuelEfficiency: 16,
      fuelPrice: 155,
    },
  },
  {
    id: 'bike',
    label: 'バイク（二輪車）',
    sub: '二輪車(0.8x) · 30 km/L · レギュラー',
    profile: {
      vehicleClass: 'motorcycle',
      fuelType: 'regular',
      fuelEfficiency: 30,
      fuelPrice: 175,
    },
  },
];

export const DEFAULT_CAR_PROFILE: CarProfile = {
  nickname: '',
  vehicleClass: 'standard',
  fuelType: 'regular',
  fuelEfficiency: 16,
  fuelPrice: 175,
  etcDiscount: 'holiday',
};

export function formatCarProfileBadge(profile: CarProfile): string {
  const vc = VEHICLE_CLASS_META[profile.vehicleClass]?.label || '普通車';
  const fuel = FUEL_TYPE_META[profile.fuelType] || FUEL_TYPE_META.regular;
  const spec = `${vc} · ${profile.fuelEfficiency}${fuel.effUnit} · ${fuel.label}`;
  if (profile.nickname.trim()) {
    return `${profile.nickname.trim()}（${vc} · ${profile.fuelEfficiency}${fuel.effUnit}）`;
  }
  return spec;
}
