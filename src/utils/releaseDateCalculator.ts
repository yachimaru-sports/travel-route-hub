import { ReleaseDateItem } from '../types';

export interface HolidayPeak {
  id: string;
  name: string;
  seasonTag: string;
  targetDate: string;
  note: string;
}

export function parseIsoDateParts(dateStr: string): { year: number; month: number; day: number } {
  const [y, m, d] = dateStr.split('-').map(Number);
  return { year: y, month: m, day: d };
}

function formatYmd(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function addDaysYmd(dateStr: string, deltaDays: number): string {
  const { year, month, day } = parseIsoDateParts(dateStr);
  const dt = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return dt.toISOString().slice(0, 10);
}

/**
 * JR指定券の「1ヶ月前ルール」で日付を逆算する。
 * 例: 2026-08-13 -> 2026-07-13
 * 例外（前月に同じ日が存在しない場合）:
 *   JR規定により「乗車日の月の1日」が発売日になる（例: 2026-03-31 -> 2026-03-01）
 */
export function subtractMonthsJrRule(dateStr: string, months: number): string {
  const { year, month, day } = parseIsoDateParts(dateStr);
  let targetYear = year;
  let targetMonth = month - months;
  while (targetMonth <= 0) {
    targetMonth += 12;
    targetYear -= 1;
  }
  const maxDay = daysInMonth(targetYear, targetMonth);
  if (day > maxDay) {
    // 前月に同じ日が存在しない場合は翌月1日（= months=1 のとき乗車月の1日）
    let nextMonth = targetMonth + 1;
    let nextYear = targetYear;
    if (nextMonth > 12) {
      nextMonth = 1;
      nextYear += 1;
    }
    return formatYmd(nextYear, nextMonth, 1);
  }
  return formatYmd(targetYear, targetMonth, day);
}

/** 日付を「2026/07/13 (月)」形式で整形 */
export function formatJpDateWithWeekday(dateStr: string): string {
  const { year, month, day } = parseIsoDateParts(dateStr);
  const dt = new Date(Date.UTC(year, month - 1, day));
  const weekdays = ['日', '月', '火', '水', '木', '金', '土'];
  const wd = weekdays[dt.getUTCDay()];
  return `${year}/${String(month).padStart(2, '0')}/${String(day).padStart(2, '0')} (${wd})`;
}

/** JSTの今日日付 (YYYY-MM-DD) */
export function getTodayJstYmd(nowMs: number = Date.now()): string {
  const jst = new Date(nowMs + 9 * 60 * 60 * 1000);
  return jst.toISOString().slice(0, 10);
}

export function diffDaysYmd(fromYmd: string, toYmd: string): number {
  const a = parseIsoDateParts(fromYmd);
  const b = parseIsoDateParts(toYmd);
  const t1 = Date.UTC(a.year, a.month - 1, a.day);
  const t2 = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((t2 - t1) / 86400000);
}

export interface AviationDiaGuide {
  dateStr: string;
  timeStr: '07:00';
  shortLabel: string;
  seasonName: '夏ダイヤ' | '冬ダイヤ';
  periodHint: string;
}

/**
 * スカイマーク・Peach・Jetstar等の「夏ダイヤ／冬ダイヤ一斉発売」目安日を返す。
 * - 夏ダイヤ（3月下旬〜10月下旬）：同年1月下旬（1/25目安）
 * - 冬ダイヤ（10月下旬〜翌3月下旬）：前年または同年8月下旬（8/25目安）
 */
export function getAviationDiaGuide(targetDate: string): AviationDiaGuide {
  const { year, month, day } = parseIsoDateParts(targetDate);
  const mmdd = month * 100 + day;
  if (mmdd >= 325 && mmdd <= 1024) {
    return {
      dateStr: formatYmd(year, 1, 25),
      timeStr: '07:00',
      shortLabel: 'スカイマーク・LCC（夏ダイヤ目安）',
      seasonName: '夏ダイヤ',
      periodHint: '1月下旬頃',
    };
  }
  const releaseYear = mmdd <= 324 ? year - 1 : year;
  return {
    dateStr: formatYmd(releaseYear, 8, 25),
    timeStr: '07:00',
    shortLabel: 'スカイマーク・LCC（冬ダイヤ目安）',
    seasonName: '冬ダイヤ',
    periodHint: '8月下旬頃',
  };
}

/**
 * 出発日から各交通手段の予約開始日時（JST）を逆算して時系列順に返す。
 * 往復かつ宿泊を伴う場合（returnDate が指定され departDate と異なる場合）は復路分の10時打ち予定も追加する。
 */
export function calculateReleaseDates(
  departDate: string,
  nowMs: number = Date.now(),
  returnDate?: string | null
): ReleaseDateItem[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(departDate)) return [];
  const today = getTodayJstYmd(nowMs);

  const jalReleaseDate = addDaysYmd(departDate, -360);
  const anaReleaseDate = addDaysYmd(departDate, -355);
  const shinkansenDate = subtractMonthsJrRule(departDate, 1);
  const shinkansenPreDate = addDaysYmd(shinkansenDate, -7);
  const jrBusDate = addDaysYmd(subtractMonthsJrRule(departDate, 1), -1);
  const willerDate = subtractMonthsJrRule(departDate, 2);
  const fscEarlyDate = addDaysYmd(departDate, -75);
  const lccSaleGuideDate = addDaysYmd(departDate, -90);

  const buildItem = (
    id: string,
    category: ReleaseDateItem['category'],
    title: string,
    provider: string,
    dateStr: string,
    timeStr: string,
    ruleLabel: string,
    isExact: boolean,
    description: string,
    bookingUrl: string
  ): ReleaseDateItem => {
    const iso = `${dateStr}T${timeStr}:00+09:00`;
    const releaseMs = new Date(iso).getTime();
    const isAlreadyOpen = releaseMs <= nowMs;
    const daysUntilOpen = Math.max(0, diffDaysYmd(today, dateStr));
    return {
      id,
      category,
      title,
      provider,
      releaseAt: iso,
      releaseDateStr: dateStr,
      releaseTimeStr: timeStr,
      ruleLabel,
      isExact,
      isAlreadyOpen,
      daysUntilOpen,
      description,
      bookingUrl,
    };
  };

  const items: ReleaseDateItem[] = [
    buildItem(
      'jal-360d',
      'flight',
      'JAL 国内線 予約開始（360日前 0:00）',
      '日本航空（JAL）',
      jalReleaseDate,
      '00:00',
      '搭乗日の360日前 0:00',
      true,
      'GW・お盆・年末年始などの連休ピーク便や最安早割（スペシャルセイバー）は360日前0時の発売開始直後が最も狙い目です。',
      'https://www.jal.co.jp/jp/ja/dom/'
    ),
    buildItem(
      'ana-355d',
      'flight',
      'ANA 国内線 予約開始（355日前 9:00）',
      '全日本空輸（ANA）',
      anaReleaseDate,
      '09:00',
      '搭乗日の355日前 9:00',
      true,
      'ANA国内線は約1年前（355日前）の朝9:00から販売開始。連休便の最安枠を押さえる第1タイミングです。',
      'https://www.ana.co.jp/ja/jp/domestic/'
    ),
    buildItem(
      'lcc-sale-window',
      'lcc',
      'LCCタイムセール狙い目（Peach / Jetstar等）',
      '国内LCC各社',
      lccSaleGuideDate,
      '12:00',
      '搭乗日の約90日前目安',
      false,
      '不定期セールの対象期間に入り始める目安。この頃から早期割引セール情報タブの確認が効果的です。',
      'https://www.flypeach.com/um/specials/sale/sale'
    ),
    buildItem(
      'fsc-early-75',
      'flight',
      'JAL / ANA 早割75日前（最終お得ライン目安）',
      'JAL・ANA',
      fscEarlyDate,
      '09:00',
      '搭乗日の75日前まで',
      false,
      'JALスペシャルセイバーやANA早期割引運賃などで大幅に安くなりやすい最終目安タイミングです。',
      'https://www.ana.co.jp/ja/jp/domestic/'
    ),
    buildItem(
      'willer-2m',
      'bus',
      'WILLER EXPRESS 高速バス予約開始',
      'WILLER TRAVEL',
      willerDate,
      '10:00',
      '乗車日の2ヶ月前（路線により3ヶ月前）',
      true,
      'リラックス・リボーン等の人気シートは2ヶ月前前後の予約開始直後から早割が埋まります。',
      'https://travel.willer.co.jp/'
    ),
    buildItem(
      'jr-shinkansen-pre',
      'shinkansen',
      '新幹線 事前申込受付開始（えきねっと / スマートEX）',
      'JR各社ネット予約',
      shinkansenPreDate,
      '14:00',
      '発売日のさらに7日前 14:00〜',
      true,
      '10時打ちが難しい場合、1ヶ月前発売日のさらに1週間前から事前予約申込・抽選エントリーが可能です。',
      'https://smart-ex.jp/'
    ),
    buildItem(
      'jr-bus-1m1d',
      'bus',
      'JR高速バス（高速バスネット）予約開始',
      'JRバス各社',
      jrBusDate,
      '10:00',
      '乗車日の1ヶ月と1日前 10:00',
      true,
      '東名・名神・中国道・東北道方面のJR系高速バスの一般発売開始タイミングです。',
      'https://www.kousokubus.net/'
    ),
    buildItem(
      'jr-shinkansen-1m',
      'shinkansen',
      '新幹線・JR特急 指定席 一斉発売（10時打ち）',
      'みどりの窓口 / えきねっと / EX / e5489',
      shinkansenDate,
      '10:00',
      '乗車日の1ヶ月前 10:00',
      true,
      '全国のJR新幹線・特急指定席の正式発売時刻。帰省ピーク・トクだ値・早特争奪戦の本番です。',
      'https://www.eki-net.com/'
    ),
  ];

  if (returnDate && /^\d{4}-\d{2}-\d{2}$/.test(returnDate) && returnDate !== departDate) {
    const returnShinkansenDate = subtractMonthsJrRule(returnDate, 1);
    items.push(
      buildItem(
        'jr-shinkansen-1m-return',
        'shinkansen',
        '【帰り・復路】新幹線・JR特急 指定席 一斉発売（10時打ち）',
        'みどりの窓口 / えきねっと / EX / e5489',
        returnShinkansenDate,
        '10:00',
        '帰着日の1ヶ月前 10:00',
        true,
        `帰りの指定席は行きと発売日が異なります（対象日: ${formatJpDateWithWeekday(returnDate)}）。連休・日曜夕方のUターン便はお早めの予約がおすすめです。`,
        'https://www.eki-net.com/'
      )
    );
  }

  return items.sort((a, b) => new Date(a.releaseAt).getTime() - new Date(b.releaseAt).getTime());
}

/** 年ごとに固定・代表的な大型連休・帰省ピーク日を生成し、約13.5ヶ月先（JAL 360日前／ANA 355日前含む）まで返す */
export function getUpcomingHolidayPeaks(nowMs: number = Date.now()): HolidayPeak[] {
  const today = getTodayJstYmd(nowMs);
  const currentYear = Number(today.slice(0, 4));
  const candidates: HolidayPeak[] = [];

  for (const y of [currentYear, currentYear + 1, currentYear + 2]) {
    candidates.push(
      {
        id: `ny-out-${y}`,
        name: `年末年始 帰省ピーク（${y - 1}/${y}）`,
        seasonTag: '年末年始',
        targetDate: `${y - 1}-12-29`,
        note: '下り新幹線・高速バスが最も混む帰省初日目安',
      },
      {
        id: `ny-u-${y}`,
        name: `年末年始 Uターンピーク（${y}年1月）`,
        seasonTag: '年末年始',
        targetDate: `${y}-01-03`,
        note: '上り新幹線・羽田/伊丹行き航空券のUターン最混雑日',
      },
      {
        id: `gw-out-${y}`,
        name: `ゴールデンウィーク 往路ピーク（${y}年）`,
        seasonTag: 'GW',
        targetDate: `${y}-05-03`,
        note: '憲法記念日・4連休初日の往路ピーク',
      },
      {
        id: `gw-u-${y}`,
        name: `ゴールデンウィーク 復路ピーク（${y}年）`,
        seasonTag: 'GW',
        targetDate: `${y}-05-06`,
        note: 'GW最終日のUターンピーク',
      },
      {
        id: `obon-out-${y}`,
        name: `お盆 帰省・夏休みピーク（${y}年）`,
        seasonTag: 'お盆',
        targetDate: `${y}-08-13`,
        note: 'お盆入り・山の日連休と重なる最激戦日',
      },
      {
        id: `obon-u-${y}`,
        name: `お盆 Uターンピーク（${y}年）`,
        seasonTag: 'お盆',
        targetDate: `${y}-08-16`,
        note: 'お盆明けの復路ピーク',
      },
      {
        id: `sw-${y}`,
        name: `秋・シルバーウィーク連休（${y}年）`,
        seasonTag: '秋の連休',
        targetDate: `${y}-09-19`,
        note: '敬老の日周辺の大型連休・秋の行楽・大会シーズン',
      },
      {
        id: `autumn-${y}`,
        name: `11月 文化の日・紅葉3連休（${y}年）`,
        seasonTag: '秋連休',
        targetDate: `${y}-11-01`,
        note: '紅葉シーズン・秋マラソン/トレイル遠征ピーク',
      }
    );
  }

  const limitDate = addDaysYmd(today, 405);
  return candidates
    .filter((p) => p.targetDate >= today && p.targetDate <= limitDate)
    .sort((a, b) => a.targetDate.localeCompare(b.targetDate));
}
