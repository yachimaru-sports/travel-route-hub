import React, { useEffect, useRef, useState } from 'react';
import { CalendarPlus, ChevronDown, Download, ExternalLink } from 'lucide-react';
import { buildGoogleCalendarUrl, CalendarEventInput, downloadIcsFile } from '../utils/calendar';

interface CalendarAddButtonProps {
  event: CalendarEventInput;
  filename?: string;
  label?: string;
  compact?: boolean;
  placement?: 'down' | 'up';
}

export const CalendarAddButton: React.FC<CalendarAddButtonProps> = ({
  event,
  filename = 'travel-route-hub-reminder.ics',
  label = '通知をカレンダー登録',
  compact = false,
  placement = 'down',
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const googleUrl = buildGoogleCalendarUrl(event);
  const alarmMin = event.alarmMinutesBefore ?? 10;

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!googleUrl) return null;

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={
          compact
            ? 'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-teal-200 bg-teal-50/70 px-3 py-1.5 text-xs font-bold text-teal-800 transition-colors hover:bg-teal-100/80 sm:text-sm'
            : 'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-sm font-bold text-slate-700 shadow-sm transition-colors hover:border-teal-300 hover:bg-teal-50/60 hover:text-teal-800'
        }
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <CalendarPlus className="h-3.5 w-3.5 text-teal-600" />
        <span>{label}</span>
        <ChevronDown className={`h-3 w-3 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          role="menu"
          className={`animate-fadeIn absolute right-0 z-40 w-60 rounded-xl border border-stone-200 bg-white p-1.5 shadow-lg ${
            placement === 'up' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          }`}
        >
          <div className="border-b border-stone-100 px-2.5 py-1.5 text-[11px] font-medium text-slate-500">
            {event.url
              ? `${alarmMin}分前アラーム・公式URL付き`
              : `${alarmMin}分前アラーム付きで登録`}
          </div>
          <a
            href={googleUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
            className="mt-1 flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-stone-50"
            role="menuitem"
          >
            <span>Googleカレンダーで開く</span>
            <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
          </a>
          <button
            type="button"
            onClick={() => {
              downloadIcsFile(event, filename);
              setOpen(false);
            }}
            className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 transition-colors hover:bg-stone-50"
            role="menuitem"
          >
            <span>iPhone / Outlook (.ics)</span>
            <Download className="h-3.5 w-3.5 text-slate-400" />
          </button>
        </div>
      )}
    </div>
  );
};
