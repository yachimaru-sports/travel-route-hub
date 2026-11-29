/**
 * scripts/check_links.mjs
 * サイト内の外部公式URL・予約開始ガイドURL・詳細検索URL（サンプル条件）へ実際にHTTPアクセスし、
 * 404/410・接続不可・ソフト404がゼロであることを検証するスクリプト。
 */
import fs from 'node:fs';
import { fetchPage } from './lib/http.mjs';

const SALES_PATH = 'src/data/sales.json';

const TRUSTED_WAF_HOSTS = [
  'jal.co.jp',
  'ana.co.jp',
  'smart-ex.jp',
  'flypeach.com',
  'jetstar.com',
];

function isTrustedWafHost(url) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return TRUSTED_WAF_HOSTS.some((d) => host === d || host.endsWith(`.${d}`));
  } catch {
    return false;
  }
}

async function main() {
  const sales = JSON.parse(fs.readFileSync(SALES_PATH, 'utf-8'));

  // 常に30日後・31日後の有効な未来日で自動入力リンクを検証する
  const dep = new Date(Date.now() + 30 * 86400 * 1000);
  const ret = new Date(Date.now() + 31 * 86400 * 1000);
  const depY = dep.getUTCFullYear();
  const depM = dep.getUTCMonth() + 1;
  const depD = dep.getUTCDate();
  const retY = ret.getUTCFullYear();
  const retM = ret.getUTCMonth() + 1;
  const retD = ret.getUTCDate();
  const pad2 = (n) => String(n).padStart(2, '0');
  const depIso = `${depY}-${pad2(depM)}-${pad2(depD)}`;

  const staticTargets = [
    // 楽天トラベル（宿・楽パック・高速バス・レンタカー空港受取・レンタカー駅受取）
    `https://search.travel.rakuten.co.jp/ds/vacant/searchVacant/?f_dai=japan&f_nen1=${depY}&f_tuki1=${depM}&f_hi1=${depD}&f_nen2=${retY}&f_tuki2=${retM}&f_hi2=${retD}&f_heya_su=1&f_otona_su=1&f_ido=124928.95&f_kdo=487785.42&f_km=10&f_sort=hotel`,
    `https://package.travel.rakuten.co.jp/front/app/s/gfs100/direction2?viewtype=2&searchType=hotel&fZenpakuCheck=1&fDptab=1&dHatuToujyouYy=${depY}&dHatuToujyouMm=${pad2(depM)}&dHatuToujyouDd=${pad2(depD)}&dTyakuToujyouYy=${retY}&dTyakuToujyouMm=${pad2(retM)}&dTyakuToujyouDd=${pad2(retD)}&cdHatuKuukou=HIJ&cdTyakuKuukou=HND&cdHatuKuukouHukuro=HND&cdTyakuKuukouHukuro=HIJ&cdTomariTiikiKen=tokyo&suTomariHeya=1&suOtona=1&dCheckInYy=${depY}&dCheckInMm=${pad2(depM)}&dCheckInDd=${pad2(depD)}&dCheckOutYy=${retY}&dCheckOutMm=${pad2(retM)}&dCheckOutDd=${pad2(retD)}`,
    `https://bus.travel.rakuten.co.jp/bus/SearchOpenSeatAction.do?f_dpcpcd=hiroshima&f_dpctcd=ALL&f_dscpcd=osaka&f_dsctcd=ALL&adult=1&child=0&startYear=${depY}&startMonth=${depM}&startDay=${depD}`,
    `https://cars.travel.rakuten.co.jp/cars/rcf010a.do?type=1&subtype=1&airport=ITM&goflg=0&gdatey=${depY}&gdatem=${pad2(depM)}&gdated=${pad2(depD)}&gtimeh=10&gtimem=00&bdatey=${retY}&bdatem=${pad2(retM)}&bdated=${pad2(retD)}&btimeh=18&btimem=00&num=30&display=0`,
    `https://cars.travel.rakuten.co.jp/cars/rcf010a.do?type=1&subtype=2&bcid=4133&goflg=0&gdatey=${depY}&gdatem=${pad2(depM)}&gdated=${pad2(depD)}&gtimeh=10&gtimem=00&bdatey=${retY}&bdatem=${pad2(retM)}&bdated=${pad2(retD)}&btimeh=18&btimem=00&num=30&display=0`,
    // 条件自動入力済み詳細検索リンク（サンプル: 広島→東京 / 東広島駅→鳥取駅 / 東広島駅→長野駅）
    `https://www.google.com/travel/flights?q=${encodeURIComponent(`Flights from HIJ to HND on ${depIso}`)}&curr=JPY&hl=ja`,
    `https://transit.yahoo.co.jp/search/result?from=${encodeURIComponent('広島駅')}&to=${encodeURIComponent('東京駅')}&y=${depY}&m=${pad2(depM)}&d=${pad2(depD)}&hh=09&m1=0&m2=0&type=1&ticket=ic&expkind=1&userpass=1&ws=3&s=0&al=0&shin=1&ex=1&hb=1&lb=1&sr=1`,
    `https://transit.yahoo.co.jp/search/result?from=${encodeURIComponent('東広島駅')}&to=${encodeURIComponent('鳥取駅')}&y=${depY}&m=${pad2(depM)}&d=${pad2(depD)}&hh=09&m1=0&m2=0&type=1&ticket=ic&expkind=1&userpass=1&ws=3&s=0&al=0&shin=1&ex=1&hb=1&lb=1&sr=1`,
    `https://transit.yahoo.co.jp/search/result?from=${encodeURIComponent('東広島駅')}&to=${encodeURIComponent('長野駅')}&y=${depY}&m=${pad2(depM)}&d=${pad2(depD)}&hh=09&m1=0&m2=0&type=1&ticket=ic&expkind=1&userpass=1&ws=3&s=0&al=0&shin=1&ex=1&hb=1&lb=1&sr=1`,
    `https://transit.yahoo.co.jp/search/result?from=${encodeURIComponent('広島駅')}&to=${encodeURIComponent('東京駅')}&y=${depY}&m=${pad2(depM)}&d=${pad2(depD)}&hh=22&m1=0&m2=0&type=1&ticket=ic&expkind=1&userpass=1&ws=3&s=0&al=0&shin=0&ex=0&hb=1&lb=1&sr=1`,
    'https://www.google.com/maps/dir/?api=1&origin=%E5%BA%83%E5%B3%B6&destination=%E6%9D%B1%E4%BA%AC&travelmode=driving',
    'https://www.driveplaza.com/dp/SearchTop',
    // 予約開始タイムライン公式リンク
    'https://smart-ex.jp/',
    'https://www.eki-net.com/',
    'https://www.kousokubus.net/',
    'https://travel.willer.co.jp/',
    'https://www.ana.co.jp/ja/jp/domestic/',
    'https://www.flypeach.com/um/specials/sale/sale',
  ];

  const allUrls = [...new Set([...sales.map((s) => s.officialUrl), ...staticTargets])];

  let deadCount = 0;
  let warnCount = 0;
  let okCount = 0;

  for (const url of allUrls) {
    const res = await fetchPage(url, { tries: 2, timeoutMs: 10000 });
    const isYahooError =
      url.includes('transit.yahoo.co.jp/search/result') &&
      res.kind === 'ok' &&
      (res.html?.includes('経路検索ができませんでした') || res.text?.includes('経路検索ができませんでした'));
    if (isYahooError) {
      deadCount += 1;
      console.error(`❌ NG (Yahoo経路検索不可): ${url}`);
    } else if (res.kind === 'ok') {
      okCount += 1;
      console.log(`✅ OK (${res.status}): ${url}`);
    } else if (res.kind === 'blocked' && isTrustedWafHost(url)) {
      warnCount += 1;
      console.log(`⚠️ WAF保護 (${res.status || res.reason}): ${url}`);
    } else {
      deadCount += 1;
      console.error(`❌ NG (${res.status || res.reason}): ${url}`);
    }
  }

  console.log(`\nリンク検証集計: OK=${okCount} / WAF警告=${warnCount} / NG(404等)=${deadCount}`);
  if (deadCount > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('❌ check_links.mjs エラー:', err);
  process.exit(1);
});
