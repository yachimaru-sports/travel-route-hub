import React from 'react';
import { CalendarPlus, Rss } from 'lucide-react';
import { AccessCounter } from './AccessCounter';

interface FooterProps {
  lastSyncedJst: string;
  onOpenLegal: () => void;
  isMobileMode?: boolean;
}

export const Footer: React.FC<FooterProps> = ({
  lastSyncedJst,
  onOpenLegal,
  isMobileMode = false,
}) => {
  return (
    <footer className={`mt-16 bg-white ${isMobileMode ? 'pb-20' : ''}`}>
      <div className="h-1 w-full bg-gradient-to-r from-[#0B2545] via-[#0062E3] to-[#0F766E]" />
      <div className="mx-auto flex max-w-6xl flex-col justify-between gap-5 border-t border-slate-100 px-4 py-8 text-xs text-slate-500 lg:flex-row lg:items-center sm:px-6">
        <div>
          <p className="font-bold tracking-tight text-slate-900">
            TRAVEL ROUTE HUB（トラベルルートハブ）
          </p>
          <p className="mt-1 text-slate-600">
            国内の移動比較とセール自動通知
            <span className="mx-2 text-slate-300">|</span>
            <span className="tabular-nums">最終更新: {lastSyncedJst}</span>
          </p>
        </div>

        <div className="flex justify-start lg:justify-center">
          <AccessCounter variant="footer" />
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <a
            href="./sales-calendar.ics"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-[#0062E3]"
          >
            <CalendarPlus className="h-3.5 w-3.5 text-[#0F766E]" />
            <span>自動同期カレンダー (.ics)</span>
          </a>
          <a
            href="./rss.xml"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-[#0062E3]"
          >
            <Rss className="h-3.5 w-3.5 text-amber-600" />
            <span>RSSフィード</span>
          </a>
          <button
            type="button"
            onClick={onOpenLegal}
            className="font-semibold text-slate-700 hover:text-[#0062E3] hover:underline"
          >
            運営者情報・免責事項・PR表記
          </button>
        </div>
      </div>
    </footer>
  );
};
