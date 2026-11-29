import React from 'react';
import { Compass, HelpCircle, Tag } from 'lucide-react';
import { AppTab } from '../utils/urlSync';
import { AccessCounter } from './AccessCounter';

interface HeaderProps {
  activeTab: AppTab;
  onChangeTab: (tab: AppTab) => void;
  liveSalesCount: number;
  lastSyncedJst: string;
  onOpenHelp: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onChangeTab,
  liveSalesCount,
  lastSyncedJst,
  onOpenHelp,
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

  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0B2545]/95 text-white backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        {/* ブランドロゴ */}
        <div className="flex shrink-0 items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onChangeTab('planner')}
            className="group flex min-w-0 items-center gap-2.5 text-left sm:gap-3"
          >
            <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0284C7] to-[#0062E3] text-white shadow-md ring-1 ring-white/25 transition-transform group-hover:scale-[1.03] sm:h-10 sm:w-10">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="h-5 w-5"
                aria-hidden="true"
              >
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
              <span className="block truncate whitespace-nowrap text-base font-extrabold tracking-tight text-white sm:text-lg">
                TRAVEL ROUTE HUB
              </span>
              <span className="block truncate whitespace-nowrap text-[11px] font-medium tracking-wide text-sky-200/90 sm:text-xs">
                国内の移動比較とセール自動通知
              </span>
            </div>
          </button>

          <div className="flex shrink-0 items-center gap-1.5 lg:hidden">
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
                className={`flex flex-1 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-bold transition-all sm:flex-initial sm:px-3.5 sm:text-sm ${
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
                      active
                        ? 'bg-rose-600 text-white'
                        : 'bg-rose-500 text-white'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* 更新ステータス & カウンター & ヘルプ */}
        <div className="hidden shrink-0 items-center gap-2.5 whitespace-nowrap lg:flex">
          <div className="hidden shrink-0 text-right xl:block">
            <span className="inline-flex items-center justify-end gap-1 whitespace-nowrap text-[11px] font-semibold uppercase tracking-wider text-sky-200/85">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              自動巡回
            </span>
            <span className="tabular-nums block whitespace-nowrap text-xs font-semibold text-white">
              {lastSyncedJst}
            </span>
          </div>
          <AccessCounter variant="compact" />
          <button
            type="button"
            onClick={onOpenHelp}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-white/20 sm:text-sm"
          >
            <HelpCircle className="h-4 w-4 shrink-0 text-sky-200" />
            <span>使い方</span>
          </button>
        </div>
      </div>
    </header>
  );
};
