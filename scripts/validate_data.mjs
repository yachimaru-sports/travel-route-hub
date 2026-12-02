/**
 * scripts/validate_data.mjs
 * 公開前データ整合性・重複・URL形式・日付妥当性バリデーションゲート
 */
import fs from 'node:fs';

const SALES_PATH = 'src/data/sales.json';
const CITIES_PATH = 'src/data/cities.json';
const STATIONS_PATH = 'src/data/stations.json';
const AIRPORTS_PATH = 'src/data/airports.json';
const BUS_HUBS_PATH = 'src/data/busHubs.json';
const SPOTS_PATH = 'src/data/popularSpots.json';
const AFFILIATES_PATH = 'src/data/affiliates.json';
const META_PATH = 'src/data/meta.json';
const SEO_GUIDE_PATH = 'src/data/seo_guide.json';
const GEMINI_USAGE_PATH = 'src/data/gemini_usage.json';

const ALLOWED_CARRIERS = new Set([
  'jal',
  'ana',
  'peach',
  'jetstar',
  'spring',
  'skymark',
  'airdo',
  'starflyer',
  'solaseed',
  'fda',
  'jr_shinkansen',
  'bus',
]);

function fail(msg) {
  console.error(`❌ バリデーションエラー: ${msg}`);
  process.exitCode = 1;
}

function main() {
  const sales = JSON.parse(fs.readFileSync(SALES_PATH, 'utf-8'));
  const cities = JSON.parse(fs.readFileSync(CITIES_PATH, 'utf-8'));
  const stations = JSON.parse(fs.readFileSync(STATIONS_PATH, 'utf-8'));
  const airports = JSON.parse(fs.readFileSync(AIRPORTS_PATH, 'utf-8'));
  const busHubs = JSON.parse(fs.readFileSync(BUS_HUBS_PATH, 'utf-8'));
  const spots = JSON.parse(fs.readFileSync(SPOTS_PATH, 'utf-8'));
  const affiliates = JSON.parse(fs.readFileSync(AFFILIATES_PATH, 'utf-8'));
  const meta = JSON.parse(fs.readFileSync(META_PATH, 'utf-8'));

  if (!Array.isArray(sales) || sales.length === 0) {
    fail('sales.json が空または配列ではありません');
  } else {
    const ids = new Set();
    for (const s of sales) {
      if (!s.id || typeof s.id !== 'string') fail(`sales に不正な id: ${JSON.stringify(s)}`);
      if (ids.has(s.id)) fail(`sales の重複 id を検出: ${s.id}`);
      ids.add(s.id);

      if (!ALLOWED_CARRIERS.has(s.carrier)) {
        fail(`sales[${s.id}] に未定義の carrier: ${s.carrier}`);
      }
      if (!s.title || !s.carrierName) {
        fail(`sales[${s.id}] に必須タイトル・会社名がありません`);
      }
      if (!s.officialUrl || !/^https:\/\//.test(s.officialUrl)) {
        fail(`sales[${s.id}] の officialUrl が https:// ではありません: ${s.officialUrl}`);
      }
      if (s.saleStart && Number.isNaN(new Date(s.saleStart).getTime())) {
        fail(`sales[${s.id}] の saleStart が不正な日時です: ${s.saleStart}`);
      }
      if (s.saleEnd && Number.isNaN(new Date(s.saleEnd).getTime())) {
        fail(`sales[${s.id}] の saleEnd が不正な日時です: ${s.saleEnd}`);
      }
      if (s.saleStart && s.saleEnd && new Date(s.saleStart) > new Date(s.saleEnd)) {
        fail(`sales[${s.id}] の saleStart が saleEnd より後になっています`);
      }
    }
  }

  if (!Array.isArray(cities) || cities.length < 47) {
    fail(`cities.json は47都道府県以上が必要です（現在 ${cities?.length} 件）`);
  } else {
    const cityIds = new Set();
    const prefs = new Set();
    for (const c of cities) {
      if (!c.id || cityIds.has(c.id)) fail(`cities の重複/不正 id: ${c.id}`);
      cityIds.add(c.id);
      prefs.add(c.prefecture);
      if (typeof c.lat !== 'number' || typeof c.lng !== 'number') {
        fail(`cities[${c.id}] の緯度経度が数値ではありません`);
      }
    }
    if (prefs.size < 47) {
      fail(`47都道府県を網羅していません（現在 ${prefs.size} 都道府県）`);
    }
  }

  if (!Array.isArray(affiliates) || affiliates.length === 0) {
    fail('affiliates.json が空です');
  } else {
    for (const a of affiliates) {
      if (a.enabled && (!a.affiliateUrlTemplate || !/^https:\/\//.test(a.affiliateUrlTemplate))) {
        fail(`affiliates[${a.id}] が有効ですが URL テンプレートが不正です`);
      }
    }
  }

  const validateGeoList = (list, label, idKey = 'id', minCount = 10) => {
    if (!Array.isArray(list) || list.length < minCount) {
      fail(`${label} は ${minCount}件以上必要です（現在 ${list?.length}件）`);
      return;
    }
    const seen = new Set();
    for (const item of list) {
      const k = item[idKey];
      if (!k || seen.has(k)) fail(`${label} の重複/不正 ${idKey}: ${k}`);
      seen.add(k);
      if (!item.name || !item.prefecture || !item.islandGroup) {
        fail(`${label}[${k}] に必須属性が不足しています`);
      }
      if (typeof item.lat !== 'number' || typeof item.lng !== 'number') {
        fail(`${label}[${k}] の緯度経度が数値ではありません`);
      }
    }
  };

  validateGeoList(stations, 'stations.json', 'id', 200);
  validateGeoList(airports, 'airports.json', 'code', 45);
  validateGeoList(busHubs, 'busHubs.json', 'id', 45);
  validateGeoList(spots, 'popularSpots.json', 'id', 20);

  if (!meta || !meta.lastSyncedJst) {
    fail('meta.json に lastSyncedJst がありません');
  }

  if (fs.existsSync(SEO_GUIDE_PATH)) {
    try {
      const guide = JSON.parse(fs.readFileSync(SEO_GUIDE_PATH, 'utf-8'));
      if (!guide.generatedAt || !guide.weeklyHeadline || !guide.hubTips) {
        fail('seo_guide.json に必須項目（generatedAt / weeklyHeadline / hubTips）がありません');
      }
    } catch (err) {
      fail(`seo_guide.json のJSON解析に失敗しました: ${err.message}`);
    }
  }

  if (fs.existsSync(GEMINI_USAGE_PATH)) {
    try {
      const usage = JSON.parse(fs.readFileSync(GEMINI_USAGE_PATH, 'utf-8'));
      if (typeof usage.estimatedCostYen !== 'number' || typeof usage.hardMaxYen !== 'number') {
        fail('gemini_usage.json のコスト項目が不正です');
      } else if (usage.estimatedCostYen > usage.hardMaxYen) {
        console.warn(
          `⚠️ Gemini API 月間累計が絶対上限に到達しています: ¥${usage.estimatedCostYen} / ¥${usage.hardMaxYen}`
        );
      }
    } catch (err) {
      fail(`gemini_usage.json のJSON解析に失敗しました: ${err.message}`);
    }
  }

  if (process.exitCode === 1) {
    process.exit(1);
  }
  console.log(
    `✅ データ検証合格: セール ${sales.length}件 / 主要駅 ${stations.length}駅 / 空港 ${airports.length}港 / バス拠点 ${busHubs.length}件 / 都市 ${cities.length}件`
  );
}

main();
