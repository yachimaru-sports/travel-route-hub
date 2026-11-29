import React from 'react';
import { Compass, HelpCircle, Monitor, RefreshCw, Smartphone, Tag } from 'lucide-react';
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

  // スマホ専用モード時は下部ボトムナビでタブ切替するため、スリムな1段ダークガラスヘッダーを表示
  if (!isPcView) {
    return (
      <header className="sticky top-0 z-30 border-b border-white/15 bg-[#071830]/95 text-white shadow-[0_8px_28px_rgba(4,12,28,0.42)] backdrop-blur-xl">
        <div className="flex items-center justify-between gap-2 px-3 py-2.5">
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
              <span className="block truncate whitespace-nowrap text-[10px] font-medium text-sky-200/90">
                国内の移動比較とセール通知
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
            <AccessCounter variant="compact" />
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
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-30 border-b border-white/15 bg-[#071830]/95 text-white shadow-[0_8px_28px_rgba(4,12,28,0.42)] backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:gap-2 xl:gap-3">
        {/* ブランドロゴ */}
        <div className="flex shrink-0 items-center justify-between gap-2">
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
              <span className="block truncate whitespace-nowrap text-[11px] font-medium tracking-wide text-sky-200/90 xl:text-xs">
                国内の移動比較とセール自動通知
              </span>
            </div>
          </button>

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
            <AccessCounter variant="compact" />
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

        {/* 更新ステータス & カウンター & スマホ切替 & ヘルプ */}
        <div className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap lg:flex xl:gap-2">
          <button
            type="button"
            onClick={onManualRefresh}
            title="クリックして最新データへ更新"
            className="hidden shrink-0 items-center gap-1.5 rounded-lg px-2 py-1 text-right transition-colors hover:bg-white/10 xl:flex"
          >
            <div>
              <span className="inline-flex items-center justify-end gap-1 whitespace-nowrap text-[10px] font-semibold uppercase tracking-wider text-sky-200/85">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                自動巡回
              </span>
              <span className="tabular-nums block whitespace-nowrap text-xs font-semibold text-white">
                {lastSyncedJst}
              </span>
            </div>
            <RefreshCw className="h-3.5 w-3.5 text-emerald-300" />
          </button>

          <AccessCounter variant="compact" />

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
