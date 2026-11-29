/**
 * scripts/lib/ics.mjs
 * 早期割引セール情報をRFC 5545準拠のiCalendar(.ics)形式へ変換するモジュール
 * 1日4回の自動巡回ビルド時に生成し、iPhone/Mac/Googleカレンダーでの自動購読に利用する。
 */

function toUtcCompact(date) {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function escapeIcsText(value) {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

/**
 * sales.json の一覧から自動購読用の .ics カレンダー文字列を生成する
 * - 終了済みセールは除外する
 * - 固定UID (`sale-{id}@travel-route-hub`) を付与し、更新時の重複登録を防ぐ
 */
export function buildSalesCalendarIcs(sales, siteUrl, nowMs = Date.now()) {
  const normalizedSiteUrl = String(siteUrl || 'https://yachimaru-sports.github.io/travel-route-hub').replace(
    /\/$/,
    ''
  );
  const stamp = toUtcCompact(new Date(nowMs));

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TRAVEL ROUTE HUB//Sales Calendar Feed//JA',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:TRAVEL ROUTE HUB 早期割引セール速報',
    'X-WR-CALDESC:国内航空券・新幹線・高速バスの早期割引セール開始日時と公式URLを自動更新配信',
    'X-WR-TIMEZONE:Asia/Tokyo',
    'REFRESH-INTERVAL;VALUE=DURATION:PT6H',
    'X-PUBLISHED-TTL:PT6H',
  ];

  for (const sale of sales) {
    if (!sale || !sale.id || !sale.saleStart) continue;

    // 終了済みセールは除外
    if (sale.saleEnd) {
      const endMs = new Date(sale.saleEnd).getTime();
      if (!Number.isNaN(endMs) && endMs < nowMs) continue;
    }

    const startDate = new Date(sale.saleStart);
    if (Number.isNaN(startDate.getTime())) continue;
    const endDate = new Date(startDate.getTime() + 30 * 60000);

    const priceLabel =
      typeof sale.minPriceYen === 'number' && sale.minPriceYen > 0
        ? `（¥${sale.minPriceYen.toLocaleString('ja-JP')}〜）`
        : '';
    const summary = `【セール開始】${sale.carrierName} ${sale.title}${priceLabel}`;
    const officialUrl = sale.officialUrl || `${normalizedSiteUrl}/?tab=sales`;

    const descriptionLines = [
      `公式セールページ: ${officialUrl}`,
      sale.travelPeriod ? `対象期間: ${sale.travelPeriod}` : '',
      typeof sale.minPriceYen === 'number' && sale.minPriceYen > 0
        ? `最安目安: ¥${sale.minPriceYen.toLocaleString('ja-JP')}〜`
        : '',
      sale.summary ? `概要: ${sale.summary}` : '',
      `詳細一覧: ${normalizedSiteUrl}/?tab=sales`,
    ].filter(Boolean);

    lines.push(
      'BEGIN:VEVENT',
      `UID:sale-${sale.id}@travel-route-hub`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${toUtcCompact(startDate)}`,
      `DTEND:${toUtcCompact(endDate)}`,
      `SUMMARY:${escapeIcsText(summary)}`,
      `URL:${officialUrl}`,
      `LOCATION:${escapeIcsText(officialUrl)}`,
      `DESCRIPTION:${escapeIcsText(descriptionLines.join('\n'))}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcsText(summary)}（10分前）`,
      'TRIGGER:-PT10M',
      'END:VALARM',
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}
