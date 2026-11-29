import React from 'react';
import { Flag, X } from 'lucide-react';
import { formatJpDateWithWeekday } from '../utils/releaseDateCalculator';

interface EventContextBannerProps {
  eventName: string;
  toCityName: string;
  departDate: string;
  onClear: () => void;
}

export const EventContextBanner: React.FC<EventContextBannerProps> = ({
  eventName,
  toCityName,
  departDate,
  onClear,
}) => {
  return (
    <div className="border-b border-white/10 bg-[#081C36] text-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-sm sm:px-6">
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#0062E3] text-white shadow-sm">
            <Flag className="h-3.5 w-3.5" />
          </span>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs sm:text-sm">
            <span className="rounded bg-sky-400/20 px-2 py-0.5 text-[11px] font-bold text-sky-200">
              大会・イベント遠征モード
            </span>
            <strong className="font-bold text-white">{eventName}</strong>
            <span className="text-sky-300/60">·</span>
            <span className="text-sky-100">目的地: {toCityName}</span>
            <span className="text-sky-300/60">·</span>
            <span className="tabular-nums text-sky-100">
              {formatJpDateWithWeekday(departDate)}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onClear}
          className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 text-xs font-medium text-sky-100 transition-colors hover:bg-white/20"
        >
          <X className="h-3.5 w-3.5" />
          <span>連携をクリア</span>
        </button>
      </div>
    </div>
  );
};
