/**
 * 主要新幹線・JR特急ルートの基準片道運賃（円）＆標準所要時間（分）マスタ
 * - 発着駅IDの双方向で一致し、距離概算より実態に近い基準値を提供する
 * - ※通常指定席・特急利用時の目安（早特・季節変動は transportCalculator.ts 側で反映）
 */
export interface RailRouteBenchmark {
  fromId: string;
  toId: string;
  /** 通常期 片道基準運賃＋特急料金（円） */
  regularOneWayYen: number;
  /** 標準片道乗車時間（分・乗換標準待ち含む） */
  rideMinutes: number;
  /** ルート補足（列車名など） */
  routeLabel: string;
}

const RAIL_BENCHMARKS: RailRouteBenchmark[] = [
  // 東海道・山陽新幹線
  { fromId: 'tokyo', toId: 'nagoya', regularOneWayYen: 11300, rideMinutes: 98, routeLabel: '東海道新幹線 のぞみ' },
  { fromId: 'tokyo', toId: 'kyoto', regularOneWayYen: 14170, rideMinutes: 132, routeLabel: '東海道新幹線 のぞみ' },
  { fromId: 'tokyo', toId: 'shinosaka', regularOneWayYen: 14720, rideMinutes: 148, routeLabel: '東海道新幹線 のぞみ' },
  { fromId: 'tokyo', toId: 'okayama', regularOneWayYen: 17600, rideMinutes: 195, routeLabel: '東海道・山陽新幹線 のぞみ' },
  { fromId: 'tokyo', toId: 'hiroshima', regularOneWayYen: 19440, rideMinutes: 235, routeLabel: '東海道・山陽新幹線 のぞみ' },
  { fromId: 'tokyo', toId: 'hakata', regularOneWayYen: 23390, rideMinutes: 295, routeLabel: '東海道・山陽新幹線 のぞみ' },
  { fromId: 'shinagawa', toId: 'shinosaka', regularOneWayYen: 14720, rideMinutes: 141, routeLabel: '東海道新幹線 のぞみ' },
  { fromId: 'shinagawa', toId: 'hiroshima', regularOneWayYen: 19440, rideMinutes: 228, routeLabel: '東海道・山陽新幹線 のぞみ' },
  { fromId: 'shinyokohama', toId: 'shinosaka', regularOneWayYen: 14170, rideMinutes: 130, routeLabel: '東海道新幹線 のぞみ' },
  { fromId: 'nagoya', toId: 'shinosaka', regularOneWayYen: 6680, rideMinutes: 50, routeLabel: '東海道新幹線 のぞみ' },
  { fromId: 'nagoya', toId: 'hiroshima', regularOneWayYen: 14170, rideMinutes: 135, routeLabel: '東海道・山陽新幹線 のぞみ' },
  { fromId: 'nagoya', toId: 'hakata', regularOneWayYen: 18670, rideMinutes: 198, routeLabel: '東海道・山陽新幹線 のぞみ' },
  { fromId: 'shinosaka', toId: 'okayama', regularOneWayYen: 6460, rideMinutes: 46, routeLabel: '山陽新幹線 のぞみ' },
  { fromId: 'shinosaka', toId: 'hiroshima', regularOneWayYen: 10630, rideMinutes: 84, routeLabel: '山陽新幹線 のぞみ' },
  { fromId: 'shinosaka', toId: 'hakata', regularOneWayYen: 15600, rideMinutes: 148, routeLabel: '山陽新幹線 のぞみ' },
  { fromId: 'hiroshima', toId: 'okayama', regularOneWayYen: 6240, rideMinutes: 39, routeLabel: '山陽新幹線 のぞみ' },
  { fromId: 'hiroshima', toId: 'hakata', regularOneWayYen: 9420, rideMinutes: 64, routeLabel: '山陽新幹線 のぞみ' },
  { fromId: 'hiroshima', toId: 'kokura', regularOneWayYen: 7560, rideMinutes: 47, routeLabel: '山陽新幹線 のぞみ' },

  // 東北・北海道・上越・北陸新幹線
  { fromId: 'tokyo', toId: 'sendai', regularOneWayYen: 11410, rideMinutes: 94, routeLabel: '東北新幹線 はやぶさ' },
  { fromId: 'tokyo', toId: 'morioka', regularOneWayYen: 15010, rideMinutes: 135, routeLabel: '東北新幹線 はやぶさ' },
  { fromId: 'tokyo', toId: 'shinaomori', regularOneWayYen: 17670, rideMinutes: 185, routeLabel: '東北新幹線 はやぶさ' },
  { fromId: 'tokyo', toId: 'shinhakodatehokuto', regularOneWayYen: 23430, rideMinutes: 245, routeLabel: '東北・北海道新幹線 はやぶさ' },
  { fromId: 'tokyo', toId: 'akita', regularOneWayYen: 18220, rideMinutes: 225, routeLabel: '秋田新幹線 こまち' },
  { fromId: 'tokyo', toId: 'yamagata', regularOneWayYen: 11450, rideMinutes: 165, routeLabel: '山形新幹線 つばさ' },
  { fromId: 'tokyo', toId: 'niigata', regularOneWayYen: 10760, rideMinutes: 115, routeLabel: '上越新幹線 とき' },
  { fromId: 'tokyo', toId: 'nagano', regularOneWayYen: 8340, rideMinutes: 84, routeLabel: '北陸新幹線 かがやき・はくたか' },
  { fromId: 'tokyo', toId: 'toyama', regularOneWayYen: 12960, rideMinutes: 130, routeLabel: '北陸新幹線 かがやき' },
  { fromId: 'tokyo', toId: 'kanazawa', regularOneWayYen: 14380, rideMinutes: 150, routeLabel: '北陸新幹線 かがやき' },
  { fromId: 'tokyo', toId: 'fukui', regularOneWayYen: 15810, rideMinutes: 175, routeLabel: '北陸新幹線 かがやき' },
  { fromId: 'shinosaka', toId: 'kanazawa', regularOneWayYen: 9410, rideMinutes: 132, routeLabel: 'サンダーバード＋北陸新幹線' },

  // JR在来線・特急（中央線・北海道・九州・中国・四国など）
  { fromId: 'shinjuku', toId: 'matsumoto', regularOneWayYen: 6620, rideMinutes: 158, routeLabel: 'JR中央線特急 あずさ' },
  { fromId: 'tokyo', toId: 'matsumoto', regularOneWayYen: 6950, rideMinutes: 175, routeLabel: 'JR中央線特急 あずさ' },
  { fromId: 'shinjuku', toId: 'kofu', regularOneWayYen: 3890, rideMinutes: 90, routeLabel: 'JR中央線特急 かいじ・あずさ' },
  { fromId: 'nagoya', toId: 'matsumoto', regularOneWayYen: 6140, rideMinutes: 126, routeLabel: 'JR中央線特急 しなの' },
  { fromId: 'nagoya', toId: 'takayama', regularOneWayYen: 6030, rideMinutes: 145, routeLabel: 'JR高山本線特急 ひだ' },
  { fromId: 'sapporo', toId: 'asahikawa', regularOneWayYen: 5220, rideMinutes: 85, routeLabel: 'JR函館線特急 カムイ・ライラック' },
  { fromId: 'sapporo', toId: 'obihiro', regularOneWayYen: 7790, rideMinutes: 165, routeLabel: 'JR石勝・根室線特急 おおぞら・とかち' },
  { fromId: 'sapporo', toId: 'kushiro', regularOneWayYen: 9990, rideMinutes: 255, routeLabel: 'JR特急 おおぞら' },
  { fromId: 'sapporo', toId: 'hakodate', regularOneWayYen: 9440, rideMinutes: 225, routeLabel: 'JR室蘭・函館線特急 北斗' },
  { fromId: 'okayama', toId: 'yonago', regularOneWayYen: 5260, rideMinutes: 132, routeLabel: 'JR伯備線特急 やくも' },
  { fromId: 'okayama', toId: 'matsue', regularOneWayYen: 6140, rideMinutes: 155, routeLabel: 'JR伯備線特急 やくも' },
  { fromId: 'okayama', toId: 'izumoshi', regularOneWayYen: 6800, rideMinutes: 185, routeLabel: 'JR伯備線特急 やくも' },
  { fromId: 'okayama', toId: 'takamatsu', regularOneWayYen: 1660, rideMinutes: 54, routeLabel: 'JR瀬戸大橋線 快速マリンライナー' },
  { fromId: 'okayama', toId: 'matsuyama', regularOneWayYen: 6910, rideMinutes: 162, routeLabel: 'JR予讃線特急 しおかぜ' },
  { fromId: 'okayama', toId: 'kochi', regularOneWayYen: 5920, rideMinutes: 152, routeLabel: 'JR土讃線特急 南風' },

  // 四国内 JR特急・在来線（新幹線なし区間）
  { fromId: 'takamatsu', toId: 'matsuyama', regularOneWayYen: 6360, rideMinutes: 145, routeLabel: 'JR予讃線特急 いしづち' },
  { fromId: 'takamatsu', toId: 'kochi', regularOneWayYen: 5370, rideMinutes: 135, routeLabel: 'JR土讃線特急 しまんと' },
  { fromId: 'takamatsu', toId: 'tokushima', regularOneWayYen: 3170, rideMinutes: 68, routeLabel: 'JR高徳線特急 うずしお' },
  { fromId: 'matsuyama', toId: 'uwajima', regularOneWayYen: 3430, rideMinutes: 82, routeLabel: 'JR予讃線特急 宇和海' },
  { fromId: 'matsuyama', toId: 'imabari', regularOneWayYen: 2150, rideMinutes: 38, routeLabel: 'JR予讃線特急 しおかぜ・いしづち' },
  { fromId: 'tokushima', toId: 'awaikeda', regularOneWayYen: 2950, rideMinutes: 72, routeLabel: 'JR徳島線特急 剣山' },
  { fromId: 'kochi', toId: 'nakamura', regularOneWayYen: 4470, rideMinutes: 105, routeLabel: 'JR土讃線・くろしお鉄道特急 あしずり' },

  // 九州主要特急・新幹線
  { fromId: 'hakata', toId: 'kumamoto', regularOneWayYen: 5230, rideMinutes: 38, routeLabel: '九州新幹線 つばめ・みずほ' },
  { fromId: 'hakata', toId: 'kagoshimachuo', regularOneWayYen: 10640, rideMinutes: 82, routeLabel: '九州新幹線 みずほ・さくら' },
  { fromId: 'hakata', toId: 'nagasaki', regularOneWayYen: 6050, rideMinutes: 88, routeLabel: 'リレーかもめ＋西九州新幹線' },
  { fromId: 'hakata', toId: 'oita', regularOneWayYen: 6140, rideMinutes: 128, routeLabel: 'JR日豊本線特急 ソニック' },
  { fromId: 'hakata', toId: 'beppu', regularOneWayYen: 5920, rideMinutes: 118, routeLabel: 'JR日豊本線特急 ソニック' },
  { fromId: 'hakata', toId: 'yufuin', regularOneWayYen: 5190, rideMinutes: 132, routeLabel: 'JR久大本線特急 ゆふいんの森' },
  { fromId: 'oita', toId: 'miyazaki', regularOneWayYen: 6470, rideMinutes: 188, routeLabel: 'JR日豊本線特急 にちりん' },
];

const BENCHMARK_MAP = new Map<string, RailRouteBenchmark>();
for (const item of RAIL_BENCHMARKS) {
  BENCHMARK_MAP.set(`${item.fromId}::${item.toId}`, item);
  BENCHMARK_MAP.set(`${item.toId}::${item.fromId}`, {
    ...item,
    fromId: item.toId,
    toId: item.fromId,
  });
}

export function findRailRouteBenchmark(
  fromStationId: string,
  toStationId: string
): RailRouteBenchmark | null {
  return BENCHMARK_MAP.get(`${fromStationId}::${toStationId}`) || null;
}

export const RAIL_BENCHMARK_COUNT = RAIL_BENCHMARKS.length;
