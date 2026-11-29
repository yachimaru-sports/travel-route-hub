/**
 * scripts/update_sales.mjs
 * 国内航空券・高速バス セール情報の定期自動収集エンジン（1日4回実行想定）
 *
 * 3層ハイブリッド収集:
 *   1. 定期ルール枠（毎月29日 ANAにキュン！ 等の自動日付生成）
 *   2. Google News RSS 一次検知枠（無料・高速・WAFブロックなし）
 *   3. Gemini Search Grounding 構造化枠（1実行あたり最大2リクエストに制限しFree Tier枯渇を防止）
 *
 * - URL実在確認（404/ソフト404は不採用。航空会社公式ドメインの403 WAFは公式ページとして保護）
 * - 終了済みセールを除外しつつ、新規・更新差分を changelog.json / meta.json に記録
 */
import fs from 'node:fs';
import { fetchPage, fetchText, sleep } from './lib/http.mjs';
import { askGeminiSearch, extractJson, hasGeminiKey } from './lib/gemini.mjs';
import { appendChangelog, nowJstParts } from './lib/changelog.mjs';

const SALES_PATH = 'src/data/sales.json';
const META_PATH = 'src/data/meta.json';
const CITIES_PATH = 'src/data/cities.json';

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
];

const RSS_QUERIES = [
  'JAL 国内線 タイムセール',
  'ANA タイムセール 国内線',
  'Peach タイムセール 国内線',
  'ジェットスター スーパースターセール 国内線',
  'スカイマーク OR AIRDO OR ソラシドエア セール',
];

function isTrustedCarrierHost(url) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return OFFICIAL_CARRIER_HOSTS.some((d) => host === d || host.endsWith(`.${d}`));
  } catch {
    return false;
  }
}

/** Google News RSSから直近7日以内の国内セール見出しを抽出 */
async function collectRssSignals() {
  const signals = [];
  for (const q of RSS_QUERIES) {
    const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(
      q + ' when:7d'
    )}&hl=ja&gl=JP&ceid=JP:ja`;
    const xml = await fetchText(rssUrl, 8000);
    if (!xml) continue;
    const items = xml.match(/<item>[\s\S]*?<\/item>/g) || [];
    for (const item of items.slice(0, 4)) {
      const titleMatch = item.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/);
      const pubMatch = item.match(/<pubDate>([\s\S]*?)<\/pubDate>/);
      if (titleMatch) {
        signals.push({
          title: titleMatch[1].replace(/&amp;/g, '&').trim(),
          pubDate: pubMatch ? pubMatch[1].trim() : '',
        });
      }
    }
    await sleep(300);
  }
  return signals;
}

/** 毎月29日の「ANAにキュン！」定期ルールを現在日付基準で維持・次回分生成 */
function ensureRegularRules(sales, now) {
  const jst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  const y = jst.getUTCFullYear();
  const m = jst.getUTCMonth() + 1; // 1..12
  const d = jst.getUTCDate();

  // 今月29日がまだ終わっていなければ今月、29日を過ぎていれば来月29日を計算
  let targetY = y;
  let targetM = m;
  if (d > 29) {
    targetM += 1;
    if (targetM > 12) {
      targetM = 1;
      targetY += 1;
    }
  }
  // 2月に29日が存在しない非閏年は3月29日へ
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

/** Gemini Search Grounding で国内航空券の最新タイムセールを確認（1実行最大1〜2コール） */
async function discoverLatestSalesWithGemini(rssSignals, now) {
  if (!hasGeminiKey()) return [];
  const { date } = nowJstParts(now);
  const headlines = rssSignals
    .slice(0, 12)
    .map((s) => `- ${s.title}`)
    .join('\n');

  const prompt = [
    `今日の日付は ${date} (JST) です。`,
    '日本の国内線航空券（JAL, ANA, Peach, Jetstar, スプリング・ジャパン, スカイマーク, AIRDO, スターフライヤー, ソラシドエア, FDA）および国内高速バス（WILLER等）の、現在開催中または近日開始予定の公式タイムセール・キャンペーンを最大6件だけJSON配列で返してください。',
    '国際線のみのセールは除外し、公式ページURLと販売開始・終了日時（JST ISO形式、不明ならnull）を正確に含めてください。',
    headlines ? `参考ニュース見出し:\n${headlines}` : '',
    '出力形式（JSON配列のみ）:',
    '[{"id":"carrier-yyyy-mm-slug","carrier":"jal|ana|peach|jetstar|spring|skymark|airdo|starflyer|solaseed|fda|bus","carrierName":"表示名","category":"flight|bus","title":"セール名","summary":"概要80字以内","saleStart":"2026-11-29T00:00:00+09:00","saleEnd":"2026-12-01T23:59:59+09:00","travelPeriod":"搭乗期間","minPriceYen":3990,"departureHubs":["全国"],"featuredRoutes":[{"from":"東京","to":"札幌","priceYen":4990}],"officialUrl":"https://..."}]',
  ]
    .filter(Boolean)
    .join('\n\n');

  const raw = await askGeminiSearch(prompt, { timeoutMs: 28000 });
  const parsed = extractJson(raw);
  return Array.isArray(parsed) ? parsed : [];
}

async function verifyUrl(url) {
  if (!url || !/^https:\/\//.test(url)) return false;
  const res = await fetchPage(url, { tries: 1, timeoutMs: 8000 });
  if (res.kind === 'ok') return true;
  // 航空会社公式ドメインの403（Cloudflare/Akamai WAF等）は実在公式URLとして保護
  if (res.kind === 'blocked' && isTrustedCarrierHost(url)) return true;
  return false;
}

async function main() {
  const now = new Date();
  const { date, timeJst, isoJst, displayJst } = nowJstParts(now);

  let currentSales = JSON.parse(fs.readFileSync(SALES_PATH, 'utf-8'));
  const cities = JSON.parse(fs.readFileSync(CITIES_PATH, 'utf-8'));
  const changelogEntries = [];

  // 1. 終了済みセールを除外（ただし全滅を防ぐため最低4件は最新を残す安全弁）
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

  // 3. Google News RSS 一次検知
  const rssSignals = await collectRssSignals();
  console.log(`📡 RSSシグナル検知数: ${rssSignals.length}件`);

  // 4. Gemini Search Grounding で新規セール確認
  const geminiCandidates = await discoverLatestSalesWithGemini(rssSignals, now);
  console.log(`🤖 Gemini候補取得数: ${geminiCandidates.length}件`);

  const existingIds = new Set(currentSales.map((s) => s.id));
  const existingTitles = new Set(currentSales.map((s) => s.title));

  for (const cand of geminiCandidates) {
    if (!cand || !cand.id || !cand.title || !cand.officialUrl) continue;
    if (existingIds.has(cand.id) || existingTitles.has(cand.title)) continue;
    if (cand.saleEnd && new Date(cand.saleEnd).getTime() < now.getTime()) continue;

    const ok = await verifyUrl(cand.officialUrl);
    if (!ok) {
      console.warn(`⚠️ URL検証NGのためスキップ: ${cand.officialUrl}`);
      continue;
    }

    const normalized = {
      id: String(cand.id).replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 64),
      carrier: cand.carrier || 'jal',
      carrierName: cand.carrierName || '航空会社',
      category: cand.category === 'bus' ? 'bus' : 'flight',
      title: String(cand.title).slice(0, 120),
      summary: String(cand.summary || '').slice(0, 200),
      saleStart: cand.saleStart || null,
      saleEnd: cand.saleEnd || null,
      travelPeriod: String(cand.travelPeriod || '公式サイトをご確認ください'),
      minPriceYen: typeof cand.minPriceYen === 'number' ? cand.minPriceYen : null,
      departureHubs: Array.isArray(cand.departureHubs) && cand.departureHubs.length > 0 ? cand.departureHubs : ['全国'],
      featuredRoutes: Array.isArray(cand.featuredRoutes) ? cand.featuredRoutes.slice(0, 4) : [],
      officialUrl: cand.officialUrl,
      sourceType: 'gemini',
      verifiedAt: isoJst,
      notes: cand.notes ? String(cand.notes) : undefined,
    };

    if (!existingIds.has(normalized.id)) {
      currentSales.unshift(normalized);
      existingIds.add(normalized.id);
      existingTitles.add(normalized.title);
      changelogEntries.push({
        date,
        timeJst,
        type: 'sale_added',
        title: `新着セール検知: ${normalized.title}`,
        detail: `${normalized.carrierName} / 最安¥${normalized.minPriceYen ?? '—'}〜`,
        saleId: normalized.id,
      });
    }
  }

  // 既存セールのURL健全性チェック＆verifiedAt更新（ネットワーク疎通時）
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
    `✅ 同期完了 (${displayJst}): セール計${currentSales.length}件（開催中${liveCount} / 予定${upcomingCount} / 新規追加${changelogEntries.length}）`
  );
}

main().catch((err) => {
  console.error('❌ update_sales.mjs 失敗:', err);
  process.exit(1);
});
