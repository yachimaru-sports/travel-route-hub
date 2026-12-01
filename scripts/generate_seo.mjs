/**
 * scripts/generate_seo.mjs
 * vite build 後に dist/ へ SEO用静的HTML・RSS 2.0 (rss.xml)・sitemap.xml・robots.txt を生成
 */
import fs from 'node:fs';
import path from 'node:path';
import { buildSalesCalendarIcs } from './lib/ics.mjs';

const SITE_URL = (process.env.SITE_URL || 'https://yachimaru-sports.github.io/travel-route-hub').replace(/\/$/, '');
const DIST_DIR = 'dist';
const PUBLIC_DIR = 'public';
const SALES_PATH = 'src/data/sales.json';
const CITIES_PATH = 'src/data/cities.json';
const META_PATH = 'src/data/meta.json';
const SEO_GUIDE_PATH = 'src/data/seo_guide.json';

const HUB_PAGES = [
  { slug: 'tokyo', cityId: 'tokyo', label: '東京発' },
  { slug: 'osaka', cityId: 'osaka', label: '大阪発' },
  { slug: 'hiroshima', cityId: 'hiroshima', label: '広島発' },
  { slug: 'fukuoka', cityId: 'fukuoka', label: '福岡発' },
  { slug: 'nagoya', cityId: 'nagoya', label: '名古屋発' },
  { slug: 'sapporo', cityId: 'sapporo', label: '札幌発' },
  { slug: 'sendai', cityId: 'sendai', label: '仙台発' },
  { slug: 'naha', cityId: 'naha', label: '沖縄・那覇発' },
];

const AIRLINE_PAGES = [
  { id: 'jal', name: 'JAL（日本航空）' },
  { id: 'ana', name: 'ANA（全日空）' },
  { id: 'peach', name: 'Peach Aviation' },
  { id: 'jetstar', name: 'Jetstar（ジェットスター）' },
  { id: 'skymark', name: 'スカイマーク' },
  { id: 'airdo', name: 'AIRDO（エア・ドゥ）' },
  { id: 'solaseed', name: 'ソラシドエア' },
  { id: 'starflyer', name: 'スターフライヤー' },
  { id: 'spring', name: 'スプリング・ジャパン' },
  { id: 'fda', name: 'フジドリームエアラインズ (FDA)' },
  { id: 'jr_shinkansen', name: 'JR新幹線（スマートEX・えきねっと早特）' },
  { id: 'bus', name: '高速バス（WILLER / JRバス）' },
];

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function layoutHtml({ title, description, canonical, body }) {
  return `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1.0">
<meta name="theme-color" content="#FAFAF9">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(canonical)}">
<style>
  body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans JP",sans-serif;margin:0;background:#FAFAF9;color:#0F172A;line-height:1.7}
  header{background:#FFFFFF;border-bottom:1px solid #E7E5E4;padding:14px 20px}
  header .inner{max-width:860px;margin:0 auto;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
  header a{color:#0284C7;text-decoration:none;font-weight:800;font-size:16px}
  header nav a{color:#475569;font-size:13px;font-weight:600;margin-left:14px}
  .wrap{max-width:860px;margin:0 auto;padding:28px 20px 60px}
  .card{background:#FFFFFF;border:1px solid #E7E5E4;border-radius:16px;padding:22px;margin-bottom:16px}
  h1{font-size:22px;margin:0 0 10px;line-height:1.4}
  h2{font-size:16px;margin:20px 0 8px}
  .btn{display:inline-block;background:#0F172A;color:#FFFFFF;text-decoration:none;padding:10px 18px;border-radius:12px;font-size:13px;font-weight:700;margin-top:10px}
  .tag{display:inline-block;background:#F5F5F4;border:1px solid #E7E5E4;border-radius:999px;padding:2px 10px;font-size:12px;margin:2px 4px 2px 0}
  footer{border-top:1px solid #E7E5E4;background:#FFFFFF;padding:20px;font-size:12px;color:#64748B;text-align:center}
</style>
</head>
<body>
<header>
  <div class="inner">
    <a href="${SITE_URL}/">TRAVEL ROUTE HUB</a>
    <nav>
      <a href="${SITE_URL}/">移動比較ツール</a>
      <a href="${SITE_URL}/?tab=sales">早期割引セール・自動通知</a>
      <a href="${SITE_URL}/sales-calendar.ics">自動同期カレンダー(.ics)</a>
      <a href="${SITE_URL}/about/">免責・運営者情報</a>
    </nav>
  </div>
</header>
<main class="wrap">${body}</main>
<footer>TRAVEL ROUTE HUB | 国内の移動比較と予約開始カレンダー</footer>
</body>
</html>`;
}

function writeStaticPage(relDir, html) {
  const dir = path.join(DIST_DIR, relDir);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), html, 'utf-8');
}

function buildRssXml(sales, meta) {
  const pubDate = new Date(meta.lastSyncedAt || Date.now()).toUTCString();
  const items = sales
    .slice(0, 30)
    .map((s) => {
      const link = `${SITE_URL}/?tab=sales`;
      const desc = `${s.carrierName} / 最安目安: ${s.minPriceYen ? `¥${s.minPriceYen.toLocaleString('ja-JP')}〜` : '公式サイト確認'} / 搭乗期間: ${s.travelPeriod} / ${s.summary}`;
      return `  <item>
    <title>${esc(`[${s.carrierName}] ${s.title}`)}</title>
    <link>${esc(s.officialUrl || link)}</link>
    <guid isPermaLink="false">${esc(s.id)}</guid>
    <pubDate>${esc(new Date(s.verifiedAt || Date.now()).toUTCString())}</pubDate>
    <description>${esc(desc)}</description>
  </item>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
<channel>
  <title>TRAVEL ROUTE HUB 早期割引セール情報</title>
  <link>${esc(SITE_URL + '/')}</link>
  <description>国内航空券10社・新幹線早特・高速バスの早期割引セール自動監視フィード</description>
  <language>ja</language>
  <lastBuildDate>${esc(pubDate)}</lastBuildDate>
${items}
</channel>
</rss>
`;
}

function main() {
  if (!fs.existsSync(DIST_DIR)) {
    throw new Error('dist ディレクトリが存在しません。vite build 後に実行してください。');
  }

  const sales = JSON.parse(fs.readFileSync(SALES_PATH, 'utf-8'));
  const cities = JSON.parse(fs.readFileSync(CITIES_PATH, 'utf-8'));
  const meta = JSON.parse(fs.readFileSync(META_PATH, 'utf-8'));
  let seoGuide = null;
  try {
    if (fs.existsSync(SEO_GUIDE_PATH)) {
      seoGuide = JSON.parse(fs.readFileSync(SEO_GUIDE_PATH, 'utf-8'));
    }
  } catch {
    seoGuide = null;
  }

  const urls = [`${SITE_URL}/`];

  // 1. index.html に WebApplication JSON-LD を挿入
  const indexPath = path.join(DIST_DIR, 'index.html');
  if (fs.existsSync(indexPath)) {
    let html = fs.readFileSync(indexPath, 'utf-8');
    const jsonLd = {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: 'TRAVEL ROUTE HUB',
      url: `${SITE_URL}/`,
      applicationCategory: 'TravelApplication',
      operatingSystem: 'All',
      inLanguage: 'ja',
      description:
        '飛行機・新幹線・高速バス・自家用車（高速代＋ガソリン代）の一括比較、早期割引セール情報、予約開始日（1ヶ月前10時）カレンダー通知ツール。',
    };
    const tag = `<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>`;
    if (!html.includes('application/ld+json')) {
      html = html.replace('</head>', `  ${tag}\n  </head>`);
      fs.writeFileSync(indexPath, html, 'utf-8');
    }
  }

  // 2. 出発地別静的ランディングページ
  for (const hub of HUB_PAGES) {
    const city = cities.find((c) => c.id === hub.cityId);
    const matchingSales = sales.filter(
      (s) =>
        s.departureHubs.includes('全国') ||
        s.departureHubs.some((h) => h.includes(hub.label.replace('発', '')))
    );
    const canonical = `${SITE_URL}/from/${hub.slug}/`;
    urls.push(canonical);

    const hubTip = seoGuide?.hubTips?.[hub.slug];
    const hubGuideHtml = hubTip
      ? `<div class="card">
  <h2>今週の${esc(hub.label)} 狙い目アドバイス（${esc(seoGuide?.weekLabel || '週次')}更新）</h2>
  <p><strong>${esc(seoGuide?.weeklyHeadline || '')}</strong></p>
  <p>${esc(hubTip)}</p>
</div>`
      : '';

    const body = `<div class="card">
  <h1>${esc(hub.label)}の早期割引セール＆移動比較（新幹線・高速バス・車）</h1>
  <p>${esc(city?.prefecture || hub.label)}を出発地として、飛行機・新幹線・高速バス・自家用車（高速代＋ガソリン代）の料金目安と、乗車日の1ヶ月前10時などの予約開始日を10秒で算出できます。</p>
  <p><span class="tag">最寄空港: ${esc(city?.airportName || '主要駅利用')}</span><span class="tag">新幹線: ${esc(city?.shinkansenStation || '乗継')}</span><span class="tag">高速バス: ${esc(city?.busHubName || '')}</span></p>
  <a class="btn" href="${SITE_URL}/?from=${esc(hub.cityId)}">${esc(hub.label)}で比較ツールを開く</a>
</div>
${hubGuideHtml}
<div class="card">
  <h2>${esc(hub.label)}で狙える早期割引・セール（${matchingSales.length}件）</h2>
  <ul>${matchingSales
    .slice(0, 8)
    .map(
      (s) =>
        `<li><strong>${esc(s.carrierName)}</strong>: ${esc(s.title)}（${s.minPriceYen ? `¥${s.minPriceYen.toLocaleString()}〜` : '公式確認'}）</li>`
    )
    .join('')}</ul>
</div>`;

    writeStaticPage(
      `from/${hub.slug}`,
      layoutHtml({
        title: `${hub.label} 早期割引セール・新幹線・高速バス・車比較 | TRAVEL ROUTE HUB`,
        description: `${hub.label}の早期割引セール情報、新幹線1ヶ月前10時予約開始日、自家用車の高速代＋ガソリン代比較ツール。`,
        canonical,
        body,
      })
    );
  }

  // 3. 航空会社・交通別ページ
  for (const airline of AIRLINE_PAGES) {
    const list = sales.filter((s) => s.carrier === airline.id);
    const canonical = `${SITE_URL}/airlines/${airline.id}/`;
    urls.push(canonical);

    const trendCardHtml =
      seoGuide?.topPicks?.length > 0
        ? `<div class="card">
  <h2>今週の注目セールの動き（${esc(seoGuide.weekLabel || '週次')}更新）</h2>
  <p>${esc(seoGuide.weeklyHeadline || '')}</p>
  <ul>${seoGuide.topPicks
    .map((p) => `<li><strong>${esc(p.label)}</strong>: ${esc(p.title)}（${esc(p.tip)}）</li>`)
    .join('')}</ul>
</div>`
        : '';

    const body = `<div class="card">
  <h1>${esc(airline.name)} 早期割引・セール・予約開始情報</h1>
  <p>${esc(airline.name)}の最新セール・キャンペーン動向と、他交通機関（新幹線・高速バス・車）との料金比較を行えます。</p>
  <a class="btn" href="${SITE_URL}/?tab=sales">早期割引セール情報ボードを開く</a>
</div>
<div class="card">
  <h2>掲載中のキャンペーン（${list.length}件）</h2>
  ${
    list.length > 0
      ? `<ul>${list
          .map(
            (s) =>
              `<li><strong>${esc(s.title)}</strong> - ${esc(s.travelPeriod)}（<a href="${esc(s.officialUrl)}" target="_blank" rel="noopener">公式ページ</a>）</li>`
          )
          .join('')}</ul>`
      : '<p>現在掲載中のセールはありません。次回の発表を毎日4回自動巡回しています。</p>'
  }
</div>
${trendCardHtml}`;

    writeStaticPage(
      `airlines/${airline.id}`,
      layoutHtml({
        title: `${airline.name} 早期割引セール速報・予約情報 | TRAVEL ROUTE HUB`,
        description: `${airline.name}のセール開催予定・最安運賃情報と予約開始リマインダー。`,
        canonical,
        body,
      })
    );
  }

  // 4. 連休ガイドページ（旧URL互換のため維持し、移動比較ツールへ案内）
  const holidaysCanonical = `${SITE_URL}/holidays/`;
  urls.push(holidaysCanonical);
  const holidayGuideHtml = seoGuide?.nextHolidayGuide
    ? `<div class="card">
  <h2>直近の注目シーズン：${esc(seoGuide.nextHolidayGuide.holidayName)}（${esc(seoGuide.weekLabel || '週次')}更新）</h2>
  <p>${esc(seoGuide.nextHolidayGuide.bookingAdvice)}</p>
  ${
    Array.isArray(seoGuide.nextHolidayGuide.checklist) &&
    seoGuide.nextHolidayGuide.checklist.length > 0
      ? `<ul>${seoGuide.nextHolidayGuide.checklist.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>`
      : ''
  }
  ${seoGuide.weeklySummary ? `<p>${esc(seoGuide.weeklySummary)}</p>` : ''}
</div>`
    : '';
  writeStaticPage(
    'holidays',
    layoutHtml({
      title: 'GW・お盆・年末年始 新幹線・高速バス予約開始日ガイド | TRAVEL ROUTE HUB',
      description:
        '新幹線（1ヶ月前10:00）・JR高速バス（1ヶ月と1日前10:00）・WILLER（2ヶ月前）の予約開始日を一括計算できるツール。',
      canonical: holidaysCanonical,
      body: `<div class="card">
  <h1>GW・お盆・年末年始の予約開始日（1ヶ月前10時）逆算ガイド</h1>
  <p>帰省や大会遠征のピーク日は発売直後に早割席・指定席が埋まります。移動比較ツールの連休クイック選択から、各社予約開始日時とGoogleカレンダー用リマインダーを作成できます。</p>
  <a class="btn" href="${SITE_URL}/">移動比較ツールで連休の予約開始日を逆算する</a>
</div>
${holidayGuideHtml}`,
    })
  );

  // 5. 運営者情報・免責事項ページ（ASP審査対策）
  const aboutCanonical = `${SITE_URL}/about/`;
  urls.push(aboutCanonical);
  writeStaticPage(
    'about',
    layoutHtml({
      title: '運営者情報・免責事項・プライバシーポリシー | TRAVEL ROUTE HUB',
      description: 'TRAVEL ROUTE HUBの運営方針、概算コスト計算の免責事項、アフィリエイト広告表記について。',
      canonical: aboutCanonical,
      body: `<div class="card">
  <h1>運営者情報・免責事項・プライバシーポリシー</h1>
  <p>TRAVEL ROUTE HUB（トラベルルートハブ）は、国内旅行・帰省・スポーツ大会遠征における移動手段の比較と予約開始日の買い逃し防止を目的とした個人開発の情報ツールです。</p>
  <h2>免責事項</h2>
  <p>掲載している早期割引セール情報、新幹線・高速バス運賃、自動車の高速料金・ガソリン代・所要時間は概算目安であり、正確性・最新性を保証するものではありません。ご予約・ご購入の際は必ず各社公式サイトにて確定条件をご確認ください。</p>
  <h2>広告表記（PR）</h2>
  <p>当サイトでは楽天トラベル等のアフィリエイトプログラムを通じて宿泊・交通予約サイトをご紹介しています。</p>
</div>`,
    })
  );

  // 6. rss.xml / sales-calendar.ics / sitemap.xml / robots.txt
  fs.writeFileSync(path.join(DIST_DIR, 'rss.xml'), buildRssXml(sales, meta), 'utf-8');

  const icsContent = buildSalesCalendarIcs(sales, SITE_URL);
  fs.writeFileSync(path.join(DIST_DIR, 'sales-calendar.ics'), icsContent, 'utf-8');
  if (fs.existsSync(PUBLIC_DIR)) {
    fs.writeFileSync(path.join(PUBLIC_DIR, 'sales-calendar.ics'), icsContent, 'utf-8');
  }

  const lastmod = (meta.lastSyncedAt || new Date().toISOString()).slice(0, 10);
  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) => `  <url>
    <loc>${esc(u)}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>daily</changefreq>
  </url>`
  )
  .join('\n')}
</urlset>
`;
  fs.writeFileSync(path.join(DIST_DIR, 'sitemap.xml'), sitemapXml, 'utf-8');

  const robotsTxt = `User-agent: *\nAllow: /\nSitemap: ${SITE_URL}/sitemap.xml\n`;
  fs.writeFileSync(path.join(DIST_DIR, 'robots.txt'), robotsTxt, 'utf-8');

  console.log(
    `✅ SEO・RSS・ICS生成完了: 静的ページ ${urls.length}件 / rss.xml / sales-calendar.ics / sitemap.xml / robots.txt`
  );
}

main();
