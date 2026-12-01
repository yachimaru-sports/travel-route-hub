/**
 * scripts/update_sales.mjs
 * 国内航空券・新幹線早特・高速バス セール情報の定期自動収集エンジン（1日4回実行想定）
 *
 * 3層ハイブリッド収集:
 *   1. 定期ルール枠（毎月29日 ANAにキュン！ 等の自動日付生成）
 *   2. Google News RSS 一次検知枠（無料・高速・WAFブロックなし / 新幹線・高速バス含む7クエリ）
 *   3. Gemini Search Grounding 5カテゴリ分割深掘り枠
 *      - 朝5時回 / --full / 前回フル巡回から24h超経過時: 全5カテゴリを網羅検索
 *      - 昼・夕・夜回 / --smart: 直近36時間以内にRSS動きがあったカテゴリのみ検索（コスト約6割削減）
 *      - 変更なしの既存セールは出力させず、出力トークンを大幅圧縮
 */
import fs from 'node:fs';
import { fetchPage, fetchText, sleep } from './lib/http.mjs';
import {
  askGeminiSearch,
  canCallGemini,
  extractJson,
  formatUsageLog,
} from './lib/gemini.mjs';
import { appendChangelog, nowJstParts } from './lib/changelog.mjs';

const SALES_PATH = 'src/data/sales.json';
const META_PATH = 'src/data/meta.json';
const CITIES_PATH = 'src/data/cities.json';
const RSS_FRESH_WINDOW_MS = 36 * 60 * 60 * 1000;
const FULL_SYNC_INTERVAL_MS = 24 * 60 * 60 * 1000;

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

const OFFICIAL_CARRIER_HOSTS = [
  'ana.co.jp',
  'jal.co.jp',
  'flypeach.com',
  'jetstar.com',
  'ch.com',
  'skymark.co.jp',
  'airdo.jp',
  'starflyer.jp',
  'solaseedair.jp',
  'fujidream.co.jp',
  'willer.co.jp',
  'kousokubus.net',
  'smart-ex.jp',
  'eki-net.com',
  'jreast.co.jp',
  'jr-central.co.jp',
  'jr-odekake.net',
  'jrkyushu.co.jp',
  'jrhokkaido.co.jp',
  'jr-shikoku.co.jp',
  'jrbuskanto.co.jp',
  'nishinihonjrbus.co.jp',
  'travel.rakuten.co.jp',
];

const RSS_QUERIES = [
  { query: 'JAL 国内線 タイムセール', group: 'major_airlines' },
  { query: 'ANA タイムセール 国内線', group: 'major_airlines' },
  { query: 'Peach タイムセール 国内線', group: 'lcc_airlines' },
  { query: 'ジェットスター スーパースターセール 国内線', group: 'lcc_airlines' },
  { query: 'スカイマーク OR AIRDO OR ソラシドエア セール', group: 'regional_airlines' },
  { query: '新幹線 早特 OR トクだ値 OR タイムセール', group: 'shinkansen_rail' },
  { query: 'WILLER OR 高速バス セール OR 早割 OR キャンペーン', group: 'highway_bus' },
];

const SEARCH_GROUPS = [
  {
    id: 'major_airlines',
    label: '大手航空（JAL・ANA）',
    targetDesc: 'JAL（日本航空）・ANA（全日空）の国内線タイムセール・公式キャンペーン',
    allowedCarriers: ['jal', 'ana'],
    defaultCarrier: 'jal',
    exampleCarrier: 'jal|ana',
    categoryRule: 'flight',
  },
  {
    id: 'lcc_airlines',
    label: 'LCC（Peach・Jetstar・スプリング）',
    targetDesc: 'Peach Aviation・Jetstar（ジェットスター）・スプリング・ジャパンの国内線セール',
    allowedCarriers: ['peach', 'jetstar', 'spring'],
    defaultCarrier: 'peach',
    exampleCarrier: 'peach|jetstar|spring',
    categoryRule: 'flight',
  },
  {
    id: 'regional_airlines',
    label: '中堅・地域航空（スカイマーク等5社）',
    targetDesc: 'スカイマーク・AIRDO（エア・ドゥ）・ソラシドエア・スターフライヤー・FDAの国内線セール・割引キャンペーン',
    allowedCarriers: ['skymark', 'airdo', 'solaseed', 'starflyer', 'fda'],
    defaultCarrier: 'skymark',
    exampleCarrier: 'skymark|airdo|solaseed|starflyer|fda',
    categoryRule: 'flight',
  },
  {
    id: 'shinkansen_rail',
    label: 'JR新幹線・特急の早期割引',
    targetDesc: 'JR新幹線・特急の期間限定タイムセール・早特キャンペーン（スマートEX・えきねっとトクだ値・JR西日本/九州 等）',
    allowedCarriers: ['jr_shinkansen'],
    defaultCarrier: 'jr_shinkansen',
    exampleCarrier: 'jr_shinkansen',
    categoryRule: 'shinkansen',
  },
  {
    id: 'highway_bus',
    label: '高速バス（WILLER・JRバス等）',
    targetDesc: '国内高速バス（WILLER EXPRESS・JRバス各社・高速バスドットコム・楽天トラベル高速バス等）の早割・タイムセール・クーポン',
    allowedCarriers: ['bus'],
    defaultCarrier: 'bus',
    exampleCarrier: 'bus',
    categoryRule: 'bus',
  },
];

function isTrustedCarrierHost(url) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return OFFICIAL_CARRIER_HOSTS.some((d) => host === d || host.endsWith(`.${d}`));
  } catch {
    return false;
  }
}

function normalizeTitleKey(title) {
  return String(title || '')
    .toLowerCase()
    .replace(/[\s　・\-_（）()【】「」『』!！?？:：/／]+/g, '')
    .trim();
}

function resolveCategoryByCarrier(carrier) {
  if (carrier === 'jr_shinkansen') return 'shinkansen';
  if (carrier === 'bus') return 'bus';
  return 'flight';
}

function sanitizeIsoDate(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || /^null$/i.test(trimmed)) return null;
  const ms = Date.parse(trimmed);
  if (Number.isNaN(ms)) return null;
  return trimmed;
}

/** 実行モード判定（full: 全5カテゴリ / smart: RSS直近検知カテゴリのみ） */
function resolveSyncMode(now, meta) {
  if (process.argv.includes('--full') || process.env.SYNC_MODE === 'full') {
    return 'full';
  }
  if (process.argv.includes('--smart') || process.env.SYNC_MODE === 'smart') {
    return 'smart';
  }

  const jstHour = new Date(now.getTime() + 9 * 60 * 60 * 1000).getUTCHours();
  if (jstHour >= 4 && jstHour <= 6) {
    return 'full';
  }

  const lastFullRef = meta?.lastFullSyncedAt || meta?.lastSyncedAt;
  if (!lastFullRef) return 'full';
  const lastMs = Date.parse(lastFullRef);
  if (Number.isNaN(lastMs) || now.getTime() - lastMs >= FULL_SYNC_INTERVAL_MS) {
    return 'full';
  }

  return 'smart';
}

/** Google News RSSから直近7日以内の国内セール見出しを抽出 */
async function collectRssSignals(now) {
  const signals = [];
  const nowMs = now.getTime();
  for (const itemConfig of RSS_QUERIES) {
    const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(
      itemConfig.query + ' when:7d'
    )}&hl=ja&gl=JP&ceid=JP:ja`;
    const xml = await fetchText(rssUrl, 8000);
    if (!xml) continue;
    const items = xml.match(/<item>[\s\S]*?<\/item>/g) || [];
    for (const item of items.slice(0, 4)) {
      const titleMatch = item.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/);
      const pubMatch = item.match(/<pubDate>([\s\S]*?)<\/pubDate>/);
      if (titleMatch) {
        const pubDate = pubMatch ? pubMatch[1].trim() : '';
        const pubMs = pubDate ? Date.parse(pubDate) : NaN;
        const isFresh = Number.isNaN(pubMs) || nowMs - pubMs <= RSS_FRESH_WINDOW_MS;
        signals.push({
          group: itemConfig.group,
          title: titleMatch[1].replace(/&amp;/g, '&').trim(),
          pubDate,
          isFresh,
        });
      }
    }
    await sleep(250);
  }
  return signals;
}

/** 毎月29日の「ANAにキュン！」定期ルールを現在日付基準で維持・次回分生成 */
function ensureRegularRules(sales, now) {
  const jst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  const y = jst.getUTCFullYear();
  const m = jst.getUTCMonth() + 1;
  const d = jst.getUTCDate();

  let targetY = y;
  let targetM = m;
  if (d > 29) {
    targetM += 1;
    if (targetM > 12) {
      targetM = 1;
      targetY += 1;
    }
  }
  const lastDay = new Date(Date.UTC(targetY, targetM, 0)).getUTCDate();
  if (lastDay < 29) {
    targetM += 1;
  }

  const ym = `${targetY}-${String(targetM).padStart(2, '0')}`;
  const id = `ana-kyun-${ym}`;
  const exists = sales.some((s) => s.id === id);
  if (exists) return { sales, added: [] };

  const nextEntry = {
    id,
    carrier: 'ana',
    carrierName: 'ANA（全日空）',
    category: 'flight',
    title: `ANAにキュン！（${targetM}月29日 感謝デー）国内線セール`,
    summary:
      '毎月29日0:00〜23:59限定の1日タイムセール。ANA SUPER VALUEセール運賃に加え、宿泊セット（ANAトラベラーズ）クーポンも同時配布。',
    saleStart: `${ym}-29T00:00:00+09:00`,
    saleEnd: `${ym}-29T23:59:59+09:00`,
    travelPeriod: '翌々月以降の搭乗分（対象便限定）',
    minPriceYen: 7000,
    departureHubs: ['全国', '東京', '大阪', '札幌', '福岡', '那覇', '広島'],
    featuredRoutes: [
      { from: '東京', to: '札幌', priceYen: 7700 },
      { from: '東京', to: '福岡', priceYen: 8500 },
      { from: '東京', to: '那覇', priceYen: 9500 },
    ],
    officialUrl: 'https://www.ana.co.jp/ja/jp/mycampaign/',
    sourceType: 'regular_rule',
    verifiedAt: nowJstParts(now).isoJst,
    notes: '毎月29日開催の定期キャンペーン（0時スタート）',
  };

  return { sales: [nextEntry, ...sales], added: [nextEntry] };
}

/** Gemini Search Grounding でカテゴリごとに新規・更新のみをコンパクトJSONで取得 */
async function discoverGroupSalesWithGemini(group, groupRssSignals, existingGroupSales, now) {
  if (!canCallGemini()) return [];
  const { date } = nowJstParts(now);

  const headlines = groupRssSignals
    .slice(0, 6)
    .map((s) => `- ${s.title}`)
    .join('\n');

  const existingSummary = existingGroupSales
    .slice(0, 8)
    .map(
      (s) =>
        `- ${s.id} | ${s.title} | 終了:${s.saleEnd || '未定'} | 最安:${s.minPriceYen ?? '不明'}`
    )
    .join('\n');

  const prompt = [
    `今日:${date}(JST)。対象:【${group.label}】${group.targetDesc}`,
    '日本の国内旅行向け公式セール・割引キャンペーンのうち「新規開催・近日開始」または「既存と比べ期間延長/最安値/対象期間が変更」のみ最大4件、最小限のコンパクトJSON配列1行（改行や説明文不要）で返してください。',
    '重要: 既存一覧と同じ内容で変更がないセールは絶対に出力しないでください。新規も変更もなければ [] のみを返してください。国際線のみ・終了済みは除外。officialUrlは実在https公式URLのみ。',
    headlines ? `参考RSS:\n${headlines}` : '',
    existingSummary ? `既存掲載中（変更なしは出力不要）:\n${existingSummary}` : '',
    `形式:[{"id":"carrier-yyyy-mm-slug","carrier":"${group.exampleCarrier}","carrierName":"事業者名","category":"${group.categoryRule}","title":"セール名","summary":"概要60字以内","saleStart":null,"saleEnd":null,"travelPeriod":"対象期間","minPriceYen":3990,"departureHubs":["全国"],"featuredRoutes":[{"from":"東京","to":"札幌","priceYen":4990}],"officialUrl":"https://..."}]`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const raw = await askGeminiSearch(prompt, {
    timeoutMs: 30000,
    thinkingBudget: 0,
    maxOutputTokens: 1600,
    purpose: `sales_${group.id}`,
  });
  const parsed = extractJson(raw);
  if (raw && !Array.isArray(parsed)) {
    console.warn(`⚠️ [${group.label}] JSON解析失敗のため今回分はスキップします`);
    return [];
  }
  return Array.isArray(parsed) ? parsed.map((cand) => ({ cand, group })) : [];
}

async function verifyUrl(url) {
  if (!url || !/^https:\/\//.test(url)) return false;
  const res = await fetchPage(url, { tries: 1, timeoutMs: 8000 });
  if (res.kind === 'ok') return true;
  if (res.kind === 'blocked' && isTrustedCarrierHost(url)) return true;
  return false;
}

function normalizeCandidate(cand, group, isoJst) {
  if (!cand || typeof cand !== 'object' || !cand.title || !cand.officialUrl) return null;

  let carrier = String(cand.carrier || '').trim();
  if (!ALLOWED_CARRIERS.has(carrier)) {
    carrier = group.defaultCarrier;
  }
  const category = resolveCategoryByCarrier(carrier);

  const saleStart = sanitizeIsoDate(cand.saleStart);
  const saleEnd = sanitizeIsoDate(cand.saleEnd);
  if (saleStart && saleEnd && new Date(saleStart).getTime() > new Date(saleEnd).getTime()) {
    return null;
  }

  const rawId = String(cand.id || `${carrier}-${Date.now()}`)
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);
  if (!rawId) return null;

  const minPriceYen =
    typeof cand.minPriceYen === 'number' && Number.isFinite(cand.minPriceYen) && cand.minPriceYen > 0
      ? Math.round(cand.minPriceYen)
      : null;

  const featuredRoutes = Array.isArray(cand.featuredRoutes)
    ? cand.featuredRoutes
        .filter((r) => r && r.from && r.to)
        .slice(0, 4)
        .map((r) => ({
          from: String(r.from).slice(0, 30),
          to: String(r.to).slice(0, 30),
          ...(typeof r.priceYen === 'number' && r.priceYen > 0
            ? { priceYen: Math.round(r.priceYen) }
            : {}),
        }))
    : [];

  const departureHubs =
    Array.isArray(cand.departureHubs) && cand.departureHubs.length > 0
      ? cand.departureHubs.map((h) => String(h).slice(0, 30)).slice(0, 10)
      : ['全国'];

  return {
    id: rawId,
    carrier,
    carrierName: String(cand.carrierName || '航空・交通事業者').slice(0, 60),
    category,
    title: String(cand.title).slice(0, 120),
    summary: String(cand.summary || cand.title).slice(0, 200),
    saleStart,
    saleEnd,
    travelPeriod: String(cand.travelPeriod || '公式サイトをご確認ください').slice(0, 120),
    minPriceYen,
    departureHubs,
    featuredRoutes,
    officialUrl: String(cand.officialUrl).trim(),
    sourceType: 'gemini',
    verifiedAt: isoJst,
    ...(cand.notes ? { notes: String(cand.notes).slice(0, 160) } : {}),
  };
}

/** 既存セールとの差分マージ判定（意味のある更新時のみ上書き） */
function mergeExistingSale(existing, incoming, isoJst) {
  if (!existing || existing.sourceType === 'regular_rule') {
    return { updated: false, changes: [] };
  }

  const changes = [];
  if (incoming.saleEnd && incoming.saleEnd !== existing.saleEnd) {
    existing.saleEnd = incoming.saleEnd;
    changes.push('終了日時更新');
  }
  if (incoming.saleStart && !existing.saleStart) {
    existing.saleStart = incoming.saleStart;
    changes.push('開始日時補完');
  }
  if (
    typeof incoming.minPriceYen === 'number' &&
    incoming.minPriceYen !== existing.minPriceYen
  ) {
    existing.minPriceYen = incoming.minPriceYen;
    changes.push(`最安¥${incoming.minPriceYen.toLocaleString()}`);
  }
  if (
    incoming.travelPeriod &&
    incoming.travelPeriod !== '公式サイトをご確認ください' &&
    incoming.travelPeriod !== existing.travelPeriod
  ) {
    existing.travelPeriod = incoming.travelPeriod;
    changes.push('対象期間更新');
  }
  if (incoming.featuredRoutes.length > (existing.featuredRoutes?.length || 0)) {
    existing.featuredRoutes = incoming.featuredRoutes;
    changes.push('注目路線補完');
  }

  if (changes.length > 0) {
    existing.verifiedAt = isoJst;
    return { updated: true, changes };
  }
  return { updated: false, changes: [] };
}

async function main() {
  const now = new Date();
  const { date, timeJst, isoJst, displayJst } = nowJstParts(now);

  let currentSales = JSON.parse(fs.readFileSync(SALES_PATH, 'utf-8'));
  const cities = JSON.parse(fs.readFileSync(CITIES_PATH, 'utf-8'));
  let prevMeta = {};
  try {
    prevMeta = JSON.parse(fs.readFileSync(META_PATH, 'utf-8'));
  } catch {
    prevMeta = {};
  }

  const syncMode = resolveSyncMode(now, prevMeta);
  const changelogEntries = [];

  // 1. 終了済みセールを除外（全滅防止のため最低4件は最新を残す安全弁）
  const activeOnly = currentSales.filter((s) => {
    if (!s.saleEnd) return true;
    const endMs = new Date(s.saleEnd).getTime();
    return Number.isNaN(endMs) || endMs >= now.getTime();
  });
  if (activeOnly.length >= 4) {
    currentSales = activeOnly;
  }

  // 2. 定期ルール枠（ANAにキュン等）
  const regResult = ensureRegularRules(currentSales, now);
  currentSales = regResult.sales;
  for (const added of regResult.added) {
    changelogEntries.push({
      date,
      timeJst,
      type: 'sale_added',
      title: `定期セール自動登録: ${added.title}`,
      detail: `${added.carrierName} / 最安¥${added.minPriceYen ?? '—'}〜`,
      saleId: added.id,
    });
  }

  // 3. Google News RSS 一次検知（7クエリ）
  const rssSignals = await collectRssSignals(now);
  const freshSignals = rssSignals.filter((s) => s.isFresh);
  const freshGroupIds = new Set(freshSignals.map((s) => s.group));
  console.log(
    `📡 RSSシグナル検知数: 計${rssSignals.length}件（直近36h以内: ${freshSignals.length}件）`
  );

  // 4. Gemini Search Grounding 巡回対象の決定
  const targetGroups =
    syncMode === 'full'
      ? SEARCH_GROUPS
      : SEARCH_GROUPS.filter((g) => freshGroupIds.has(g.id));

  console.log(
    `🧭 巡回モード: ${syncMode === 'full' ? 'フル巡回（全5カテゴリ）' : 'RSS連動スマート巡回'} → 対象 ${
      targetGroups.length
    }カテゴリ（${targetGroups.map((g) => g.label).join(' / ') || '該当なし'}）`
  );

  const allCandidates = [];
  if (targetGroups.length === 0) {
    console.log('ℹ️ 直近のRSS新着動きがないため、Gemini API呼び出しをスキップしました（コスト ¥0）');
  } else if (canCallGemini()) {
    for (const group of targetGroups) {
      if (!canCallGemini()) break;
      const groupRss = rssSignals.filter((s) => s.group === group.id);
      const groupExisting = currentSales.filter((s) =>
        group.allowedCarriers.includes(s.carrier)
      );
      const found = await discoverGroupSalesWithGemini(group, groupRss, groupExisting, now);
      console.log(`🔎 [${group.label}] Gemini候補取得: ${found.length}件`);
      allCandidates.push(...found);
      await sleep(350);
    }
  } else {
    console.log('ℹ️ Gemini API未使用（キー未設定または予算・上限保護中）のためRSS・定期ルールのみで継続します');
  }

  let addedCount = 0;
  let updatedCount = 0;
  let skippedUrlCount = 0;

  for (const { cand, group } of allCandidates) {
    const normalized = normalizeCandidate(cand, group, isoJst);
    if (!normalized) continue;
    if (normalized.saleEnd && new Date(normalized.saleEnd).getTime() < now.getTime()) continue;

    const titleKey = normalizeTitleKey(normalized.title);
    const existing = currentSales.find(
      (s) =>
        s.id === normalized.id ||
        (s.carrier === normalized.carrier && normalizeTitleKey(s.title) === titleKey)
    );

    if (existing) {
      const ok = await verifyUrl(normalized.officialUrl);
      if (!ok) {
        skippedUrlCount += 1;
        continue;
      }
      const merged = mergeExistingSale(existing, normalized, isoJst);
      if (merged.updated) {
        updatedCount += 1;
        changelogEntries.push({
          date,
          timeJst,
          type: 'sale_updated',
          title: `セール情報更新: ${existing.title}`,
          detail: `${existing.carrierName} / ${merged.changes.join('・')}`,
          saleId: existing.id,
        });
      }
      continue;
    }

    const ok = await verifyUrl(normalized.officialUrl);
    if (!ok) {
      skippedUrlCount += 1;
      console.warn(`⚠️ URL検証NGのためスキップ: ${normalized.officialUrl}`);
      continue;
    }

    currentSales.unshift(normalized);
    addedCount += 1;
    changelogEntries.push({
      date,
      timeJst,
      type: 'sale_added',
      title: `新着セール検知: ${normalized.title}`,
      detail: `${normalized.carrierName} / 最安¥${normalized.minPriceYen ?? '—'}〜`,
      saleId: normalized.id,
    });
  }

  let liveCount = 0;
  let upcomingCount = 0;
  for (const s of currentSales) {
    const startMs = s.saleStart ? new Date(s.saleStart).getTime() : null;
    const endMs = s.saleEnd ? new Date(s.saleEnd).getTime() : null;
    if (startMs && startMs > now.getTime()) upcomingCount += 1;
    else if (!endMs || endMs >= now.getTime()) liveCount += 1;
  }

  fs.writeFileSync(SALES_PATH, JSON.stringify(currentSales, null, 2) + '\n', 'utf-8');

  const meta = {
    lastSyncedAt: isoJst,
    lastSyncedJst: displayJst,
    lastFullSyncedAt: syncMode === 'full' ? isoJst : prevMeta.lastFullSyncedAt || isoJst,
    salesCount: currentSales.length,
    liveSalesCount: liveCount,
    upcomingSalesCount: upcomingCount,
    citiesCount: cities.length,
    version: '1.0.0',
  };
  fs.writeFileSync(META_PATH, JSON.stringify(meta, null, 2) + '\n', 'utf-8');

  if (changelogEntries.length > 0) {
    appendChangelog(changelogEntries);
  }

  console.log(
    `✅ 同期完了 (${displayJst}): セール計${currentSales.length}件（開催中${liveCount} / 予定${upcomingCount} / 新規${addedCount} / 更新${updatedCount} / URL除外${skippedUrlCount}）`
  );
  console.log(formatUsageLog());
}

main().catch((err) => {
  console.error('❌ update_sales.mjs 失敗:', err);
  process.exit(1);
});
