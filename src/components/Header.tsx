import React from 'react';
import { Clock, Compass, HelpCircle, Monitor, RefreshCw, Smartphone, Tag } from 'lucide-react';
import { AppTab } from '../utils/urlSync';
import { AccessCounter } from './AccessCounter';

interface HeaderProps {
  activeTab: AppTab;
  onChangeTab: (tab: AppTab) => void;
  liveSalesCount: number;
  lastSyncedJst: string;
  onOpenHelp: () => void;
  isPcView: boolean;
  onToggleDisplayMode: () => void;
  onManualRefresh: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onChangeTab,
  liveSalesCount,
  lastSyncedJst,
  onOpenHelp,
  isPcView,
  onToggleDisplayMode,
  onManualRefresh,
}) => {
  const isEmbedded = (() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  })();

  const navItems: {
    id: AppTab;
    label: string;
    mobileLabel?: string;
    icon: React.ReactNode;
    badge?: number;
  }[] = [
    {
      id: 'planner',
      label: '移動比較・予約開始',
      icon: <Compass className="h-4 w-4 shrink-0" />,
    },
    {
      id: 'sales',
      label: '早期割引セール・自動通知',
      mobileLabel: '早期割引セール',
      icon: <Tag className="h-4 w-4 shrink-0" />,
      badge: liveSalesCount > 0 ? liveSalesCount : undefined,
    },
  ];

  const formattedLastUpdated = lastSyncedJst.replace(/-/g, '.').replace(/\s*JST$/i, '');

  // スマホ専用モード時は下部ボトムナビでタブ切替するため、スリムなダークガラスヘッダーを表示
  if (!isPcView) {
    return (
      <header className="sticky top-0 z-30 border-b border-white/15 bg-[#071830]/95 text-white shadow-[0_8px_28px_rgba(4,12,28,0.42)] backdrop-blur-xl">
        <div className="flex flex-col gap-1.5 px-3 py-2">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onChangeTab('planner')}
              className="group flex min-w-0 items-center gap-2 text-left"
            >
              <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#0284C7] to-[#0062E3] text-white shadow-md ring-1 ring-white/25">
                <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" aria-hidden="true">
                  <path
                    d="M4 17C7.5 17 8.5 7 13 7C16 7 16.5 11.5 20 11.5"
                    stroke="#FFFFFF"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                  <circle cx="4.5" cy="17" r="2.2" fill="#BAE6FD" />
                  <circle cx="19.5" cy="11.5" r="2.2" fill="#FFFFFF" />
                </svg>
              </span>
              <div className="min-w-0">
                <span className="block truncate whitespace-nowrap text-sm font-extrabold tracking-tight text-white">
                  TRAVEL ROUTE HUB
                </span>
                <span className="block text-[9.5px] font-medium leading-tight text-sky-200/90">
                  ※ルート・料金は参考目安です（要・公式確認）
                </span>
              </div>
            </button>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={onToggleDisplayMode}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] font-bold text-slate-200 transition-colors hover:bg-slate-800"
                aria-label="PC用画面に切り替え"
                title="PC用画面に切り替え"
              >
                <Monitor className="h-3 w-3 shrink-0 text-amber-400" />
                <span>PC版</span>
              </button>
              {!isEmbedded && <AccessCounter variant="compact" />}
              <button
                type="button"
                onClick={onOpenHelp}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-sky-100 hover:bg-white/20"
                aria-label="使い方"
              >
                <HelpCircle className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* スマホ2段目：アウトドアHPと同じ更新日時バッジ */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onManualRefresh}
              className="inline-flex items-center gap-1.5 rounded border border-emerald-500/50 bg-emerald-950/70 px-2 py-0.5 text-[10px] font-bold leading-none text-emerald-300 shadow-xs transition-colors hover:bg-emerald-900/70 cursor-pointer"
              title="タップして最新情報へ強制更新"
            >
              <span className="relative flex h-1.5 w-1.5 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400"></span>
              </span>
              <Clock className="h-2.5 w-2.5 shrink-0 text-emerald-400" />
              <span className="text-slate-300">最新情報:</span>
              <span className="font-mono font-black text-white">{formattedLastUpdated}</span>
              <RefreshCw className="h-2.5 w-2.5 shrink-0 text-emerald-300" />
            </button>
          </div>
        </div>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-30 border-b border-white/15 bg-[#071830]/95 text-white shadow-[0_8px_28px_rgba(4,12,28,0.42)] backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:gap-2 xl:gap-3">
        {/* ブランドロゴ ＋ 目安説明文 ＋ 更新日時 */}
        <div className="flex shrink-0 items-start justify-between gap-2">
          <div className="flex min-w-0 flex-col">
            <button
              type="button"
              onClick={() => onChangeTab('planner')}
              className="group flex min-w-0 items-center gap-2.5 text-left"
            >
              <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0284C7] to-[#0062E3] text-white shadow-md ring-1 ring-white/25 transition-transform group-hover:scale-[1.03] xl:h-10 xl:w-10">
                <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
                  <path
                    d="M4 17C7.5 17 8.5 7 13 7C16 7 16.5 11.5 20 11.5"
                    stroke="#FFFFFF"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                  <circle cx="4.5" cy="17" r="2.2" fill="#BAE6FD" />
                  <circle cx="19.5" cy="11.5" r="2.2" fill="#FFFFFF" />
                </svg>
              </span>
              <div className="min-w-0">
                <span className="block truncate whitespace-nowrap text-base font-extrabold tracking-tight text-white xl:text-lg">
                  TRAVEL ROUTE HUB
                </span>
                <span className="block max-w-[320px] text-[10px] font-medium leading-snug text-sky-200/90 xl:max-w-[360px] xl:text-[11px]">
                  ※ルート・料金は概算の参考目安です。最終的な時刻・金額は各予約サイトにてご確認ください。
                </span>
              </div>
            </button>

            {/* ルートハブの下：アウトドアHPと同じ更新日時バッジ */}
            <div className="mt-1.5 flex items-center gap-1.5">
              <button
                type="button"
                onClick={onManualRefresh}
                className="flex items-center gap-1.5 rounded border border-emerald-500/50 bg-emerald-950/70 px-2 py-0.5 text-[10px] font-bold leading-none text-emerald-300 whitespace-nowrap shadow-xs transition-colors hover:bg-emerald-900/70 cursor-pointer sm:text-[11px]"
                title="タップして最新情報へ強制更新"
              >
                <span className="relative flex h-2 w-2 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400"></span>
                </span>
                <Clock className="h-2.5 w-2.5 shrink-0 text-emerald-400" />
                <span className="text-slate-300">最新情報:</span>
                <span className="font-mono font-black text-white">{formattedLastUpdated}</span>
                <RefreshCw className="h-2.5 w-2.5 shrink-0 text-emerald-300" />
              </button>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 lg:hidden">
            <button
              type="button"
              onClick={onToggleDisplayMode}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-bold text-slate-200 hover:bg-slate-800"
              aria-label="スマホ専用画面に切り替え"
            >
              <Smartphone className="h-3.5 w-3.5 text-teal-400" />
              <span>スマホ版</span>
            </button>
            {!isEmbedded && <AccessCounter variant="compact" />}
            <button
              type="button"
              onClick={onOpenHelp}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-sky-100 hover:bg-white/20"
              aria-label="使い方"
            >
              <HelpCircle className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* セグメントナビゲーション */}
        <nav
          aria-label="メインナビゲーション"
          className="flex w-full shrink-0 items-center gap-1 rounded-xl bg-white/10 p-1 ring-1 ring-white/15 sm:w-auto"
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeTab(item.id)}
                className={`flex flex-1 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-bold transition-all sm:flex-initial sm:px-3 lg:px-2.5 lg:text-xs xl:px-3 xl:text-sm ${
                  active
                    ? 'bg-white text-[#0B2545] shadow-md'
                    : 'text-sky-100/90 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className={active ? 'text-[#0062E3]' : 'text-sky-300'}>{item.icon}</span>
                {item.mobileLabel ? (
                  <>
                    <span className="whitespace-nowrap sm:hidden">{item.mobileLabel}</span>
                    <span className="hidden whitespace-nowrap sm:inline">{item.label}</span>
                  </>
                ) : (
                  <span className="whitespace-nowrap">{item.label}</span>
                )}
                {item.badge !== undefined && (
                  <span
                    className={`tabular-nums inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-bold sm:px-2 sm:text-xs ${
                      active ? 'bg-rose-600 text-white' : 'bg-rose-500 text-white'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* カウンター & スマホ切替 & ヘルプ */}
        <div className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap lg:flex xl:gap-2">
          {!isEmbedded && <AccessCounter variant="compact" />}

          <button
            type="button"
            onClick={onToggleDisplayMode}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-slate-200 transition-colors hover:bg-slate-800"
            aria-label="スマホ専用画面に切り替え"
            title="スマホ専用画面に切り替え"
          >
            <Smartphone className="h-3.5 w-3.5 shrink-0 text-teal-400" />
            <span>スマホ版</span>
          </button>

          <button
            type="button"
            onClick={onOpenHelp}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-white/20 xl:gap-1.5 xl:px-3 xl:text-sm"
          >
            <HelpCircle className="h-4 w-4 shrink-0 text-sky-200" />
            <span>使い方</span>
          </button>
        </div>
      </div>
    </header>
  );
};
