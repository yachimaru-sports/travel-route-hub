/**
 * scripts/post_to_x.mjs
 * 最新セール更新から X 投稿用テキスト・ワンタップ投稿URL・Gmail通知本文を生成
 *
 * オプション:
 *   --dry-run            : コンソールにプレビュー表示
 *   --draft-file=<path>  : 指定パスへメール本文ファイルを出力
 *   --only-on-new        : 本日（直近）の新着セール検知時のみ出力ファイルを作成
 */
import fs from 'node:fs';
import { nowJstParts } from './lib/changelog.mjs';

const SITE_URL = (process.env.SITE_URL || 'https://yachimaru-sports.github.io/travel-route-hub/').replace(/\/?$/, '/');
const SALES_PATH = 'src/data/sales.json';
const CHANGELOG_PATH = 'src/data/changelog.json';
const META_PATH = 'src/data/meta.json';

const isDryRun = process.argv.includes('--dry-run');
const onlyOnNew = process.argv.includes('--only-on-new');
const draftArg = process.argv.find((a) => a.startsWith('--draft-file='));
const draftFilePath = draftArg ? draftArg.slice('--draft-file='.length) : null;

function main() {
  const now = new Date();
  const { date, displayJst } = nowJstParts(now);

  const sales = JSON.parse(fs.readFileSync(SALES_PATH, 'utf-8'));
  const changelog = JSON.parse(fs.readFileSync(CHANGELOG_PATH, 'utf-8'));
  const meta = JSON.parse(fs.readFileSync(META_PATH, 'utf-8'));

  const todayNewSales = changelog.filter((c) => c.date === date && c.type === 'sale_added');
  if (onlyOnNew && todayNewSales.length === 0) {
    console.log('ℹ️ 本日の新着セール検知がないため通知出力をスキップします (--only-on-new)');
    return;
  }

  const activeSales = sales.filter((s) => !s.saleEnd || new Date(s.saleEnd).getTime() >= now.getTime());
  const topLines = activeSales.slice(0, 3).map((s) => {
    const price = s.minPriceYen ? ` ¥${s.minPriceYen.toLocaleString()}〜` : '';
    return `・${s.carrierName}${price}：${s.title.slice(0, 34)}`;
  });

  const postText = [
    `✈️【TRAVEL ROUTE HUB｜移動比較＆早期割引セール】${displayJst}`,
    todayNewSales.length > 0 ? `🆕 本日の新着検知 ${todayNewSales.length}件！` : `実施中・開始予定セール ${activeSales.length}件`,
    ...topLines,
    '',
    `飛行機・新幹線・バス・車のコスト比較＆1ヶ月前カレンダー通知👇`,
    `${SITE_URL}?tab=sales`,
    '#早期割引セール #国内旅行 #新幹線早特 #高速バス #旅費節約',
  ].join('\n');

  const intentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(postText)}`;

  const mailBody = [
    `TRAVEL ROUTE HUB 自動更新通知 (${displayJst})`,
    `セール掲載数: ${meta.salesCount}件（開催中: ${meta.liveSalesCount} / 開始予定: ${meta.upcomingSalesCount}）`,
    `本日新着検知: ${todayNewSales.length}件`,
    '',
    '--- X 投稿用テキスト（コピペ用） ---',
    postText,
    '',
    '--- ワンタップ投稿リンク ---',
    intentUrl,
    '',
    `サイトURL: ${SITE_URL}`,
  ].join('\n');

  if (isDryRun) {
    console.log('=== X投稿ドラフト プレビュー ===');
    console.log(mailBody);
  }

  if (draftFilePath) {
    fs.writeFileSync(draftFilePath, mailBody, 'utf-8');
    console.log(`✅ 通知ドラフトを書き出しました: ${draftFilePath}`);
  }
}

main();
