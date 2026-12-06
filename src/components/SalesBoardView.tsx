import React, { useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  Bus,
  CalendarPlus,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Hotel,
  Plane,
  Rss,
  Sparkles,
  Star,
  Tag,
  Train,
} from 'lucide-react';
import { AirlineId, SaleCategory, SaleStatus, TravelSale } from '../types';
import {
  CARRIER_META,
  formatSaleDateRange,
  getSaleStatus,
} from '../utils/salesStatus';
import { formatYen } from '../utils/transportCalculator';
import { getHotelSearchUrlForKeyword } from '../utils/affiliateLinks';
import {
  GOOGLE_CALENDAR_ADD_BY_URL,
  getSalesCalendarFeedUrls,
} from '../utils/calendar';
import { loadSavedSaleIds, saveSaleIds } from '../utils/storage';
import { CalendarAddButton } from './CalendarAddButton';
import { HeroBackdrop } from './HeroBackdrop';

interface SalesBoardViewProps {
  sales: TravelSale[];
  defaultHubFilter?: string;
}

type StatusFilter = 'all' | 'live' | 'upcoming' | 'saved';
type CategoryFilter = 'all' | SaleCategory;

const BASE_HUB_CHIPS = ['すべて', '東京', '大阪', '広島', '福岡', '名古屋', '札幌', '那覇', '仙台'];
const NEW_BADGE_WINDOW_MS = 48 * 60 * 60 * 1000;

function getCountdownParts(targetIso: string | null, nowMs: number) {
  if (!targetIso) return null;
  const diff = new Date(targetIso).getTime() - nowMs;
  if (Number.isNaN(diff) || diff <= 0) return null;
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return {
    days,
    hh: String(hours).padStart(2, '0'),
    mm: String(mins).padStart(2, '0'),
    ss: String(secs).padStart(2, '0'),
  };
}

function getSaleProgressPercent(startIso: string | null, endIso: string | null, nowMs: number): number | null {
  if (!startIso || !endIso) return null;
  const s = new Date(startIso).getTime();
  const e = new Date(endIso).getTime();
  if (Number.isNaN(s) || Number.isNaN(e) || e <= s) return null;
  if (nowMs <= s) return 0;
  if (nowMs >= e) return 100;
  return Math.min(100, Math.max(4, Math.round(((e - nowMs) / (e - s)) * 100)));
}

/** 開催中セール用の「終了2時間前（または30分前）」リマインド開始日時を算出 */
function getEndReminderStartIso(saleEndIso: string | null, nowMs: number): string | null {
  if (!saleEndIso) return null;
  const endMs = new Date(saleEndIso).getTime();
  if (Number.isNaN(endMs) || endMs <= nowMs) return null;
  const twoHoursBefore = endMs - 2 * 60 * 60 * 1000;
  if (twoHoursBefore > nowMs) {
    return new Date(twoHoursBefore).toISOString();
  }
  const thirtyMinsBefore = endMs - 30 * 60 * 1000;
  if (thirtyMinsBefore > nowMs) {
    return new Date(thirtyMinsBefore).toISOString();
  }
  return null;
}

/** 48時間以内に検証・追加された自動巡回セールかどうか（定期固定枠は除外） */
function isNewDiscoveredSale(sale: TravelSale, nowMs: number): boolean {
  if (sale.sourceType === 'regular_rule' || !sale.verifiedAt) return false;
  const verifiedMs = new Date(sale.verifiedAt).getTime();
  if (Number.isNaN(verifiedMs)) return false;
  const ageMs = nowMs - verifiedMs;
  return ageMs >= 0 && ageMs <= NEW_BADGE_WINDOW_MS;
}

export const SalesBoardView: React.FC<SalesBoardViewProps> = ({ sales, defaultHubFilter = 'すべて' }) => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const normalizedDefaultHub = defaultHubFilter.trim() || 'すべて';

  const hubChips = useMemo(() => {
    if (normalizedDefaultHub === 'すべて' || BASE_HUB_CHIPS.includes(normalizedDefaultHub)) {
      return BASE_HUB_CHIPS;
    }
    return ['すべて', normalizedDefaultHub, ...BASE_HUB_CHIPS.slice(1)];
  }, [normalizedDefaultHub]);

  const [hubFilter, setHubFilter] = useState<string>(normalizedDefaultHub);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [carrierFilter, setCarrierFilter] = useState<AirlineId | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [savedIds, setSavedIds] = useState<string[]>(() => loadSavedSaleIds());
  const [copiedFeedUrl, setCopiedFeedUrl] = useState(false);

  const feedUrls = useMemo(() => getSalesCalendarFeedUrls(), []);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const savedIdSet = useMemo(() => new Set(savedIds), [savedIds]);

  const toggleSaveSale = (saleId: string) => {
    setSavedIds((prev) => {
      const exists = prev.includes(saleId);
      const next = exists ? prev.filter((id) => id !== saleId) : [saleId, ...prev];
      saveSaleIds(next);
      return next;
    });
  };

  const handleCopyFeedUrl = async () => {
    try {
      await navigator.clipboard.writeText(feedUrls.httpUrl);
      setCopiedFeedUrl(true);
      window.setTimeout(() => setCopiedFeedUrl(false), 3000);
    } catch {
      // ignore
    }
  };

  const enriched = useMemo(() => {
    return sales
      .map((sale) => ({ sale, status: getSaleStatus(sale, nowMs) }))
      .filter(({ status }) => status !== 'ended')
      .sort((a, b) => {
        const order: Record<SaleStatus, number> = { live: 0, upcoming: 1, regular: 2, ended: 3 };
        if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
        const aTime = a.status === 'live' ? a.sale.saleEnd : a.sale.saleStart;
        const bTime = b.status === 'live' ? b.sale.saleEnd : b.sale.saleStart;
        return (aTime ? new Date(aTime).getTime() : 9e15) - (bTime ? new Date(bTime).getTime() : 9e15);
      });
  }, [sales, nowMs]);

  const savedEnrichedCount = useMemo(
    () => enriched.filter(({ sale }) => savedIdSet.has(sale.id)).length,
    [enriched, savedIdSet]
  );

  const filtered = useMemo(() => {
    const list = enriched.filter(({ sale, status }) => {
      if (categoryFilter !== 'all' && sale.category !== categoryFilter) return false;
      if (statusFilter === 'live' && status !== 'live' && status !== 'regular') return false;
      if (statusFilter === 'upcoming' && status !== 'upcoming') return false;
      if (statusFilter === 'saved' && !savedIdSet.has(sale.id)) return false;
      if (carrierFilter !== 'all' && sale.carrier !== carrierFilter) return false;
      if (hubFilter !== 'すべて') {
        const hasHub =
          sale.departureHubs.includes('全国') ||
          sale.departureHubs.some((h) => h.includes(hubFilter) || hubFilter.includes(h)) ||
          sale.featuredRoutes.some(
            (r) => r.from.includes(hubFilter) || r.to.includes(hubFilter)
          );
        if (!hasHub) return false;
      }
      return true;
    });

    if (hubFilter !== 'すべて') {
      list.sort((a, b) => {
        const aDirect =
          a.sale.departureHubs.some((h) => h.includes(hubFilter) || hubFilter.includes(h)) ||
          a.sale.featuredRoutes.some((r) => r.from.includes(hubFilter) || r.to.includes(hubFilter));
        const bDirect =
          b.sale.departureHubs.some((h) => h.includes(hubFilter) || hubFilter.includes(h)) ||
          b.sale.featuredRoutes.some((r) => r.from.includes(hubFilter) || r.to.includes(hubFilter));
        if (aDirect !== bDirect) return aDirect ? -1 : 1;
        return 0;
      });
    }
    return list;
  }, [enriched, categoryFilter, statusFilter, carrierFilter, hubFilter, savedIdSet]);

  const availableCarriers = useMemo(() => {
    const set = new Set<AirlineId>();
    for (const item of enriched) {
      if (categoryFilter === 'all' || item.sale.category === categoryFilter) {
        set.add(item.sale.carrier);
      }
    }
    return Array.from(set);
  }, [enriched, categoryFilter]);

  return (
    <div>
      {/* 空港マジックアワー全画面背景に透過するシームレス・ヒーロー見出し帯 */}
      <section className="relative overflow-hidden pb-10 pt-4 text-white sm:pt-5">
        <HeroBackdrop watermarkText="EARLY SALE TRACKER" />
        <div className="relative z-10 mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-4 px-4 sm:px-6">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#071A33]/55 px-2.5 py-0.5 text-xs font-bold text-sky-100 ring-1 ring-white/25 backdrop-blur-md">
              <Tag className="h-3.5 w-3.5" />
              <span>毎日4回 自動巡回アップデート</span>
            </div>
            <h1 className="mt-1.5 text-xl font-extrabold tracking-tight text-white drop-shadow-[0_2px_10px_rgba(4,14,30,0.55)] sm:text-2xl">
              早期割引セール・自動通知
            </h1>
            <p className="mt-1 max-w-3xl text-xs text-sky-100/95 drop-shadow-[0_1px_6px_rgba(4,14,30,0.45)] sm:text-sm">
              国内航空券10社・新幹線早特・高速バスのセール情報を1日4回自動巡回。カレンダーを1回購読すれば、新着セールが公式ページURL付きで自動登録されます。
            </p>
          </div>
        </div>
      </section>

      <div className="relative z-20 mx-auto -mt-6 max-w-6xl space-y-3 px-4 pb-4 sm:px-6">
        {/* セール自動同期カレンダー購読パネル */}
        <section className="surface-card border-teal-200/80 p-3.5 sm:p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-extrabold text-[#0F766E] ring-1 ring-teal-200">
                <BellRing className="h-3.5 w-3.5" />
                <span>無料・1回設定するだけ</span>
              </div>
              <h2 className="mt-1.5 text-base font-extrabold text-slate-900">
                新着セールを自動でカレンダー登録
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">
                新しいセール案内が出たタイミングで、開始日時・10分前アラーム・公式セールページURLが自動でカレンダーに反映されます。
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {feedUrls.isLocalhost ? (
                <a
                  href={feedUrls.httpUrl}
                  download="sales-calendar.ics"
                  title="本番公開（HTTPS）環境ではwebcal://で自動同期購読ができます"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#115E59]"
                >
                  <CalendarPlus className="h-4 w-4" />
                  <span>iPhone / Mac 用 .ics を取得</span>
                </a>
              ) : (
                <a
                  href={feedUrls.webcalUrl}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#115E59]"
                >
                  <CalendarPlus className="h-4 w-4" />
                  <span>iPhone / Mac カレンダーに自動同期</span>
                </a>
              )}

              <button
                type="button"
                onClick={handleCopyFeedUrl}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2.5 text-sm font-bold transition-colors ${
                  copiedFeedUrl
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                    : 'border-slate-200 bg-white text-slate-800 shadow-sm hover:border-[#0062E3] hover:text-[#0062E3]'
                }`}
              >
                {copiedFeedUrl ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-600" />
                    <span>URLをコピーしました！</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 text-[#0062E3]" />
                    <span>Googleカレンダー購読URLをコピー</span>
                  </>
                )}
              </button>

              <a
                href="./rss.xml"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-bold text-slate-700 transition-colors hover:border-amber-300 hover:bg-amber-50/70 hover:text-amber-900"
              >
                <Rss className="h-4 w-4 text-amber-600" />
                <span>RSS購読</span>
              </a>
            </div>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>
                Googleカレンダーは「URLで追加」に貼り付けるだけで自動同期されます。
              </span>
              <a
                href={GOOGLE_CALENDAR_ADD_BY_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-extrabold text-[#0062E3] hover:underline"
              >
                <span>Googleカレンダーの設定画面を開く</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
            <span className="text-xs text-slate-500">
              ※カレンダー側の仕様上、新着検知の自動反映には数時間〜最大24時間ほどかかる場合があります。今すぐ確実に入れたいセールは下の各カードから即時登録できます。
            </span>
          </div>
        </section>

        {/* フローティング・フィルターカード */}
        <section className="surface-card p-3 sm:p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {/* カテゴリ切替 */}
              <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1">
                {(
                  [
                    { id: 'all', label: '全交通', icon: null },
                    { id: 'flight', label: '飛行機', icon: <Plane className="h-3.5 w-3.5" /> },
                    { id: 'shinkansen', label: '新幹線', icon: <Train className="h-3.5 w-3.5" /> },
                    { id: 'bus', label: '高速バス', icon: <Bus className="h-3.5 w-3.5" /> },
                  ] as { id: CategoryFilter; label: string; icon: React.ReactNode }[]
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setCategoryFilter(cat.id);
                      setCarrierFilter('all');
                    }}
                    className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition-all sm:text-sm ${
                      categoryFilter === cat.id
                        ? 'bg-[#0B2545] text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {cat.icon}
                    <span>{cat.label}</span>
                  </button>
                ))}
              </div>

              {/* ステータス切替 */}
              <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1">
                {(
                  [
                    { id: 'all', label: `すべて (${enriched.length})` },
                    {
                      id: 'live',
                      label: `実施中 (${enriched.filter((x) => x.status === 'live' || x.status === 'regular').length})`,
                    },
                    {
                      id: 'upcoming',
                      label: `開始予定 (${enriched.filter((x) => x.status === 'upcoming').length})`,
                    },
                    {
                      id: 'saved',
                      label: `★保存済み (${savedEnrichedCount})`,
                    },
                  ] as { id: StatusFilter; label: string }[]
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setStatusFilter(s.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-all sm:text-sm ${
                      statusFilter === s.id
                        ? 'bg-white text-[#0B2545] shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <select
              aria-label="会社・ブランドで絞り込み"
              value={carrierFilter}
              onChange={(e) => setCarrierFilter(e.target.value as AirlineId | 'all')}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-900 outline-none focus:border-[#0062E3] sm:text-sm"
            >
              <option value="all">すべての会社・ブランド</option>
              {availableCarriers.map((c) => (
                <option key={c} value={c}>
                  {CARRIER_META[c]?.short || c}
                </option>
              ))}
            </select>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5">
            <span className="mr-1 text-xs font-bold text-slate-600">出発拠点</span>
            {hubChips.map((hub) => (
              <button
                key={hub}
                type="button"
                onClick={() => setHubFilter(hub)}
                className={`rounded-full px-3 py-1 text-xs font-bold transition-colors ${
                  hubFilter === hub
                    ? 'bg-[#0062E3] text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {hub}
              </button>
            ))}
          </div>
        </section>

        {/* セールカード一覧 */}
        {filtered.length === 0 ? (
          <div className="surface-card p-10 text-center text-sm font-medium text-slate-600">
            {statusFilter === 'saved'
              ? '★保存されたセールがありません。気になるセールカードの右上「★ 保存」を押すとここでまとめて見返せます。'
              : '指定された条件に合う早期割引・セール情報がありません。出発拠点やカテゴリを「すべて」に戻してください。'}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {filtered.map(({ sale, status }) => {
              const meta = CARRIER_META[sale.carrier];
              const isLive = status === 'live';
              const isUpcoming = status === 'upcoming';
              const isRegular = status === 'regular';
              const isNew = isNewDiscoveredSale(sale, nowMs);
              const isSaved = savedIdSet.has(sale.id);

              const countdownTarget = isLive ? sale.saleEnd : isUpcoming ? sale.saleStart : null;
              const cd = getCountdownParts(countdownTarget, nowMs);
              const remainPct = isLive
                ? getSaleProgressPercent(sale.saleStart, sale.saleEnd, nowMs)
                : null;
              const firstHotelTarget = sale.featuredRoutes[0]?.to || '東京';
              const endReminderIso = isLive ? getEndReminderStartIso(sale.saleEnd, nowMs) : null;

              const headerBar =
                sale.category === 'shinkansen'
                  ? 'bg-gradient-to-r from-[#0F766E] to-[#115E59]'
                  : sale.category === 'bus'
                  ? 'bg-gradient-to-r from-[#4338CA] to-[#3730A3]'
                  : isLive
                  ? 'bg-gradient-to-r from-rose-600 to-rose-500'
                  : 'bg-gradient-to-r from-[#0284C7] to-[#0369A1]';

              const borderCls =
                sale.category === 'shinkansen'
                  ? 'border-teal-300/80 hover:border-teal-400'
                  : sale.category === 'bus'
                  ? 'border-indigo-300/80 hover:border-indigo-400'
                  : isLive
                  ? 'border-rose-300/80 hover:border-rose-400'
                  : 'border-sky-300/80 hover:border-sky-400';

              const eventDescription = [
                `公式セールページ: ${sale.officialUrl}`,
                `対象期間: ${sale.travelPeriod}`,
                sale.minPriceYen ? `最安目安: ${formatYen(sale.minPriceYen)}〜` : '',
                sale.summary,
              ]
                .filter(Boolean)
                .join('\n');

              return (
                <article
                  key={sale.id}
                  className={`surface-glass-card flex flex-col justify-between rounded-2xl border transition-all duration-200 hover:-translate-y-0.5 ${borderCls}`}
                >
                  <div>
                    {/* 明確なカラーヘッダー帯 */}
                    <div
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-t-[15px] px-4 py-2 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] ${headerBar}`}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-lg bg-white px-2.5 py-0.5 text-xs font-extrabold text-slate-900 shadow-sm">
                          {meta?.short || sale.carrierName}
                        </span>
                        {isNew && (
                          <span className="inline-flex items-center rounded-full bg-amber-300 px-2 py-0.5 text-[11px] font-black tracking-wide text-slate-900 shadow-sm">
                            NEW
                          </span>
                        )}
                        {isLive && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-bold text-white ring-1 ring-white/30">
                            <span className="h-1.5 w-1.5 rounded-full bg-white" />
                            開催中
                          </span>
                        )}
                        {isUpcoming && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-bold text-white ring-1 ring-white/30">
                            <Sparkles className="h-3 w-3" />
                            まもなく開始
                          </span>
                        )}
                        {isRegular && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-bold text-white ring-1 ring-white/30">
                            通年早割・定番
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="hidden text-xs font-semibold text-white/90 sm:inline">
                          {sale.carrierName}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleSaveSale(sale.id)}
                          aria-pressed={isSaved}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                            isSaved
                              ? 'bg-amber-300 text-slate-900 shadow-sm'
                              : 'bg-white/15 text-white hover:bg-white/25'
                          }`}
                        >
                          <Star
                            className={`h-3.5 w-3.5 ${
                              isSaved ? 'fill-slate-900 text-slate-900' : 'text-amber-200'
                            }`}
                          />
                          <span>{isSaved ? '保存済' : '保存'}</span>
                        </button>
                      </div>
                    </div>

                    {/* 販売残り時間インジケーター */}
                    {remainPct !== null && (
                      <div className="h-1.5 w-full bg-rose-100">
                        <div
                          className="h-full bg-rose-600 transition-all duration-500"
                          style={{ width: `${remainPct}%` }}
                        />
                      </div>
                    )}

                    {/* 本文 */}
                    <div className="p-3.5 sm:p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h2 className="flex-1 text-base font-extrabold leading-snug text-slate-900">
                          {sale.title}
                        </h2>

                        {cd && (
                          <div className="flex shrink-0 items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs text-white shadow-sm">
                            <Clock className="h-3.5 w-3.5 text-sky-300" />
                            <span className="font-medium text-slate-300">
                              {isLive ? '終了まで' : '開始まで'}
                            </span>
                            <div className="tabular-nums flex items-center gap-0.5 font-extrabold text-white">
                              {cd.days > 0 && (
                                <span className="rounded bg-white/15 px-1.5 py-0.5">
                                  {cd.days}日
                                </span>
                              )}
                              <span className="rounded bg-white/15 px-1.5 py-0.5">{cd.hh}</span>
                              <span className="text-slate-400">:</span>
                              <span className="rounded bg-white/15 px-1.5 py-0.5">{cd.mm}</span>
                              <span className="text-slate-400">:</span>
                              <span className="rounded bg-white/15 px-1.5 py-0.5">{cd.ss}</span>
                            </div>
                          </div>
                        )}
                      </div>

                      <p className="mt-1.5 text-xs leading-relaxed text-slate-600 sm:text-sm">
                        {sale.summary}
                      </p>

                      <div className="mt-2.5 flex flex-wrap items-baseline gap-x-4 gap-y-1 border-t border-slate-100 pt-2">
                        {sale.minPriceYen && (
                          <div>
                            <span className="text-xs font-bold text-slate-500">最安目安 </span>
                            <span className="tabular-nums text-xl font-black text-slate-900">
                              {formatYen(sale.minPriceYen)}〜
                            </span>
                          </div>
                        )}
                        <div className="tabular-nums text-xs font-semibold text-slate-700">
                          <span className="text-slate-400">販売: </span>
                          {sale.saleStart || sale.saleEnd
                            ? formatSaleDateRange(sale.saleStart, sale.saleEnd)
                            : '乗車1ヶ月前 10:00〜'}
                        </div>
                        <div className="text-xs font-semibold text-slate-700">
                          <span className="text-slate-400">対象: </span>
                          {sale.travelPeriod}
                        </div>
                      </div>

                      {sale.featuredRoutes.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {sale.featuredRoutes.slice(0, 4).map((r, idx) => (
                            <span
                              key={idx}
                              className="tabular-nums rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-semibold text-slate-800"
                            >
                              {r.from} → {r.to}
                              {r.priceYen ? ` ${formatYen(r.priceYen)}〜` : ''}
                            </span>
                          ))}
                        </div>
                      )}

                      {sale.notes && (
                        <p className="mt-1.5 text-xs text-slate-600">※ {sale.notes}</p>
                      )}
                    </div>
                  </div>

                  {/* アクションフッター */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-b-[15px] border-t border-slate-100 bg-slate-50/80 px-4 py-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={sale.officialUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#0062E3] px-4 py-2 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#0048A5]"
                      >
                        <span>公式セールページ</span>
                        <ExternalLink className="h-4 w-4" />
                      </a>
                      <a
                        href={getHotelSearchUrlForKeyword(firstHotelTarget)}
                        target="_blank"
                        rel="noopener noreferrer sponsored"
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-bold text-slate-700 transition-colors hover:border-[#0062E3] hover:text-[#0062E3]"
                      >
                        <Hotel className="h-4 w-4 text-[#0062E3]" />
                        <span>{firstHotelTarget}の宿 (PR)</span>
                      </a>
                    </div>

                    {isUpcoming && sale.saleStart && (
                      <CalendarAddButton
                        compact
                        placement="up"
                        label="開始10分前通知"
                        filename={`sale-${sale.id}.ics`}
                        event={{
                          title: `【セール開始】${sale.carrierName} ${sale.title}`,
                          startIso: sale.saleStart,
                          durationMinutes: 30,
                          alarmMinutesBefore: 10,
                          url: sale.officialUrl,
                          location: sale.officialUrl,
                          description: eventDescription,
                        }}
                      />
                    )}

                    {isLive && endReminderIso && (
                      <CalendarAddButton
                        compact
                        placement="up"
                        label="終了前リマインド"
                        filename={`sale-end-${sale.id}.ics`}
                        event={{
                          title: `【まもなく終了】${sale.carrierName} ${sale.title}`,
                          startIso: endReminderIso,
                          durationMinutes: 20,
                          alarmMinutesBefore: 10,
                          url: sale.officialUrl,
                          location: sale.officialUrl,
                          description: `終了時刻: ${formatSaleDateRange(sale.saleStart, sale.saleEnd)}\n${eventDescription}`,
                        }}
                      />
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
