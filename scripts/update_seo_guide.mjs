/**
 * scripts/update_seo_guide.mjs
 * 週1回だけ Gemini Flash-Lite で「今週の狙い目セール＆直近連休予約ガイド」を生成し、
 * src/data/seo_guide.json に保存する（7日未満の場合はAPIを呼ばずスキップ）
 */
import fs from 'node:fs';
import {
  askGeminiText,
  canCallGemini,
  extractJson,
  formatUsageLog,
} from './lib/gemini.mjs';
import { nowJstParts } from './lib/changelog.mjs';

const SALES_PATH = 'src/data/sales.json';
const GUIDE_PATH = 'src/data/seo_guide.json';
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

const HUB_SLUGS = ['tokyo', 'osaka', 'hiroshima', 'fukuoka', 'nagoya', 'sapporo', 'sendai', 'naha'];

function getNextHolidayWindow(now) {
  const jst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  const m = jst.getUTCMonth() + 1;
  const d = jst.getUTCDate();

  if (m === 12 || (m === 1 && d <= 5)) {
    return { holidayName: '年末年始・冬休み', bookingFocus: '帰省・初売り旅行の1ヶ月前10時発売' };
  }
  if (m >= 1 && m <= 4) {
    return { holidayName: '春休み・GW（ゴールデンウィーク）', bookingFocus: '春休みの早期割引とGWの1ヶ月前10時予約' };
  }
  if (m >= 5 && m <= 8) {
    return { holidayName: '夏休み・お盆', bookingFocus: 'お盆ピーク便の早割・1ヶ月前10時発売' };
  }
  return { holidayName: '秋の連休・紅葉シーズン', bookingFocus: '3連休の早特・高速バス早期予約' };
}

function buildFallbackGuide(sales, now) {
  const { date, isoJst } = nowJstParts(now);
  const holiday = getNextHolidayWindow(now);
  const top3 = sales.slice(0, 3);
  return {
    generatedAt: isoJst,
    weekLabel: `${date}週`,
    sourceType: 'fallback',
    weeklyHeadline: `今週の注目セール${sales.length}件・${holiday.holidayName}に向けた早割チェック`,
    weeklySummary: `${holiday.holidayName}に向けて、主要航空会社のタイムセールと新幹線早特（1ヶ月前10時発売）の併用が効果的です。人気時間帯は開始直後に埋まりやすいため事前確認がおすすめです。`,
    topPicks: top3.map((s) => ({
      label: s.carrierName,
      title: s.title,
      tip: s.minPriceYen
        ? `最安¥${s.minPriceYen.toLocaleString('ja-JP')}〜（${s.travelPeriod}）`
        : s.travelPeriod,
    })),
    nextHolidayGuide: {
      holidayName: holiday.holidayName,
      bookingAdvice: `${holiday.bookingFocus}に備え、飛行機タイムセールと新幹線・高速バスの発売時刻を比較して押さえるのが鉄則です。`,
      checklist: [
        '乗車・搭乗日の1ヶ月前10:00をカレンダー登録する',
        '航空会社のタイムセール開始15分前にログイン待機する',
        '新幹線が満席・高額な場合は周辺LCC空港や夜行バスを比較する',
      ],
    },
    hubTips: {
      tokyo: '羽田・成田のLCC・中堅便と東京/品川発の新幹線早特21を比較するのが効果的です。',
      osaka: '関西空港発Peachと伊丹発JAL/ANA、新大阪発スマートEXの価格差をチェックしましょう。',
      hiroshima: '広島空港リムジン時間も含め、のぞみ早特と東京・札幌・沖縄直行便を比較できます。',
      fukuoka: '福岡空港の都心近接メリットを活かし、LCCセールと山陽新幹線を比較するのが狙い目です。',
      nagoya: '中部国際空港発着と名古屋発の新幹線・高速バスのコスト差が出やすい区間を確認しましょう。',
      sapporo: '新千歳発着はANAにキュンやAIRDO・LCCのタイムセール時の割安度が非常に高いです。',
      sendai: 'えきねっとトクだ値と仙台空港発着の中堅航空・高速バスの組み合わせが有効です。',
      naha: '那覇路線は直前ほど高騰するため、JAL/ANA/Peachのタイムセール初日確保が重要です。',
    },
  };
}

function shouldSkipRecent(force, now) {
  if (force || !fs.existsSync(GUIDE_PATH)) return false;
  try {
    const existing = JSON.parse(fs.readFileSync(GUIDE_PATH, 'utf-8'));
    // fallbackのままキーが利用可能になった場合は生成を許可する
    if (existing.sourceType === 'fallback' && canCallGemini({ silent: true })) {
      return false;
    }
    const ms = new Date(existing.generatedAt).getTime();
    if (!Number.isNaN(ms) && now.getTime() - ms < WEEK_MS) {
      const daysAgo = ((now.getTime() - ms) / 86400000).toFixed(1);
      console.log(
        `ℹ️ 週次SEOガイドは前回生成から${daysAgo}日（7日未満）のためスキップします（コスト ¥0）`
      );
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

function sanitizeGuide(parsed, sales, now) {
  const fallback = buildFallbackGuide(sales, now);
  if (!parsed || typeof parsed !== 'object') return null;

  const hubTips = { ...fallback.hubTips };
  if (parsed.hubTips && typeof parsed.hubTips === 'object') {
    for (const slug of HUB_SLUGS) {
      if (typeof parsed.hubTips[slug] === 'string' && parsed.hubTips[slug].trim()) {
        hubTips[slug] = parsed.hubTips[slug].trim().slice(0, 140);
      }
    }
  }

  const topPicks = Array.isArray(parsed.topPicks)
    ? parsed.topPicks
        .filter((p) => p && p.label && p.title && p.tip)
        .slice(0, 3)
        .map((p) => ({
          label: String(p.label).slice(0, 40),
          title: String(p.title).slice(0, 80),
          tip: String(p.tip).slice(0, 120),
        }))
    : fallback.topPicks;

  const holidayRaw = parsed.nextHolidayGuide || {};
  const checklist =
    Array.isArray(holidayRaw.checklist) && holidayRaw.checklist.length > 0
      ? holidayRaw.checklist.map((c) => String(c).slice(0, 90)).slice(0, 4)
      : fallback.nextHolidayGuide.checklist;

  return {
    generatedAt: fallback.generatedAt,
    weekLabel: fallback.weekLabel,
    sourceType: 'gemini',
    weeklyHeadline: String(parsed.weeklyHeadline || fallback.weeklyHeadline).slice(0, 90),
    weeklySummary: String(parsed.weeklySummary || fallback.weeklySummary).slice(0, 260),
    topPicks: topPicks.length > 0 ? topPicks : fallback.topPicks,
    nextHolidayGuide: {
      holidayName: String(holidayRaw.holidayName || fallback.nextHolidayGuide.holidayName).slice(0, 40),
      bookingAdvice: String(holidayRaw.bookingAdvice || fallback.nextHolidayGuide.bookingAdvice).slice(
        0,
        220
      ),
      checklist,
    },
    hubTips,
  };
}

async function main() {
  const force = process.argv.includes('--force');
  const now = new Date();
  const { date } = nowJstParts(now);

  if (shouldSkipRecent(force, now)) {
    return;
  }

  const sales = JSON.parse(fs.readFileSync(SALES_PATH, 'utf-8'));

  if (!canCallGemini()) {
    if (!fs.existsSync(GUIDE_PATH)) {
      const fb = buildFallbackGuide(sales, now);
      fs.writeFileSync(GUIDE_PATH, JSON.stringify(fb, null, 2) + '\n', 'utf-8');
      console.log('ℹ️ Gemini API未使用のため、初期SEOガイドをルール生成しました');
    } else {
      console.log('ℹ️ Gemini API未使用のため、既存の週次SEOガイドを維持します');
    }
    return;
  }

  const holiday = getNextHolidayWindow(now);
  const salesDigest = sales
    .slice(0, 15)
    .map(
      (s) =>
        `- [${s.carrierName}] ${s.title} | 最安:${
          s.minPriceYen ? `¥${s.minPriceYen}` : '未定'
        } | 期間:${s.travelPeriod} | 終了:${s.saleEnd || '通年/未定'}`
    )
    .join('\n');

  const prompt = [
    `今日の日付は ${date} (JST) です。直近の大型連休ターゲットは「${holiday.holidayName}」です。`,
    '以下の国内旅行セール一覧をもとに、SEO静的ページ向けの「今週の狙い目セール＆連休予約ガイド」を日本語JSONのみで生成してください。',
    `掲載セール一覧:\n${salesDigest}`,
    '制約:',
    '- 事実にない運賃や架空のセール名は書かないこと。',
    '- すべて自然な日本語で簡潔に記述すること。',
    '- JSONのみを出力すること（コードブロックや前置き不要）。',
    '出力形式:',
    '{"weeklyHeadline":"50字以内の見出し","weeklySummary":"150字以内の要約","topPicks":[{"label":"事業者名","title":"注目ポイント","tip":"60字以内の攻略ヒント"}],"nextHolidayGuide":{"holidayName":"連休名","bookingAdvice":"140字以内の予約アドバイス","checklist":["箇条書き1","箇条書き2","箇条書き3"]},"hubTips":{"tokyo":"80字以内","osaka":"80字以内","hiroshima":"80字以内","fukuoka":"80字以内","nagoya":"80字以内","sapporo":"80字以内","sendai":"80字以内","naha":"80字以内"}}',
  ].join('\n\n');

  const raw = await askGeminiText(prompt, {
    model: 'gemini-2.5-flash-lite',
    temperature: 0.2,
    timeoutMs: 25000,
    thinkingBudget: 0,
    purpose: 'seo_guide',
  });

  const parsed = extractJson(raw);
  const guide = sanitizeGuide(parsed, sales, now);

  if (guide) {
    fs.writeFileSync(GUIDE_PATH, JSON.stringify(guide, null, 2) + '\n', 'utf-8');
    console.log(`✅ 週次SEO・連休予約ガイドを更新しました (${guide.weekLabel})`);
  } else if (!fs.existsSync(GUIDE_PATH)) {
    const fb = buildFallbackGuide(sales, now);
    fs.writeFileSync(GUIDE_PATH, JSON.stringify(fb, null, 2) + '\n', 'utf-8');
    console.warn('⚠️ AI応答のJSON解析に失敗したため、初期SEOガイドを保存しました');
  } else {
    console.warn('⚠️ AI応答のJSON解析に失敗したため、既存のSEOガイドを維持します');
  }

  console.log(formatUsageLog());
}

main().catch((err) => {
  console.error('❌ update_seo_guide.mjs 失敗:', err);
  process.exit(1);
});
