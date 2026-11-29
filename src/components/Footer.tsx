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
    <footer
      className={`mt-8 border-t border-white/15 bg-[#071830]/85 text-slate-300 backdrop-blur-xl ${
        isMobileMode ? 'pb-20' : ''
      }`}
    >
      <div className="h-[2px] w-full bg-gradient-to-r from-sky-400/70 via-teal-400/80 to-amber-400/70" />
      <div className="mx-auto flex max-w-6xl flex-col justify-between gap-4 px-4 py-5 text-xs text-slate-300 lg:flex-row lg:items-center sm:px-6">
        <div>
          <p className="font-bold tracking-tight text-white">
            TRAVEL ROUTE HUB（トラベルルートハブ）
          </p>
          <p className="mt-1 text-slate-300/90">
            国内の移動比較とセール自動通知
            <span className="mx-2 text-slate-500">|</span>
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
            className="inline-flex items-center gap-1 font-semibold text-sky-200 transition-colors hover:text-white"
          >
            <CalendarPlus className="h-3.5 w-3.5 text-teal-300" />
            <span>自動同期カレンダー (.ics)</span>
          </a>
          <a
            href="./rss.xml"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-sky-200 transition-colors hover:text-white"
          >
            <Rss className="h-3.5 w-3.5 text-amber-300" />
            <span>RSSフィード</span>
          </a>
          <button
            type="button"
            onClick={onOpenLegal}
            className="font-semibold text-sky-200 transition-colors hover:text-white hover:underline"
          >
            運営者情報・免責事項・PR表記
          </button>
        </div>
      </div>
    </footer>
  );
};
