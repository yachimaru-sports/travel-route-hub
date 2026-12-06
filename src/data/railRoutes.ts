/**
 * 主要新幹線・JR特急ルートの基準片道運賃（円）＆標準所要時間（分）マスタ
 * - 発着駅IDの双方向で一致し、距離概算より実態に近い基準値を提供する
 * - ※通常指定席・特急利用時の目安（早特・季節変動は transportCalculator.ts 側で反映）
 */
export interface RailRouteBenchmark {
  fromId: string;
  toId: string;
  /** 通常期 片道基準運賃＋特急料金（指定席目安・円） */
  regularOneWayYen: number;
  /** 自由席利用時の片道基準運賃＋特急料金（円・任意） */
  freeSeatOneWayYen?: number;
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
  { fromId: 'matsuyama', toId: 'kochi', regularOneWayYen: 10950, freeSeatOneWayYen: 9890, rideMinutes: 264, routeLabel: 'JR特急しおかぜ＋南風（多度津乗換）' },
  { fromId: 'matsuyama', toId: 'tokushima', regularOneWayYen: 9200, freeSeatOneWayYen: 7700, rideMinutes: 225, routeLabel: 'JR特急いしづち＋うずしお（高松乗換）' },
  { fromId: 'kochi', toId: 'tokushima', regularOneWayYen: 6360, freeSeatOneWayYen: 5830, rideMinutes: 205, routeLabel: 'JR特急南風＋剣山（阿波池田乗換）' },
  { fromId: 'takamatsu', toId: 'matsuyama', regularOneWayYen: 6360, freeSeatOneWayYen: 5830, rideMinutes: 145, routeLabel: 'JR予讃線特急 いしづち' },
  { fromId: 'takamatsu', toId: 'kochi', regularOneWayYen: 5370, freeSeatOneWayYen: 4840, rideMinutes: 135, routeLabel: 'JR土讃線特急 しまんと' },
  { fromId: 'takamatsu', toId: 'tokushima', regularOneWayYen: 3170, freeSeatOneWayYen: 2640, rideMinutes: 68, routeLabel: 'JR高徳線特急 うずしお' },
  { fromId: 'takamatsu', toId: 'uwajima', regularOneWayYen: 9690, freeSeatOneWayYen: 8630, rideMinutes: 235, routeLabel: 'JR特急いしづち＋宇和海（松山乗換）' },
  { fromId: 'takamatsu', toId: 'nakamura', regularOneWayYen: 8740, freeSeatOneWayYen: 7680, rideMinutes: 245, routeLabel: 'JR特急しまんと＋あしずり' },
  { fromId: 'matsuyama', toId: 'uwajima', regularOneWayYen: 3430, freeSeatOneWayYen: 2900, rideMinutes: 82, routeLabel: 'JR予讃線特急 宇和海' },
  { fromId: 'matsuyama', toId: 'imabari', regularOneWayYen: 2150, freeSeatOneWayYen: 1620, rideMinutes: 38, routeLabel: 'JR予讃線特急 しおかぜ・いしづち' },
  { fromId: 'matsuyama', toId: 'niihama', regularOneWayYen: 3830, freeSeatOneWayYen: 3300, rideMinutes: 70, routeLabel: 'JR予讃線特急 しおかぜ・いしづち' },
  { fromId: 'tokushima', toId: 'awaikeda', regularOneWayYen: 2950, freeSeatOneWayYen: 2420, rideMinutes: 72, routeLabel: 'JR徳島線特急 剣山' },
  { fromId: 'kochi', toId: 'nakamura', regularOneWayYen: 4470, freeSeatOneWayYen: 3940, rideMinutes: 105, routeLabel: 'JR土讃線・くろしお鉄道特急 あしずり' },

  // 九州主要特急・新幹線
  { fromId: 'hakata', toId: 'kumamoto', regularOneWayYen: 5230, freeSeatOneWayYen: 4700, rideMinutes: 38, routeLabel: '九州新幹線 つばめ・みずほ' },
  { fromId: 'hakata', toId: 'kagoshimachuo', regularOneWayYen: 10640, freeSeatOneWayYen: 10110, rideMinutes: 82, routeLabel: '九州新幹線 みずほ・さくら' },
  { fromId: 'hakata', toId: 'nagasaki', regularOneWayYen: 6050, freeSeatOneWayYen: 5520, rideMinutes: 88, routeLabel: 'リレーかもめ＋西九州新幹線' },
  { fromId: 'hakata', toId: 'sasebo', regularOneWayYen: 4410, freeSeatOneWayYen: 3880, rideMinutes: 112, routeLabel: 'JR佐世保線特急 みどり' },
  { fromId: 'hakata', toId: 'saga', regularOneWayYen: 2630, freeSeatOneWayYen: 2100, rideMinutes: 39, routeLabel: 'JR長崎本線特急 リレーかもめ・みどり' },
  { fromId: 'hakata', toId: 'oita', regularOneWayYen: 6140, freeSeatOneWayYen: 5610, rideMinutes: 128, routeLabel: 'JR日豊本線特急 ソニック' },
  { fromId: 'hakata', toId: 'beppu', regularOneWayYen: 5920, freeSeatOneWayYen: 5390, rideMinutes: 118, routeLabel: 'JR日豊本線特急 ソニック' },
  { fromId: 'hakata', toId: 'yufuin', regularOneWayYen: 5190, freeSeatOneWayYen: 4660, rideMinutes: 132, routeLabel: 'JR久大本線特急 ゆふいんの森' },
  { fromId: 'hakata', toId: 'miyazaki', regularOneWayYen: 11160, freeSeatOneWayYen: 10630, rideMinutes: 330, routeLabel: 'JR日豊本線特急 にちりんシーガイア' },
  { fromId: 'oita', toId: 'miyazaki', regularOneWayYen: 6470, freeSeatOneWayYen: 5940, rideMinutes: 188, routeLabel: 'JR日豊本線特急 にちりん' },
  { fromId: 'kumamoto', toId: 'kagoshimachuo', regularOneWayYen: 7240, freeSeatOneWayYen: 6710, rideMinutes: 50, routeLabel: '九州新幹線 さくら・つばめ' },
  { fromId: 'kagoshimachuo', toId: 'miyazaki', regularOneWayYen: 4510, freeSeatOneWayYen: 3980, rideMinutes: 130, routeLabel: 'JR日豊本線特急 きりしま' },

  // 中国・関西・中部・東北の追加主要特急・新幹線連絡ルート
  { fromId: 'hiroshima', toId: 'matsuyama', regularOneWayYen: 11260, freeSeatOneWayYen: 10200, rideMinutes: 205, routeLabel: '山陽新幹線＋JR特急しおかぜ（岡山乗換）' },
  { fromId: 'hiroshima', toId: 'kochi', regularOneWayYen: 11100, freeSeatOneWayYen: 9980, rideMinutes: 195, routeLabel: '山陽新幹線＋JR特急南風（岡山乗換）' },
  { fromId: 'hiroshima', toId: 'takamatsu', regularOneWayYen: 7370, freeSeatOneWayYen: 6500, rideMinutes: 110, routeLabel: '山陽新幹線＋快速マリンライナー（岡山乗換）' },
  { fromId: 'hiroshima', toId: 'matsue', regularOneWayYen: 10980, freeSeatOneWayYen: 9920, rideMinutes: 205, routeLabel: '山陽新幹線＋JR特急やくも（岡山乗換）' },
  { fromId: 'hiroshima', toId: 'izumoshi', regularOneWayYen: 11840, freeSeatOneWayYen: 10780, rideMinutes: 235, routeLabel: '山陽新幹線＋JR特急やくも（岡山乗換）' },
  { fromId: 'hiroshima', toId: 'yonago', regularOneWayYen: 10340, freeSeatOneWayYen: 9280, rideMinutes: 185, routeLabel: '山陽新幹線＋JR特急やくも（岡山乗換）' },
  { fromId: 'higashihiroshima', toId: 'kochi', regularOneWayYen: 10890, freeSeatOneWayYen: 9240, rideMinutes: 243, routeLabel: '山陽新幹線＋JR特急南風（岡山乗換）' },
  { fromId: 'higashihiroshima', toId: 'matsuyama', regularOneWayYen: 11050, freeSeatOneWayYen: 9400, rideMinutes: 250, routeLabel: '山陽新幹線＋JR特急しおかぜ（岡山乗換）' },
  { fromId: 'shinosaka', toId: 'matsuyama', regularOneWayYen: 11860, freeSeatOneWayYen: 10800, rideMinutes: 225, routeLabel: '山陽新幹線＋JR特急しおかぜ（岡山乗換）' },
  { fromId: 'shinosaka', toId: 'kochi', regularOneWayYen: 11470, freeSeatOneWayYen: 10410, rideMinutes: 215, routeLabel: '山陽新幹線＋JR特急南風（岡山乗換）' },
  { fromId: 'shinosaka', toId: 'takamatsu', regularOneWayYen: 7620, freeSeatOneWayYen: 6760, rideMinutes: 112, routeLabel: '山陽新幹線＋快速マリンライナー（岡山乗換）' },
  { fromId: 'shinosaka', toId: 'matsue', regularOneWayYen: 11520, freeSeatOneWayYen: 10460, rideMinutes: 215, routeLabel: '山陽新幹線＋JR特急やくも（岡山乗換）' },
  { fromId: 'shinosaka', toId: 'izumoshi', regularOneWayYen: 12180, freeSeatOneWayYen: 11120, rideMinutes: 245, routeLabel: '山陽新幹線＋JR特急やくも（岡山乗換）' },
  { fromId: 'osaka', toId: 'tottori', regularOneWayYen: 7370, freeSeatOneWayYen: 6840, rideMinutes: 155, routeLabel: 'JR特急 スーパーはくと' },
  { fromId: 'osaka', toId: 'kinosakionsen', regularOneWayYen: 5720, freeSeatOneWayYen: 5190, rideMinutes: 165, routeLabel: 'JR福知山線特急 こうのとり' },
  { fromId: 'osaka', toId: 'shirahama', regularOneWayYen: 5830, freeSeatOneWayYen: 5300, rideMinutes: 145, routeLabel: 'JRきのくに線特急 くろしお' },
  { fromId: 'osaka', toId: 'shingu', regularOneWayYen: 7810, freeSeatOneWayYen: 7280, rideMinutes: 255, routeLabel: 'JRきのくに線特急 くろしお' },
  { fromId: 'kyoto', toId: 'amanohashidate', regularOneWayYen: 4910, freeSeatOneWayYen: 4380, rideMinutes: 125, routeLabel: 'JR・京都丹後鉄道特急 はしだて' },
  { fromId: 'sendai', toId: 'akita', regularOneWayYen: 8370, freeSeatOneWayYen: 7840, rideMinutes: 135, routeLabel: '東北・秋田新幹線 こまち' },
  { fromId: 'sendai', toId: 'morioka', regularOneWayYen: 6690, freeSeatOneWayYen: 6160, rideMinutes: 40, routeLabel: '東北新幹線 はやぶさ・やまびこ' },
  { fromId: 'sendai', toId: 'shinaomori', regularOneWayYen: 11520, freeSeatOneWayYen: 10990, rideMinutes: 100, routeLabel: '東北新幹線 はやぶさ' },
  { fromId: 'kanazawa', toId: 'nagano', regularOneWayYen: 9410, freeSeatOneWayYen: 8880, rideMinutes: 66, routeLabel: '北陸新幹線 かがやき・はくたか' },
  { fromId: 'kanazawa', toId: 'toyama', regularOneWayYen: 2860, freeSeatOneWayYen: 2330, rideMinutes: 23, routeLabel: '北陸新幹線 つるぎ・はくたか' },
  { fromId: 'nagoya', toId: 'kanazawa', regularOneWayYen: 8050, freeSeatOneWayYen: 7520, rideMinutes: 145, routeLabel: 'JR特急しらさぎ＋北陸新幹線（敦賀乗換）' },
  { fromId: 'nagoya', toId: 'fukui', regularOneWayYen: 6500, freeSeatOneWayYen: 5970, rideMinutes: 115, routeLabel: 'JR特急しらさぎ＋北陸新幹線（敦賀乗換）' },
  { fromId: 'nagoya', toId: 'iseshi', regularOneWayYen: 2840, freeSeatOneWayYen: 2310, rideMinutes: 90, routeLabel: 'JR快速みえ・特急南紀' },
  { fromId: 'nagoya', toId: 'shingu', regularOneWayYen: 7480, freeSeatOneWayYen: 6950, rideMinutes: 215, routeLabel: 'JR紀勢線特急 南紀' },
  { fromId: 'nagano', toId: 'matsumoto', regularOneWayYen: 2370, freeSeatOneWayYen: 1840, rideMinutes: 52, routeLabel: 'JR篠ノ井線特急 しなの' },
  { fromId: 'shinjuku', toId: 'kofu', regularOneWayYen: 3890, freeSeatOneWayYen: 3360, rideMinutes: 90, routeLabel: 'JR中央線特急 あずさ・かいじ' },
  { fromId: 'shinjuku', toId: 'matsumoto', regularOneWayYen: 6620, freeSeatOneWayYen: 6090, rideMinutes: 160, routeLabel: 'JR中央線特急 あずさ' },
  { fromId: 'tokyo', toId: 'mito', regularOneWayYen: 3890, freeSeatOneWayYen: 3360, rideMinutes: 75, routeLabel: 'JR常磐線特急 ひたち・ときわ' },
  { fromId: 'tokyo', toId: 'iwaki', regularOneWayYen: 6290, freeSeatOneWayYen: 5760, rideMinutes: 135, routeLabel: 'JR常磐線特急 ひたち' },
  { fromId: 'tokyo', toId: 'shimoda', regularOneWayYen: 6500, freeSeatOneWayYen: 5970, rideMinutes: 160, routeLabel: 'JR特急 踊り子' },
  { fromId: 'sapporo', toId: 'asahikawa', regularOneWayYen: 5220, freeSeatOneWayYen: 4690, rideMinutes: 85, routeLabel: 'JR函館線特急 カムイ・ライラック' },
  { fromId: 'sapporo', toId: 'wakkanai', regularOneWayYen: 11420, freeSeatOneWayYen: 10890, rideMinutes: 310, routeLabel: 'JR宗谷線特急 宗谷・サロベツ' },
  { fromId: 'sapporo', toId: 'abashiri', regularOneWayYen: 10650, freeSeatOneWayYen: 10120, rideMinutes: 325, routeLabel: 'JR石北線特急 オホーツク' },
  { fromId: 'sapporo', toId: 'obihiro', regularOneWayYen: 7790, freeSeatOneWayYen: 7260, rideMinutes: 165, routeLabel: 'JR石勝線特急 おおぞら・とかち' },
  { fromId: 'sapporo', toId: 'kushiro', regularOneWayYen: 9990, freeSeatOneWayYen: 9460, rideMinutes: 250, routeLabel: 'JR石勝線特急 おおぞら' },
  { fromId: 'sapporo', toId: 'hakodate', regularOneWayYen: 9440, freeSeatOneWayYen: 8910, rideMinutes: 230, routeLabel: 'JR函館・室蘭線特急 北斗' },
  { fromId: 'takamatsu', toId: 'uwajima', regularOneWayYen: 8420, freeSeatOneWayYen: 7890, rideMinutes: 245, routeLabel: 'JR予讃線特急 いしづち＋宇和海' },
  { fromId: 'kochi', toId: 'nakamura', regularOneWayYen: 4630, freeSeatOneWayYen: 4100, rideMinutes: 105, routeLabel: 'JR・土佐くろしお鉄道特急 あしずり' },
  { fromId: 'hakata', toId: 'kumamoto', regularOneWayYen: 5230, freeSeatOneWayYen: 4700, rideMinutes: 38, routeLabel: '九州新幹線 つばめ・さくら' },
  { fromId: 'hakata', toId: 'kagoshimachuo', regularOneWayYen: 10650, freeSeatOneWayYen: 10120, rideMinutes: 85, routeLabel: '九州新幹線 みずほ・さくら' },
  { fromId: 'hakata', toId: 'nagasaki', regularOneWayYen: 6050, freeSeatOneWayYen: 5520, rideMinutes: 88, routeLabel: 'リレーかもめ＋西九州新幹線' },
  { fromId: 'kumamoto', toId: 'oita', regularOneWayYen: 5380, freeSeatOneWayYen: 4850, rideMinutes: 185, routeLabel: 'JR豊肥本線特急 九州横断特急' },
  { fromId: 'kokura', toId: 'oita', regularOneWayYen: 4820, freeSeatOneWayYen: 4290, rideMinutes: 85, routeLabel: 'JR日豊本線特急 ソニック' },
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
