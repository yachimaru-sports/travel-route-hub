import { PlacePoint } from '../types';

export interface RemoteIslandSeaInfo {
  id: string;
  label: string;
  /** 本土側拠点港名 */
  mainlandPortName: string;
  /** 推奨される本土側拠点都市・駅付近の座標（フェリー・高速船の出発港） */
  mainlandPortLat: number;
  mainlandPortLng: number;
  /** 海路片道所要時間（分）：高速船またはフェリー */
  seaMinutes: number;
  /** 海路片道大人1人運賃目安（円）：旅客のみ */
  seaOneWayFareYen: number;
  /** 交通手段表記（高速船 / フェリー） */
  vesselLabel: string;
  /** 島内に定期便空港があるか */
  hasAirport: boolean;
}

const REMOTE_ISLANDS: RemoteIslandSeaInfo[] = [
  {
    id: 'yakushima',
    label: '屋久島',
    mainlandPortName: '鹿児島港',
    mainlandPortLat: 31.5928,
    mainlandPortLng: 130.5633,
    seaMinutes: 150,
    seaOneWayFareYen: 10500,
    vesselLabel: '高速船トッピー・ロケット',
    hasAirport: true,
  },
  {
    id: 'tanegashima',
    label: '種子島',
    mainlandPortName: '鹿児島港',
    mainlandPortLat: 31.5928,
    mainlandPortLng: 130.5633,
    seaMinutes: 100,
    seaOneWayFareYen: 8700,
    vesselLabel: '高速船トッピー・ロケット',
    hasAirport: true,
  },
  {
    id: 'amami',
    label: '奄美大島',
    mainlandPortName: '鹿児島新港',
    mainlandPortLat: 31.5844,
    mainlandPortLng: 130.5618,
    seaMinutes: 660,
    seaOneWayFareYen: 15200,
    vesselLabel: 'フェリー（鹿児島新港発）',
    hasAirport: true,
  },
  {
    id: 'goto-fukue',
    label: '五島列島（福江島）',
    mainlandPortName: '長崎港',
    mainlandPortLat: 32.7438,
    mainlandPortLng: 129.8698,
    seaMinutes: 85,
    seaOneWayFareYen: 8770,
    vesselLabel: 'ジェットフォイル（長崎港発）',
    hasAirport: true,
  },
  {
    id: 'kamigoto',
    label: '上五島',
    mainlandPortName: '長崎港・佐世保港',
    mainlandPortLat: 32.7438,
    mainlandPortLng: 129.8698,
    seaMinutes: 100,
    seaOneWayFareYen: 7500,
    vesselLabel: '高速船（長崎港・佐世保港発）',
    hasAirport: false,
  },
  {
    id: 'tsushima',
    label: '対馬',
    mainlandPortName: '博多港',
    mainlandPortLat: 33.6042,
    mainlandPortLng: 130.4044,
    seaMinutes: 135,
    seaOneWayFareYen: 8170,
    vesselLabel: 'ジェットフォイル（博多港発）',
    hasAirport: true,
  },
  {
    id: 'sado',
    label: '佐渡島',
    mainlandPortName: '新潟港',
    mainlandPortLat: 37.9328,
    mainlandPortLng: 139.0596,
    seaMinutes: 67,
    seaOneWayFareYen: 7130,
    vesselLabel: 'ジェットフォイル（新潟港発）',
    hasAirport: false,
  },
  {
    id: 'oki',
    label: '隠岐諸島',
    mainlandPortName: '七類港・境港',
    mainlandPortLat: 35.5698,
    mainlandPortLng: 133.2294,
    seaMinutes: 70,
    seaOneWayFareYen: 6600,
    vesselLabel: '高速船レインボージェット',
    hasAirport: true,
  },
  {
    id: 'rishiri',
    label: '利尻島・礼文島',
    mainlandPortName: '稚内港',
    mainlandPortLat: 45.4153,
    mainlandPortLng: 141.6789,
    seaMinutes: 105,
    seaOneWayFareYen: 3420,
    vesselLabel: 'ハートランドフェリー（稚内港発）',
    hasAirport: true,
  },
  {
    id: 'shodoshima',
    label: '小豆島',
    mainlandPortName: '高松港・新岡山港',
    mainlandPortLat: 34.3536,
    mainlandPortLng: 134.0493,
    seaMinutes: 35,
    seaOneWayFareYen: 1200,
    vesselLabel: '高速艇・フェリー',
    hasAirport: false,
  },
  {
    id: 'izu-islands',
    label: '伊豆諸島',
    mainlandPortName: '東京竹芝桟橋',
    mainlandPortLat: 35.6548,
    mainlandPortLng: 139.7623,
    seaMinutes: 120,
    seaOneWayFareYen: 9000,
    vesselLabel: '高速ジェット船（竹芝発）',
    hasAirport: true,
  },
];

const ISLAND_BY_ID = new Map(REMOTE_ISLANDS.map((r) => [r.id, r]));

/**
 * 本土4島（本州・北海道・四国・九州）および橋で繋がっている島以外の「海路/空路必須の離島」を判定する。
 * 沖縄県全域は islandGroup === 'okinawa' で別途判定されるため、ここでは沖縄以外の離島情報または沖縄情報を返す。
 */
export function detectRemoteIsland(place: PlacePoint): RemoteIslandSeaInfo | null {
  const { lat, lng, prefecture, name } = place;

  // 沖縄県（本島・石垣・宮古・周辺離島）
  if (place.islandGroup === 'okinawa' || prefecture === '沖縄県') {
    return {
      id: 'okinawa',
      label: '沖縄・離島',
      mainlandPortName: '那覇空港・現地空港',
      mainlandPortLat: 26.1958,
      mainlandPortLng: 127.6459,
      seaMinutes: 0,
      seaOneWayFareYen: 0,
      vesselLabel: '空路',
      hasAirport: true,
    };
  }

  // 屋久島（座標が屋久島周辺）
  if (lat >= 30.15 && lat <= 30.48 && lng >= 130.32 && lng <= 130.72) {
    return ISLAND_BY_ID.get('yakushima')!;
  }
  // 種子島
  if (lat >= 30.33 && lat <= 30.88 && lng >= 130.82 && lng <= 131.12) {
    return ISLAND_BY_ID.get('tanegashima')!;
  }
  // 奄美群島（鹿児島県で北緯29.5度未満）
  if (prefecture === '鹿児島県' && lat < 29.5) {
    return ISLAND_BY_ID.get('amami')!;
  }
  // 五島列島（福江島・中通島など長崎県西方）
  if (prefecture === '長崎県' && lng <= 129.25 && lat >= 32.5 && lat <= 33.4) {
    if (name.includes('上五島') || lat >= 32.85) {
      return ISLAND_BY_ID.get('kamigoto')!;
    }
    return ISLAND_BY_ID.get('goto-fukue')!;
  }
  // 対馬
  if (prefecture === '長崎県' && lat >= 34.0) {
    return ISLAND_BY_ID.get('tsushima')!;
  }
  // 佐渡島
  if (prefecture === '新潟県' && lng <= 138.65 && lat >= 37.75 && lat <= 38.38) {
    return ISLAND_BY_ID.get('sado')!;
  }
  // 隠岐諸島
  if (prefecture === '島根県' && lat >= 35.95) {
    return ISLAND_BY_ID.get('oki')!;
  }
  // 利尻・礼文
  if (prefecture === '北海道' && lat >= 45.05 && lng <= 141.38) {
    return ISLAND_BY_ID.get('rishiri')!;
  }
  // 小豆島
  if (prefecture === '香川県' && lat >= 34.42 && lng >= 134.15) {
    return ISLAND_BY_ID.get('shodoshima')!;
  }
  // 伊豆諸島
  if (prefecture === '東京都' && lat <= 34.95) {
    return ISLAND_BY_ID.get('izu-islands')!;
  }

  return null;
}

export function isRemoteIslandPlace(place: PlacePoint): boolean {
  return detectRemoteIsland(place) !== null;
}
