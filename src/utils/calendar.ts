export interface CalendarEventInput {
  title: string;
  startIso: string;
  durationMinutes?: number;
  alarmMinutesBefore?: number;
  description: string;
  location?: string;
  url?: string;
}

export const GOOGLE_CALENDAR_ADD_BY_URL =
  'https://calendar.google.com/calendar/u/0/r/settings/addbyurl';

export interface SalesCalendarFeedUrls {
  httpUrl: string;
  webcalUrl: string;
  isLocalhost: boolean;
}

/** 公開中のサイトURLを基に sales-calendar.ics のHTTPSおよびwebcal URLを返す */
export function getSalesCalendarFeedUrls(): SalesCalendarFeedUrls {
  if (typeof window === 'undefined') {
    const fallback = 'https://yachimaru-sports.github.io/travel-route-hub/sales-calendar.ics';
    return {
      httpUrl: fallback,
      webcalUrl: fallback.replace(/^https?:\/\//, 'webcal://'),
      isLocalhost: false,
    };
  }
  const resolved = new URL('./sales-calendar.ics', window.location.href);
  const httpUrl = resolved.toString();
  const webcalUrl = httpUrl.replace(/^https?:\/\//, 'webcal://');
  const host = resolved.hostname.toLowerCase();
  const isLocalhost = host === 'localhost' || host === '127.0.0.1';
  return { httpUrl, webcalUrl, isLocalhost };
}

function toUtcCompact(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

/** Googleカレンダー登録URLを生成（発売開始10分前〜発売20分後をデフォルト設定） */
export function buildGoogleCalendarUrl(input: CalendarEventInput): string {
  const startMs = new Date(input.startIso).getTime();
  if (Number.isNaN(startMs)) return '';
  const leadMin = input.alarmMinutesBefore ?? 10;
  const durationMin = input.durationMinutes ?? 30;
  const start = new Date(startMs - leadMin * 60000);
  const end = new Date(start.getTime() + durationMin * 60000);

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: input.title,
    dates: `${toUtcCompact(start)}/${toUtcCompact(end)}`,
    details: input.description,
  });
  const loc = input.location || input.url;
  if (loc) params.set('location', loc);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function escapeIcsText(s: string): string {
  return s
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

/** iPhone / Apple / Outlook向け .ics ファイル（アラーム＆公式URL付き）をダウンロード */
export function downloadIcsFile(input: CalendarEventInput, filename = 'travel-route-hub-reminder.ics'): void {
  const startMs = new Date(input.startIso).getTime();
  if (Number.isNaN(startMs)) return;

  const start = new Date(startMs);
  const end = new Date(startMs + (input.durationMinutes ?? 20) * 60000);
  const alarmMin = input.alarmMinutesBefore ?? 10;
  const uid = `travel-route-hub-${startMs}-${Math.random().toString(36).slice(2, 8)}@travelroutehub.local`;
  const loc = input.location || input.url;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TRAVEL ROUTE HUB//Travel Release Reminder//JA',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${toUtcCompact(new Date())}`,
    `DTSTART:${toUtcCompact(start)}`,
    `DTEND:${toUtcCompact(end)}`,
    `SUMMARY:${escapeIcsText(input.title)}`,
    `DESCRIPTION:${escapeIcsText(input.description)}`,
    input.url ? `URL:${input.url}` : '',
    loc ? `LOCATION:${escapeIcsText(loc)}` : '',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(input.title)}（${alarmMin}分前）`,
    `TRIGGER:-PT${alarmMin}M`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].filter(Boolean);

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
