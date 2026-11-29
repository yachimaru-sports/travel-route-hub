/**
 * 楽天トラベル（宿・楽パック・高速バス・レンタカー）の
 * 検索フォーム仕様に合わせた都道府県コード・空港コード・駅ID変換マスタ。
 */

/** 全47都道府県名 → 楽天トラベル固有都道府県コード */
export const PREFECTURE_TO_RAKUTEN_CODE: Record<string, string> = {
  北海道: 'hokkaido',
  青森県: 'aomori',
  岩手県: 'iwate',
  宮城県: 'miyagi',
  秋田県: 'akita',
  山形県: 'yamagata',
  福島県: 'hukushima',
  茨城県: 'ibaragi',
  栃木県: 'tochigi',
  群馬県: 'gunma',
  埼玉県: 'saitama',
  千葉県: 'tiba',
  東京都: 'tokyo',
  神奈川県: 'kanagawa',
  新潟県: 'niigata',
  富山県: 'toyama',
  石川県: 'ishikawa',
  福井県: 'hukui',
  山梨県: 'yamanasi',
  長野県: 'nagano',
  岐阜県: 'gihu',
  静岡県: 'shizuoka',
  愛知県: 'aichi',
  三重県: 'mie',
  滋賀県: 'shiga',
  京都府: 'kyoto',
  大阪府: 'osaka',
  兵庫県: 'hyogo',
  奈良県: 'nara',
  和歌山県: 'wakayama',
  鳥取県: 'tottori',
  島根県: 'simane',
  岡山県: 'okayama',
  広島県: 'hiroshima',
  山口県: 'yamaguchi',
  徳島県: 'tokushima',
  香川県: 'kagawa',
  愛媛県: 'ehime',
  高知県: 'kouchi',
  福岡県: 'hukuoka',
  佐賀県: 'saga',
  長崎県: 'nagasaki',
  熊本県: 'kumamoto',
  大分県: 'ooita',
  宮崎県: 'miyazaki',
  鹿児島県: 'kagoshima',
  沖縄県: 'okinawa',
};

/** よく使われる都市・エリアキーワード → 楽天都道府県コード */
const CITY_KEYWORD_TO_RAKUTEN_CODE: Array<[string, string]> = [
  ['札幌', 'hokkaido'],
  ['新千歳', 'hokkaido'],
  ['函館', 'hokkaido'],
  ['旭川', 'hokkaido'],
  ['ニセコ', 'hokkaido'],
  ['富良野', 'hokkaido'],
  ['仙台', 'miyagi'],
  ['横浜', 'kanagawa'],
  ['箱根', 'kanagawa'],
  ['鎌倉', 'kanagawa'],
  ['成田', 'tiba'],
  ['舞浜', 'tiba'],
  ['軽井沢', 'nagano'],
  ['白馬', 'nagano'],
  ['金沢', 'ishikawa'],
  ['熱海', 'shizuoka'],
  ['名古屋', 'aichi'],
  ['伊勢', 'mie'],
  ['京都', 'kyoto'],
  ['大阪', 'osaka'],
  ['新大阪', 'osaka'],
  ['梅田', 'osaka'],
  ['難波', 'osaka'],
  ['神戸', 'hyogo'],
  ['姫路', 'hyogo'],
  ['博多', 'hukuoka'],
  ['福岡', 'hukuoka'],
  ['小倉', 'hukuoka'],
  ['別府', 'ooita'],
  ['湯布院', 'ooita'],
  ['由布院', 'ooita'],
  ['那覇', 'okinawa'],
  ['石垣', 'okinawa'],
  ['宮古', 'okinawa'],
];

/**
 * 都道府県名または地名文字列から楽天トラベルの都道府県コード（例: osaka / hukuoka）を返す。
 */
export function toRakutenPrefCode(prefectureOrText: string): string | null {
  const raw = prefectureOrText.trim();
  if (!raw || raw === '日本') return null;

  if (PREFECTURE_TO_RAKUTEN_CODE[raw]) {
    return PREFECTURE_TO_RAKUTEN_CODE[raw];
  }

  for (const [prefName, code] of Object.entries(PREFECTURE_TO_RAKUTEN_CODE)) {
    const shortPref = prefName.replace(/[都府県]$/, '');
    if (raw === shortPref || raw.startsWith(prefName) || raw.includes(prefName)) {
      return code;
    }
  }

  for (const [keyword, code] of CITY_KEYWORD_TO_RAKUTEN_CODE) {
    if (raw.includes(keyword)) {
      return code;
    }
  }

  return null;
}

/**
 * IATA空港コードを楽天トラベル（楽パック・レンタカー）用の空港コードへ変換する。
 * 楽天側の検索フォームは新千歳空港のみ「CTS」ではなく「SPK」を使用する。
 */
export function toRakutenAirportCode(iataCode: string): string {
  const upper = iataCode.trim().toUpperCase();
  if (upper === 'CTS') return 'SPK';
  return upper;
}

/**
 * 楽天ANA楽パック（direction2）で非対応・サーバーエラーになる空港コード群（実測確認済み）
 * （例：FDA/JAL系専用空港など、ANA路線網に直結しない空港）
 */
export const RAKUTEN_ANA_PACK_UNSUPPORTED_AIRPORTS = new Set([
  'IBR', // 茨城
  'NKM', // 県営名古屋（小牧）
  'MMJ', // 信州まつもと
  'HNA', // いわて花巻
  'MSJ', // 三沢
  'GAJ', // 山形
  'SHM', // 南紀白浜
  'IZO', // 出雲
  'AOJ', // 青森
]);

/** 指定空港コードがANA楽パック（direction2）で条件引き継ぎに対応しているか */
export function isRakutenAnaPackSupportedAirport(iataCode: string): boolean {
  return !RAKUTEN_ANA_PACK_UNSUPPORTED_AIRPORTS.has(iataCode.trim().toUpperCase());
}

/** 楽天トラベル レンタカー「新幹線・主要駅受取（subtype=2）」の駅コード（bcid） */
export const STATION_NAME_TO_RAKUTEN_CAR_BCID: Record<string, string> = {
  // 東北・北海道・山形・秋田新幹線
  東京駅: '5026',
  品川駅: '5032',
  上野駅: '5029',
  大宮駅: '2339',
  小山駅: '5065',
  宇都宮駅: '5124',
  那須塩原駅: '5089',
  新白河駅: '5553',
  郡山駅: '6541',
  福島駅: '5603',
  白石蔵王駅: '6402',
  仙台駅: '1685',
  古川駅: '1632',
  くりこま高原駅: '6422',
  一ノ関駅: '1359',
  水沢江刺駅: '6401',
  北上駅: '1349',
  新花巻駅: '1383',
  盛岡駅: '1441',
  二戸駅: '1373',
  八戸駅: '3370',
  七戸十和田駅: '6361',
  新青森駅: '3307',
  奥津軽いまべつ駅: '7341',
  木古内駅: '7342',
  新函館北斗駅: '7321',
  田沢湖駅: '2868',
  角館駅: '2836',
  大曲駅: '6882',
  秋田駅: '2918',
  米沢駅: '2499',
  赤湯駅: '2506',
  かみのやま温泉駅: '2493',
  山形駅: '2546',
  天童駅: '2492',
  さくらんぼ東根駅: '2532',
  新庄駅: '2545',

  // 上越・北陸新幹線
  熊谷駅: '2209',
  本庄早稲田駅: '6863',
  高崎駅: '1954',
  上毛高原駅: '6881',
  越後湯沢駅: '2921',
  長岡駅: '3031',
  燕三条駅: '3032',
  新潟駅: '3033',
  軽井沢駅: '4287',
  佐久平駅: '4325',
  上田駅: '4297',
  長野駅: '4402',
  飯山駅: '4374',
  上越妙高駅: '3013',
  糸魚川駅: '7241',
  黒部宇奈月温泉駅: '7343',
  富山駅: '5255',
  新高岡駅: '7344',
  金沢駅: '3547',
  小松駅: '3516',
  加賀温泉駅: '3515',
  芦原温泉駅: '5269',
  福井駅: '5316',
  越前たけふ駅: '7681',
  敦賀駅: '5275',

  // 東海道・山陽新幹線
  新横浜駅: '3109',
  小田原駅: '3154',
  熱海駅: '3373',
  三島駅: '6761',
  新富士駅: '6341',
  静岡駅: '3502',
  掛川駅: '3409',
  浜松駅: '3501',
  豊橋駅: '1112',
  三河安城駅: '916',
  名古屋駅: '1113',
  岐阜羽島駅: '6801',
  米原駅: '2740',
  京都駅: '1819',
  新大阪駅: '4133',
  新神戸駅: '6821',
  西明石駅: '5658',
  姫路駅: '5636',
  相生駅: '6841',
  岡山駅: '1330',
  新倉敷駅: '1310',
  福山駅: '2071',
  新尾道駅: '6861',
  三原駅: '1994',
  広島駅: '2072',
  新岩国駅: '6862',
  徳山駅: '2564',
  新山口駅: '2645',
  新下関駅: '2609',
  小倉駅: '1781',

  // 九州・西九州新幹線
  博多駅: '5521',
  新鳥栖駅: '7361',
  久留米駅: '5363',
  筑後船小屋駅: '5495',
  新大牟田駅: '7362',
  新玉名駅: '7363',
  熊本駅: '1862',
  新八代駅: '6901',
  新水俣駅: '7364',
  出水駅: '2771',
  川内駅: '6381',
  鹿児島中央駅: '2801',
  武雄温泉駅: '2151',
  嬉野温泉駅: '7601',
  新大村駅: '7602',
  諫早駅: '4208',
  長崎駅: '4270',
};

/**
 * 駅名から楽天トラベル レンタカーの駅受取ID（bcid）を検索する。
 */
export function findRakutenCarStationBcid(stationName: string): string | null {
  const clean = stationName.trim();
  if (!clean) return null;

  const withSuffix = clean.endsWith('駅') ? clean : `${clean}駅`;
  if (STATION_NAME_TO_RAKUTEN_CAR_BCID[withSuffix]) {
    return STATION_NAME_TO_RAKUTEN_CAR_BCID[withSuffix];
  }

  // 大阪駅などが選ばれた場合は新幹線接続の新大阪駅に自然対応する
  if (withSuffix === '大阪駅') return STATION_NAME_TO_RAKUTEN_CAR_BCID['新大阪駅'];
  if (withSuffix === '神戸駅') return STATION_NAME_TO_RAKUTEN_CAR_BCID['新神戸駅'];
  if (withSuffix === '福岡駅') return STATION_NAME_TO_RAKUTEN_CAR_BCID['博多駅'];

  return null;
}
