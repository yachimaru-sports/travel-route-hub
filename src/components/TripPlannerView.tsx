import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  Award,
  Bus,
  CalendarClock,
  CalendarDays,
  Car,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  Home,
  Hotel,
  MapPin,
  Navigation,
  Plane,
  Settings2,
  Share2,
  Sparkles,
  Train,
  X,
  Zap,
} from 'lucide-react';
import {
  CarProfile,
  EtcDiscountMode,
  FuelType,
  PlacePoint,
  ResolvedRouteHubs,
  TransportEstimate,
  TransportMode,
  TravelSale,
  TripQuery,
  VehicleClass,
} from '../types';
import {
  formatCarProfileBadge,
  FUEL_TYPE_META,
  VEHICLE_CLASS_META,
} from '../utils/carProfile';
import { calcDistanceKm, selectActiveHubs } from '../utils/hubResolver';
import { lookupVenueFacilities, preloadRoadChunkForPlace } from '../utils/osrmLookup';
import {
  BOOKING_ADVICE_STYLE,
  calculateHubTransportEstimates,
  formatDuration,
  formatYen,
  getQuickLeadDateOptions,
} from '../utils/transportCalculator';
import {
  addDaysYmd,
  calculateReleaseDates,
  diffDaysYmd,
  formatJpDateWithWeekday,
  getTodayJstYmd,
  getUpcomingHolidayPeaks,
} from '../utils/releaseDateCalculator';
import { buildBushikakuBusUrl, getEnabledAffiliateLinks } from '../utils/affiliateLinks';
import {
  buildGoogleFlightsUrl,
  buildGoogleMapsDrivingUrl,
  buildRakutenBusAffiliateUrl,
  buildRakutenPackAffiliateUrl,
  buildYahooTransitBusUrl,
  buildYahooTransitRailUrl,
  DRIVEPLAZA_URL,
} from '../utils/deepSearchLinks';
import { buildShareUrl } from '../utils/urlSync';
import { CalendarAddButton } from './CalendarAddButton';
import { HeroBackdrop } from './HeroBackdrop';
import { PlaceAutocompleteInput } from './PlaceAutocompleteInput';

interface TripPlannerViewProps {
  sales: TravelSale[];
  query: TripQuery;
  onChangeQuery: (updater: (prev: TripQuery) => TripQuery) => void;
  homePlace: PlacePoint;
  onSaveHomePlace: (place: PlacePoint) => void;
  onOpenHomeModal: () => void;
  destinationHistory: PlacePoint[];
  onRecordDestination: (place: PlacePoint) => void;
  onRemoveDestinationHistory: (place: PlacePoint) => void;
  onClearDestinationHistory: () => void;
  carProfile: CarProfile;
  onOpenCarModal: () => void;
  onJumpToSales: () => void;
}

type SortOrder = 'standard' | 'cheapest' | 'fastest';
type ChartMetric = 'price' | 'duration';

const MODE_META: Record<
  TransportMode,
  {
    short: string;
    icon: React.ReactNode;
    whiteIcon: React.ReactNode;
    headerGrad: string;
    cardBorder: string;
    priceColor: string;
    summaryCard: string;
    barColor: string;
  }
> = {
  flight: {
    short: '飛行機',
    icon: <Plane className="h-4 w-4 text-[#0284C7]" />,
    whiteIcon: <Plane className="h-4 w-4 text-white" />,
    headerGrad: 'bg-gradient-to-r from-[#0284C7] to-[#0369A1]',
    cardBorder: 'border-sky-300/80 hover:border-sky-400',
    priceColor: 'text-[#0369A1]',
    summaryCard: 'border-l-4 border-l-[#0284C7] border-slate-200 bg-sky-50/70',
    barColor: 'bg-[#0284C7]',
  },
  shinkansen: {
    short: 'JR・新幹線',
    icon: <Train className="h-4 w-4 text-[#0F766E]" />,
    whiteIcon: <Train className="h-4 w-4 text-white" />,
    headerGrad: 'bg-gradient-to-r from-[#0F766E] to-[#115E59]',
    cardBorder: 'border-teal-300/80 hover:border-teal-400',
    priceColor: 'text-[#0F766E]',
    summaryCard: 'border-l-4 border-l-[#0F766E] border-slate-200 bg-teal-50/70',
    barColor: 'bg-[#0F766E]',
  },
  bus: {
    short: '高速バス',
    icon: <Bus className="h-4 w-4 text-[#4338CA]" />,
    whiteIcon: <Bus className="h-4 w-4 text-white" />,
    headerGrad: 'bg-gradient-to-r from-[#4338CA] to-[#3730A3]',
    cardBorder: 'border-indigo-300/80 hover:border-indigo-400',
    priceColor: 'text-[#4338CA]',
    summaryCard: 'border-l-4 border-l-[#4338CA] border-slate-200 bg-indigo-50/70',
    barColor: 'bg-[#4338CA]',
  },
  car: {
    short: '自家用車',
    icon: <Car className="h-4 w-4 text-[#D97706]" />,
    whiteIcon: <Car className="h-4 w-4 text-white" />,
    headerGrad: 'bg-gradient-to-r from-[#D97706] to-[#B45309]',
    cardBorder: 'border-amber-300/80 hover:border-amber-400',
    priceColor: 'text-[#B45309]',
    summaryCard: 'border-l-4 border-l-[#D97706] border-slate-200 bg-amber-50/70',
    barColor: 'bg-[#D97706]',
  },
};

export const TripPlannerView: React.FC<TripPlannerViewProps> = ({
  sales,
  query,
  onChangeQuery,
  homePlace,
  onSaveHomePlace,
  onOpenHomeModal,
  destinationHistory,
  onRecordDestination,
  onRemoveDestinationHistory,
  onClearDestinationHistory,
  carProfile,
  onOpenCarModal,
  onJumpToSales,
}) => {
  const [sortOrder, setSortOrder] = useState<SortOrder>('standard');
  const [chartMetric, setChartMetric] = useState<ChartMetric>('price');
  const [showCarSettings, setShowCarSettings] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [justSavedHome, setJustSavedHome] = useState(false);
  const [flightActualInput, setFlightActualInput] = useState<string>('');
  const [appliedActualFlightYen, setAppliedActualFlightYen] = useState<number | null>(null);
  const [isHubEditorOpen, setIsHubEditorOpen] = useState(false);
  const [showAllReleaseDates, setShowAllReleaseDates] = useState(false);

  const handleOpenStep2 = () => {
    setIsHubEditorOpen(true);
    requestAnimationFrame(() => {
      const el = document.getElementById('step2-hub-selector');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
  };

  const { fromPlace, toPlace } = query;

  // ルート・日程・人数・発着空港が変わったら入力済みの実価格を自動リセット
  useEffect(() => {
    setAppliedActualFlightYen(null);
    setFlightActualInput('');
  }, [
    fromPlace.name,
    fromPlace.prefecture,
    toPlace.name,
    toPlace.prefecture,
    query.departDate,
    query.nights,
    query.people,
    query.roundTrip,
    query.hubOverrides.fromAirportCode,
    query.hubOverrides.toAirportCode,
  ]);

  const straightKm = useMemo(
    () => Math.round(calcDistanceKm(fromPlace, toPlace)),
    [fromPlace, toPlace]
  );

  // Step 2: 自宅・目的地から最寄り駅・空港・バス拠点を自動特定
  const hubs = useMemo(
    () => selectActiveHubs(fromPlace, toPlace, query.hubOverrides),
    [fromPlace, toPlace, query.hubOverrides]
  );

  const [roadChunkTick, setRoadChunkTick] = useState(0);

  useEffect(() => {
    let active = true;
    preloadRoadChunkForPlace(fromPlace).then((loaded) => {
      if (active && loaded) setRoadChunkTick((t) => t + 1);
    });
    return () => {
      active = false;
    };
  }, [fromPlace]);

  // Step 3: 特定された主要拠点＋車直行で4手段を比較計算
  const estimates = useMemo(
    () =>
      calculateHubTransportEstimates(
        fromPlace,
        toPlace,
        hubs,
        query,
        sales,
        Date.now(),
        appliedActualFlightYen
      ),
    [fromPlace, toPlace, hubs, query, sales, appliedActualFlightYen, roadChunkTick]
  );

  const handleApplyFlightActual = () => {
    const cleaned = flightActualInput.replace(/[,，\s円¥]/g, '');
    const parsed = Math.round(Number(cleaned));
    if (Number.isFinite(parsed) && parsed > 0) {
      setAppliedActualFlightYen(parsed);
      setFlightActualInput(String(parsed));
    }
  };

  const handleResetFlightActual = () => {
    setAppliedActualFlightYen(null);
    setFlightActualInput('');
  };

  const { cheapestEst, fastestEst, sortedEstimates, maxPrice, maxDuration } = useMemo(() => {
    const avail = estimates.filter((e) => e.available);
    const minP = avail.length > 0 ? Math.min(...avail.map((e) => e.totalPriceYen)) : null;
    const minD = avail.length > 0 ? Math.min(...avail.map((e) => e.durationMinutes)) : null;
    const maxP = avail.length > 0 ? Math.max(...avail.map((e) => e.totalPriceYen)) : 1;
    const maxD = avail.length > 0 ? Math.max(...avail.map((e) => e.durationMinutes)) : 1;

    const cheap = minP !== null ? avail.find((e) => e.totalPriceYen === minP) ?? null : null;
    const fast = minD !== null ? avail.find((e) => e.durationMinutes === minD) ?? null : null;

    const sorted = [...estimates].sort((a, b) => {
      if (a.available !== b.available) return a.available ? -1 : 1;
      if (sortOrder === 'cheapest') return a.totalPriceYen - b.totalPriceYen;
      if (sortOrder === 'fastest') return a.durationMinutes - b.durationMinutes;
      return 0;
    });

    return {
      cheapestEst: cheap,
      fastestEst: fast,
      sortedEstimates: sorted,
      maxPrice: Math.max(1, maxP),
      maxDuration: Math.max(1, maxD),
    };
  }, [estimates, sortOrder]);

  const returnDate = useMemo(
    () => addDaysYmd(query.departDate, Math.max(0, query.nights)),
    [query.departDate, query.nights]
  );

  const quickLeadDates = useMemo(() => getQuickLeadDateOptions(), []);
  const upcomingHolidays = useMemo(() => getUpcomingHolidayPeaks().slice(0, 3), []);

  const daysUntilDepart = useMemo(() => {
    const today = getTodayJstYmd();
    return /^\d{4}-\d{2}-\d{2}$/.test(query.departDate)
      ? Math.max(0, diffDaysYmd(today, query.departDate))
      : 35;
  }, [query.departDate]);

  const leadSummaryBadge = useMemo(() => {
    if (daysUntilDepart <= 13) {
      return {
        tone: 'border-slate-200 bg-slate-100 text-slate-800',
        pill: 'bg-slate-700 text-white',
        text: '直前・通常価格帯：セール対象外のため待たずに今すぐ確保が最安です',
      };
    }
    if (daysUntilDepart >= 55) {
      return {
        tone: 'border-amber-200 bg-amber-50/90 text-amber-950',
        pill: 'bg-amber-600 text-white',
        text: '早割＆セール待ち有利期（2ヶ月以上先）：今契約せずセール・発売開始を待つ選択も有効',
      };
    }
    if (daysUntilDepart >= 28) {
      return {
        tone: 'border-emerald-200 bg-emerald-50/90 text-emerald-950',
        pill: 'bg-emerald-600 text-white',
        text: '早割ベスト期：早割枠・タイムセールを確認して今のうちに確保がおすすめ',
      };
    }
    return {
      tone: 'border-sky-200 bg-sky-50/90 text-sky-950',
      pill: 'bg-[#0062E3] text-white',
      text: '早割終盤期：出発21日前・14日前を切ると段階的に通常運賃へ上がります',
    };
  }, [daysUntilDepart]);

  const releaseDates = useMemo(
    () =>
      calculateReleaseDates(
        query.departDate,
        Date.now(),
        query.roundTrip && query.nights > 0 ? returnDate : null
      ),
    [query.departDate, query.roundTrip, returnDate]
  );
  const nextUpcomingRelease = useMemo(
    () => releaseDates.find((r) => !r.isAlreadyOpen) ?? null,
    [releaseDates]
  );

  const affiliateLinks = useMemo(
    () => getEnabledAffiliateLinks(fromPlace, toPlace, query, hubs),
    [fromPlace, toPlace, query, hubs]
  );

  const handleSwap = () => {
    const nextDest = fromPlace;
    onChangeQuery((prev) => ({
      ...prev,
      fromPlace: prev.toPlace,
      toPlace: prev.fromPlace,
      hubOverrides: {},
    }));
    onRecordDestination(nextDest);
  };

  const handleCopyShareUrl = async () => {
    try {
      const share = buildShareUrl(query);
      await navigator.clipboard.writeText(share);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // ignore
    }
  };

  const isUsingSavedHome =
    fromPlace.name === homePlace.name && fromPlace.prefecture === homePlace.prefecture;

  return (
    <div>
      {/* 旅景色を背景に透過させるシームレス・ヒーロー見出し帯 */}
      <section className="relative overflow-hidden pb-10 pt-4 text-white sm:pt-5">
        <HeroBackdrop watermarkText="TRAVEL ROUTE HUB" />
        <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-end">
            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-white drop-shadow-[0_2px_10px_rgba(4,14,30,0.55)] sm:text-2xl">
                自宅から目的地まで、最適ルートを一括比較。
              </h1>
              <p className="mt-1 text-xs text-sky-100/95 drop-shadow-[0_1px_6px_rgba(4,14,30,0.45)] sm:text-sm">
                ①自宅と本来の目的地を入力 → ②最寄り駅・空港を自動特定 → ③4交通を比較して詳細検索へ。
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#071A33]/55 px-3 py-1 text-sky-100 ring-1 ring-white/25 backdrop-blur-md">
                <MapPin className="h-3.5 w-3.5 text-sky-300" />
                <span className="tabular-nums">直線 {straightKm.toLocaleString()}km</span>
              </span>
              {nextUpcomingRelease && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#071A33]/55 px-3 py-1 text-teal-100 ring-1 ring-teal-300/40 backdrop-blur-md">
                  <CalendarClock className="h-3.5 w-3.5 text-teal-300" />
                  <span className="tabular-nums">
                    次の予約開始まで あと{nextUpcomingRelease.daysUntilOpen}日
                  </span>
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* フローティング検索コンソール＆メインコンテンツ */}
      <div className="relative z-20 mx-auto -mt-7 max-w-6xl space-y-3.5 px-4 pb-4 sm:px-6">
        {/* STEP 1：自宅（出発地）と 本来の目的地 入力パネル */}
        <section className="surface-card p-3.5 sm:p-4">
          {/* 自宅登録ステータスバー */}
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-1.5 border-b border-slate-100 pb-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#0B2545] px-2.5 py-0.5 text-xs font-extrabold text-white">
                STEP 1
              </span>
              <button
                type="button"
                onClick={onOpenHomeModal}
                className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-0.5 text-xs font-bold text-emerald-800 transition-colors hover:border-emerald-300 hover:bg-emerald-100"
              >
                <Home className="h-3.5 w-3.5 text-emerald-600" />
                <span>
                  自宅：{homePlace.prefecture} {homePlace.name}
                </span>
                <span className="rounded bg-white/90 px-1.5 py-0.5 text-[11px] font-extrabold text-emerald-700">
                  変更
                </span>
              </button>

              {!isUsingSavedHome ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeQuery((prev) => ({
                        ...prev,
                        fromPlace: homePlace,
                        hubOverrides: {},
                      }))
                    }
                    className="rounded-full bg-slate-100 px-3 py-0.5 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-200"
                  >
                    自宅に戻す
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSaveHomePlace(fromPlace);
                      setJustSavedHome(true);
                      setTimeout(() => setJustSavedHome(false), 2000);
                    }}
                    className="rounded-full border border-dashed border-[#0062E3] px-3 py-0.5 text-xs font-bold text-[#0062E3] transition-colors hover:bg-blue-50"
                  >
                    {justSavedHome ? '✓ 自宅を更新' : `「${fromPlace.name}」を自宅保存`}
                  </button>
                </div>
              ) : (
                <span className="hidden text-xs font-medium text-slate-500 xl:inline">
                  目的地と日付を入れるだけで比較できます
                </span>
              )}

              <button
                type="button"
                onClick={onOpenCarModal}
                className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50/90 px-3 py-0.5 text-xs font-bold text-amber-900 transition-colors hover:border-amber-300 hover:bg-amber-100"
              >
                <Car className="h-3.5 w-3.5 text-[#D97706]" />
                <span>マイカー：{formatCarProfileBadge(carProfile)}</span>
                <span className="rounded bg-white/90 px-1.5 py-0.5 text-[11px] font-extrabold text-[#B45309]">
                  変更
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleCopyShareUrl}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-100"
            >
              {copiedUrl ? (
                <>
                  <Check className="h-3.5 w-3.5 text-teal-600" />
                  <span className="text-teal-700">コピー済</span>
                </>
              ) : (
                <>
                  <Share2 className="h-3.5 w-3.5 text-slate-400" />
                  <span>条件URL</span>
                </>
              )}
            </button>
          </div>

          {/* 1行目：出発地・入れ替え・本来の目的地 */}
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12 md:items-end">
            <div className="md:col-span-5">
              <PlaceAutocompleteInput
                id="from-place"
                label="出発地（自宅・最寄り）"
                placeholder="例：東広島市、福山駅、東京"
                value={fromPlace}
                mode="origin"
                compact
                savedHomePlace={homePlace}
                onSelect={(place) =>
                  onChangeQuery((prev) => ({
                    ...prev,
                    fromPlace: place,
                    hubOverrides: {},
                  }))
                }
              />
            </div>

            <div className="flex justify-center md:col-span-1">
              <button
                type="button"
                onClick={handleSwap}
                aria-label="出発地と目的地を入れ替える"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm transition-all hover:border-[#0062E3] hover:bg-blue-50 hover:text-[#0062E3]"
              >
                <ArrowLeftRight className="h-4 w-4" />
              </button>
            </div>

            <div className="md:col-span-6">
              <PlaceAutocompleteInput
                id="to-place"
                label="本来の目的地"
                placeholder="例：白馬村、軽井沢、富士河口湖、大阪市"
                value={toPlace}
                mode="destination"
                compact
                recentPlaces={destinationHistory}
                onSelect={(place) => {
                  onChangeQuery((prev) => ({
                    ...prev,
                    toPlace: place,
                    hubOverrides: {},
                  }));
                  onRecordDestination(place);
                }}
              />
            </div>
          </div>

          {/* 2行目：出発日・泊数・人数・往復/片道セグメント */}
          <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-12 md:items-end">
            <div className="md:col-span-4">
              <label
                htmlFor="depart-date"
                className="mb-1 block text-xs font-bold tracking-wide text-slate-700"
              >
                出発日（往路）
              </label>
              <input
                id="depart-date"
                type="date"
                value={query.departDate}
                onChange={(e) =>
                  onChangeQuery((prev) => ({ ...prev, departDate: e.target.value || prev.departDate }))
                }
                className="tabular-nums h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-bold text-slate-900 outline-none transition-colors focus:border-[#0062E3] focus:bg-white focus:ring-2 focus:ring-[#0062E3]/15"
              />
            </div>

            <div className="md:col-span-3">
              <label
                htmlFor="nights"
                className="mb-1 block text-xs font-bold tracking-wide text-slate-700"
              >
                泊数（宿・帰り便連動）
              </label>
              <select
                id="nights"
                value={query.nights}
                onChange={(e) =>
                  onChangeQuery((prev) => ({ ...prev, nights: Number(e.target.value) }))
                }
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-bold text-slate-900 outline-none focus:border-[#0062E3] focus:bg-white"
              >
                <option value={0}>日帰り</option>
                {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                  <option key={n} value={n}>
                    {n}泊{n + 1}日
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="people"
                className="mb-1 block text-xs font-bold tracking-wide text-slate-700"
              >
                人数
              </label>
              <select
                id="people"
                value={query.people}
                onChange={(e) =>
                  onChangeQuery((prev) => ({ ...prev, people: Number(e.target.value) }))
                }
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm font-bold text-slate-900 outline-none focus:border-[#0062E3] focus:bg-white"
              >
                {[1, 2, 3, 4, 5, 6].map((p) => (
                  <option key={p} value={p}>
                    {p}人
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <span className="mb-1 block text-xs font-bold tracking-wide text-slate-700">
                行程
              </span>
              <div
                role="group"
                aria-label="行程選択"
                className="grid h-10 grid-cols-2 rounded-xl border border-slate-200 bg-slate-100 p-1"
              >
                <button
                  type="button"
                  onClick={() => onChangeQuery((prev) => ({ ...prev, roundTrip: true }))}
                  className={`rounded-lg text-sm font-bold transition-all ${
                    query.roundTrip
                      ? 'bg-[#0062E3] text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  往復
                </button>
                <button
                  type="button"
                  onClick={() => onChangeQuery((prev) => ({ ...prev, roundTrip: false }))}
                  className={`rounded-lg text-sm font-bold transition-all ${
                    !query.roundTrip
                      ? 'bg-[#0062E3] text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  片道
                </button>
              </div>
            </div>
          </div>

          {/* 日程クイック切替（直前/早割比較 ＋ 次の連休） */}
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-600">
              <CalendarDays className="h-3.5 w-3.5 text-[#0F766E]" />
              <span>時期を比較：</span>
            </span>
            {quickLeadDates.map((opt) => {
              const isSelected = query.departDate === opt.date;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeQuery((prev) => ({ ...prev, departDate: opt.date }))}
                  className={`tabular-nums rounded-full border px-2.5 py-0.5 text-xs font-extrabold transition-colors ${
                    isSelected
                      ? 'border-[#0B2545] bg-[#0B2545] text-white shadow-sm'
                      : 'border-sky-200 bg-sky-50 text-[#0369A1] hover:bg-sky-100'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
            {upcomingHolidays.map((peak) => {
              const [, mStr, dStr] = peak.targetDate.split('-');
              const shortMd = `${Number(mStr)}/${Number(dStr)}`;
              const isSelected = query.departDate === peak.targetDate;
              return (
                <button
                  key={peak.id}
                  type="button"
                  title={peak.name}
                  onClick={() =>
                    onChangeQuery((prev) => ({ ...prev, departDate: peak.targetDate }))
                  }
                  className={`tabular-nums rounded-full px-2.5 py-0.5 text-xs font-bold transition-colors ${
                    isSelected
                      ? 'bg-[#0062E3] text-white shadow-sm'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {peak.seasonTag} {shortMd}
                </button>
              );
            })}
          </div>

          {/* 日程・泊数連動フィードバック帯 */}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200/80 bg-sky-50/75 px-3 py-1.5">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
              <span className="tabular-nums text-xs font-extrabold text-[#0B2545] sm:text-sm">
                {query.roundTrip
                  ? query.nights > 0
                    ? `${formatJpDateWithWeekday(query.departDate)} 出発 → ${formatJpDateWithWeekday(returnDate)} 帰着（${query.nights}泊${query.nights + 1}日）`
                    : `${formatJpDateWithWeekday(query.departDate)} 日帰り往復`
                  : query.nights > 0
                  ? `${formatJpDateWithWeekday(query.departDate)} 片道移動（現地${query.nights}泊予定）`
                  : `${formatJpDateWithWeekday(query.departDate)} 片道移動`}
              </span>
              <span className="text-[11px] font-semibold text-slate-600 sm:text-xs">
                {query.roundTrip
                  ? query.nights > 0
                    ? '宿・楽パック・レンタカー・往復便・帰り予約開始日に自動連動中'
                    : 'レンタカー当日返却・往復航空券に連動中'
                  : query.nights > 0
                  ? '宿・楽パック・レンタカーの期間に自動連動中'
                  : '宿・レンタカーの参考日程に連動中'}
              </span>
            </div>

            <a
              href="#booking-links"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-extrabold text-[#0062E3] shadow-sm ring-1 ring-sky-200 transition-colors hover:bg-[#0062E3] hover:text-white"
            >
              <span>宿・予約リンク</span>
              <ArrowDown className="h-3 w-3" />
            </a>
          </div>

          {/* 最近の目的地（入力履歴） */}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5 border-t border-slate-100 pt-2">
            {destinationHistory.length > 0 ? (
              <>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-0.5 inline-flex items-center gap-1 text-xs font-bold text-slate-600">
                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                    最近の目的地
                  </span>
                  {destinationHistory.map((dest) => {
                    const active =
                      toPlace.name === dest.name && toPlace.prefecture === dest.prefecture;
                    return (
                      <div
                        key={`${dest.prefecture}:${dest.name}`}
                        className={`inline-flex items-center overflow-hidden rounded-full transition-colors ${
                          active
                            ? 'bg-[#0062E3] text-white shadow-sm'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onChangeQuery((prev) => ({
                              ...prev,
                              toPlace: dest,
                              hubOverrides: {},
                            }));
                            onRecordDestination(dest);
                          }}
                          className="py-1 pl-2.5 pr-1 text-xs font-bold"
                        >
                          {dest.name}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveDestinationHistory(dest)}
                          aria-label={`${dest.name}を履歴から削除`}
                          className={`mr-1 rounded-full p-0.5 transition-colors ${
                            active
                              ? 'text-white/80 hover:bg-white/20 hover:text-white'
                              : 'text-slate-400 hover:bg-slate-300/70 hover:text-slate-700'
                          }`}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={onClearDestinationHistory}
                  className="shrink-0 whitespace-nowrap text-xs font-semibold text-slate-500 transition-colors hover:text-slate-800 hover:underline"
                >
                  履歴をクリア
                </button>
              </>
            ) : (
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                <span>目的地を入力すると、ここに最近の入力履歴が表示されます</span>
              </p>
            )}
          </div>
        </section>

        {/* STEP 2：最寄り拠点サマリーバー（折りたたみで第2・第3候補へ切替可能） */}
        <section id="step2-hub-selector" className="surface-card p-3 sm:px-4 sm:py-3 scroll-mt-20">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#0062E3] px-2.5 py-0.5 text-xs font-extrabold text-white">
                STEP 2
              </span>
              {/* 飛行機ピル */}
              {hubs.isFlightApplicable ? (
                <span className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2.5 py-1 text-xs font-bold text-[#0369A1] ring-1 ring-sky-200/80">
                  <Plane className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {hubs.fromAirport.node.shortName}({hubs.fromAirport.node.code}) ⇄{' '}
                    {hubs.toAirport.node.shortName}({hubs.toAirport.node.code})
                  </span>
                </span>
              ) : (
                <span
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-500 ring-1 ring-slate-200"
                  title={hubs.flightInapplicableReason}
                >
                  <Plane className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span>飛行機：対象なし</span>
                </span>
              )}

              {/* 新幹線ピル */}
              {hubs.isShinkansenApplicable ? (
                <span className="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-2.5 py-1 text-xs font-bold text-[#0F766E] ring-1 ring-teal-200/80">
                  <Train className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {hubs.fromStation.node.name} ⇄ {hubs.toStation.node.name}
                  </span>
                </span>
              ) : (
                <span
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-500 ring-1 ring-slate-200"
                  title={hubs.shinkansenInapplicableReason}
                >
                  <Train className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span>新幹線：近距離のため対象外</span>
                </span>
              )}

              {/* 高速バスピル */}
              {hubs.isBusApplicable ? (
                <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-bold text-[#4338CA] ring-1 ring-indigo-200/80">
                  <Bus className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {hubs.fromBusHub.node.city} ⇄ {hubs.toBusHub.node.city}
                  </span>
                </span>
              ) : (
                <span
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-500 ring-1 ring-slate-200"
                  title={hubs.busInapplicableReason}
                >
                  <Bus className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span>高速バス：近距離のため対象外</span>
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => setIsHubEditorOpen((prev) => !prev)}
              aria-expanded={isHubEditorOpen}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-bold text-slate-700 transition-colors hover:border-[#0062E3] hover:text-[#0062E3]"
            >
              <span>{isHubEditorOpen ? '拠点を閉じる' : '拠点を変更'}</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${
                  isHubEditorOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
          </div>

          {isHubEditorOpen && (
            <div className="animate-fadeIn mt-3 grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 lg:grid-cols-3">
            {/* 飛行機 拠点 */}
            <div className="rounded-xl border border-sky-200 bg-sky-50/55 p-4">
              <div className="mb-2.5 flex items-center justify-between gap-1.5 text-sm font-extrabold text-[#0369A1]">
                <div className="flex items-center gap-1.5">
                  <Plane className="h-4 w-4" />
                  <span>空港ルート</span>
                </div>
                {!hubs.isFlightApplicable && (
                  <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                    対象なし
                  </span>
                )}
              </div>
              <div className="space-y-2.5">
                <div>
                  <span className="mb-1 block text-xs font-bold text-slate-600">
                    出発側最寄り空港
                  </span>
                  <select
                    aria-label="出発側最寄り空港"
                    value={hubs.fromAirport.node.code}
                    onChange={(e) =>
                      onChangeQuery((prev) => ({
                        ...prev,
                        hubOverrides: { ...prev.hubOverrides, fromAirportCode: e.target.value },
                      }))
                    }
                    className="w-full rounded-lg border border-sky-200 bg-white px-3 py-2 text-sm font-bold text-slate-900 outline-none focus:border-[#0284C7]"
                  >
                    {hubs.fromCandidates.airports.map((c) => (
                      <option key={c.node.code} value={c.node.code}>
                        {c.node.name} ({c.node.code}) · {c.distanceKm}km/約{c.accessMinutes}分
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <span className="mb-1 block text-xs font-bold text-slate-600">
                    目的地側最寄り空港
                  </span>
                  <select
                    aria-label="目的地側最寄り空港"
                    value={hubs.toAirport.node.code}
                    onChange={(e) =>
                      onChangeQuery((prev) => ({
                        ...prev,
                        hubOverrides: { ...prev.hubOverrides, toAirportCode: e.target.value },
                      }))
                    }
                    className="w-full rounded-lg border border-sky-200 bg-white px-3 py-2 text-sm font-bold text-slate-900 outline-none focus:border-[#0284C7]"
                  >
                    {hubs.toCandidates.airports.map((c) => (
                      <option key={c.node.code} value={c.node.code}>
                        {c.node.name} ({c.node.code}) · {c.distanceKm}km/約{c.accessMinutes}分
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* JR・新幹線 主要駅 拠点 */}
            <div className="rounded-xl border border-teal-200 bg-teal-50/55 p-4">
              <div className="mb-2.5 flex items-center justify-between gap-1.5 text-sm font-extrabold text-[#0F766E]">
                <div className="flex items-center gap-1.5">
                  <Train className="h-4 w-4" />
                  <span>JR・新幹線 主要駅ルート</span>
                </div>
                {!hubs.isShinkansenApplicable && (
                  <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                    近距離対象外
                  </span>
                )}
              </div>
              <div className="space-y-2.5">
                <div>
                  <span className="mb-1 block text-xs font-bold text-slate-600">
                    出発側最寄り主要駅
                  </span>
                  <select
                    aria-label="出発側最寄り主要駅"
                    value={hubs.fromStation.node.id}
                    onChange={(e) =>
                      onChangeQuery((prev) => ({
                        ...prev,
                        hubOverrides: { ...prev.hubOverrides, fromStationId: e.target.value },
                      }))
                    }
                    className="w-full rounded-lg border border-teal-200 bg-white px-3 py-2 text-sm font-bold text-slate-900 outline-none focus:border-[#0F766E]"
                  >
                    {hubs.fromCandidates.stations.map((c) => (
                      <option key={c.node.id} value={c.node.id}>
                        {c.node.name}
                        {c.node.isShinkansen ? ' [新幹線]' : ''} · {c.distanceKm}km/約
                        {c.accessMinutes}分
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <span className="mb-1 block text-xs font-bold text-slate-600">
                    目的地側最寄り主要駅
                  </span>
                  <select
                    aria-label="目的地側最寄り主要駅"
                    value={hubs.toStation.node.id}
                    onChange={(e) =>
                      onChangeQuery((prev) => ({
                        ...prev,
                        hubOverrides: { ...prev.hubOverrides, toStationId: e.target.value },
                      }))
                    }
                    className="w-full rounded-lg border border-teal-200 bg-white px-3 py-2 text-sm font-bold text-slate-900 outline-none focus:border-[#0F766E]"
                  >
                    {hubs.toCandidates.stations.map((c) => (
                      <option key={c.node.id} value={c.node.id}>
                        {c.node.name}
                        {c.node.isShinkansen ? ' [新幹線]' : ''} · {c.distanceKm}km/約
                        {c.accessMinutes}分
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* 高速バス拠点 */}
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/55 p-4">
              <div className="mb-2.5 flex items-center justify-between gap-1.5 text-sm font-extrabold text-[#4338CA]">
                <div className="flex items-center gap-1.5">
                  <Bus className="h-4 w-4" />
                  <span>高速バスターミナル</span>
                </div>
                {!hubs.isBusApplicable && (
                  <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                    近距離対象外
                  </span>
                )}
              </div>
              <div className="space-y-2.5">
                <div>
                  <span className="mb-1 block text-xs font-bold text-slate-600">
                    出発側バスターミナル
                  </span>
                  <select
                    aria-label="出発側バスターミナル"
                    value={hubs.fromBusHub.node.id}
                    onChange={(e) =>
                      onChangeQuery((prev) => ({
                        ...prev,
                        hubOverrides: { ...prev.hubOverrides, fromBusHubId: e.target.value },
                      }))
                    }
                    className="w-full rounded-lg border border-indigo-200 bg-white px-3 py-2 text-sm font-bold text-slate-900 outline-none focus:border-[#4338CA]"
                  >
                    {hubs.fromCandidates.busHubs.map((c) => (
                      <option key={c.node.id} value={c.node.id}>
                        {c.node.name} · {c.distanceKm}km/約{c.accessMinutes}分
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <span className="mb-1 block text-xs font-bold text-slate-600">
                    目的地側バスターミナル
                  </span>
                  <select
                    aria-label="目的地側バスターミナル"
                    value={hubs.toBusHub.node.id}
                    onChange={(e) =>
                      onChangeQuery((prev) => ({
                        ...prev,
                        hubOverrides: { ...prev.hubOverrides, toBusHubId: e.target.value },
                      }))
                    }
                    className="w-full rounded-lg border border-indigo-200 bg-white px-3 py-2 text-sm font-bold text-slate-900 outline-none focus:border-[#4338CA]"
                  >
                    {hubs.toCandidates.busHubs.map((c) => (
                      <option key={c.node.id} value={c.node.id}>
                        {c.node.name} · {c.distanceKm}km/約{c.accessMinutes}分
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
            </div>
          )}
        </section>

        {/* STEP 3：ルート比較サマリー＆4大移動手段カード */}
        <section className="space-y-3 pt-0.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-gradient-to-r from-sky-500 to-[#0062E3] px-2.5 py-0.5 text-xs font-extrabold text-white shadow-sm ring-1 ring-white/25">
                  STEP 3
                </span>
                <h2 className="text-lg font-extrabold tracking-tight text-white drop-shadow-[0_2px_8px_rgba(4,14,30,0.5)] sm:text-xl">
                  {fromPlace.name} ⇄ {toPlace.name} の移動比較
                </h2>
              </div>
              <p className="text-xs font-semibold text-sky-100/95 drop-shadow-sm sm:text-sm">
                {query.roundTrip
                  ? query.nights > 0
                    ? `${formatJpDateWithWeekday(query.departDate)} → ${formatJpDateWithWeekday(returnDate)}（${query.nights}泊${query.nights + 1}日・往復・${query.people}名）`
                    : `${formatJpDateWithWeekday(query.departDate)}（日帰り往復・${query.people}名）`
                  : `${formatJpDateWithWeekday(query.departDate)} 出発（片道・${query.people}名）`}
              </p>
            </div>

            <div className="flex items-center gap-1 rounded-xl border border-white/20 bg-[#071A33]/65 p-1 shadow-md backdrop-blur-md">
              {(
                [
                  { id: 'standard', label: '標準' },
                  { id: 'cheapest', label: '安い順' },
                  { id: 'fastest', label: '早い順' },
                ] as { id: SortOrder; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSortOrder(opt.id)}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors sm:text-sm ${
                    sortOrder === opt.id
                      ? 'bg-white text-[#0B2545] shadow-sm'
                      : 'text-sky-100 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* 視覚比較サマリーボード */}
          <div className="surface-card p-3.5 sm:p-4">
            <div
              className={`mb-2.5 flex flex-wrap items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold ${leadSummaryBadge.tone}`}
            >
              <span
                className={`tabular-nums shrink-0 rounded-full px-2 py-0.5 text-[11px] font-extrabold ${leadSummaryBadge.pill}`}
              >
                出発まであと{daysUntilDepart}日
              </span>
              <span>{leadSummaryBadge.text}</span>
            </div>

            <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12 lg:items-center">
              <div className="space-y-2 lg:col-span-5 lg:border-r lg:border-slate-200 lg:pr-4">
                <div className="grid grid-cols-2 gap-2.5">
                  <div
                    className={`rounded-xl border p-2.5 sm:p-3 ${
                      cheapestEst
                        ? MODE_META[cheapestEst.mode].summaryCard
                        : 'border-slate-200 bg-slate-50'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1 rounded-full bg-teal-600 px-2 py-0.5 text-[11px] font-extrabold text-white shadow-sm">
                      <Award className="h-3 w-3" />
                      最安目安
                    </span>
                    <span className="mt-1 block text-sm font-extrabold text-slate-900">
                      {cheapestEst ? MODE_META[cheapestEst.mode].short : '—'}
                    </span>
                    <span
                      className={`tabular-nums text-xl font-black sm:text-2xl ${
                        cheapestEst ? MODE_META[cheapestEst.mode].priceColor : 'text-slate-700'
                      }`}
                    >
                      {cheapestEst ? formatYen(cheapestEst.totalPriceYen) : '—'}
                    </span>
                  </div>
                  <div
                    className={`rounded-xl border p-2.5 sm:p-3 ${
                      fastestEst
                        ? MODE_META[fastestEst.mode].summaryCard
                        : 'border-slate-200 bg-slate-50'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#0062E3] px-2 py-0.5 text-[11px] font-extrabold text-white shadow-sm">
                      <Zap className="h-3 w-3" />
                      最速目安
                    </span>
                    <span className="mt-1 block text-sm font-extrabold text-slate-900">
                      {fastestEst ? MODE_META[fastestEst.mode].short : '—'}
                    </span>
                    <span
                      className={`tabular-nums text-xl font-black sm:text-2xl ${
                        fastestEst ? MODE_META[fastestEst.mode].priceColor : 'text-slate-700'
                      }`}
                    >
                      {fastestEst ? fastestEst.durationLabel : '—'}
                    </span>
                  </div>
                </div>
                {cheapestEst && fastestEst && cheapestEst.mode !== fastestEst.mode && (
                  <p className="text-xs font-medium text-slate-700">
                    {MODE_META[cheapestEst.mode].short}は{MODE_META[fastestEst.mode].short}より約
                    <strong className="tabular-nums font-extrabold text-slate-900">
                      {formatYen(Math.max(0, fastestEst.totalPriceYen - cheapestEst.totalPriceYen))}
                    </strong>
                    安く、{MODE_META[fastestEst.mode].short}は約
                    <strong className="tabular-nums font-extrabold text-slate-900">
                      {formatDuration(
                        Math.max(15, cheapestEst.durationMinutes - fastestEst.durationMinutes)
                      )}
                    </strong>
                    短縮できます。
                  </p>
                )}
                {query.nights > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200/80 bg-blue-50/70 px-3 py-1.5">
                    <div className="text-xs font-bold text-slate-800">
                      <span>宿目安（{query.nights}泊・{query.people}名）：</span>
                      <span className="tabular-nums text-sm font-black text-[#0062E3]">
                        約{formatYen(query.nights * query.people * 9000)}〜
                      </span>
                    </div>
                    <a
                      href="#booking-links"
                      className="shrink-0 whitespace-nowrap text-xs font-extrabold text-[#0062E3] hover:underline"
                    >
                      宿を調べる →
                    </a>
                  </div>
                )}
              </div>

              <div className="lg:col-span-7">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-slate-700 sm:text-sm">
                    4手段の視覚バランス比較
                  </span>
                  <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5">
                    <button
                      type="button"
                      onClick={() => setChartMetric('price')}
                      className={`rounded-md px-2.5 py-1 text-xs font-bold transition-colors ${
                        chartMetric === 'price'
                          ? 'bg-white text-[#0B2545] shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      料金で比べる
                    </button>
                    <button
                      type="button"
                      onClick={() => setChartMetric('duration')}
                      className={`rounded-md px-2.5 py-1 text-xs font-bold transition-colors ${
                        chartMetric === 'duration'
                          ? 'bg-white text-[#0B2545] shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      時間で比べる
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  {estimates.map((est) => {
                    const meta = MODE_META[est.mode];
                    const ratio = !est.available
                      ? 0
                      : chartMetric === 'price'
                      ? Math.max(10, Math.round((est.totalPriceYen / maxPrice) * 100))
                      : Math.max(10, Math.round((est.durationMinutes / maxDuration) * 100));

                    return (
                      <div key={est.mode} className="grid grid-cols-12 items-center gap-2 text-sm">
                        <div className="col-span-5 flex items-center gap-1.5 sm:col-span-4">
                          <span className="shrink-0">{meta.icon}</span>
                          <span className="truncate text-xs font-bold text-slate-800 sm:text-sm">
                            {meta.short}
                          </span>
                          {est.available && est.bookingAdvice && (
                            <span
                              className={`shrink-0 whitespace-nowrap rounded border px-1.5 py-0.5 text-[10px] font-extrabold leading-none ${BOOKING_ADVICE_STYLE[est.bookingAdvice.action].tile}`}
                            >
                              {est.bookingAdvice.tileShortBadge}
                            </span>
                          )}
                        </div>
                        <div className="col-span-4 sm:col-span-5">
                          <div className="h-3.5 w-full overflow-hidden rounded-full bg-slate-100">
                            {est.available && (
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${meta.barColor}`}
                                style={{ width: `${ratio}%` }}
                              />
                            )}
                          </div>
                        </div>
                        <div
                          className={`tabular-nums col-span-3 text-right text-sm font-extrabold sm:text-base ${
                            est.available ? 'text-slate-900' : 'text-slate-400'
                          }`}
                        >
                          {!est.available
                            ? est.headline
                            : chartMetric === 'price'
                            ? est.isActualPrice
                              ? formatYen(est.totalPriceYen)
                              : `${formatYen(est.totalPriceYen)}〜`
                            : est.durationLabel}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* 海外エリア対象外バナー（全手段が海外対象外の場合） */}
          {estimates.every((e) => !e.available && e.headline === '海外・対象外') && (
            <div className="mb-4 flex items-start gap-3 rounded-2xl border border-sky-300 bg-sky-50/90 p-4 text-sky-900 shadow-xs">
              <Plane className="mt-0.5 h-5 w-5 shrink-0 text-sky-600" />
              <div className="text-sm">
                <div className="font-extrabold text-sky-950">
                  海外目的地のため国内移動比較の対象外です
                </div>
                <div className="mt-0.5 text-xs font-medium leading-relaxed text-sky-800">
                  目的地（{toPlace.name}）は海外エリアのため、国内線・JR・高速バス・マイカーの比較は行いません。国際線航空券等をご利用ください。
                </div>
              </div>
            </div>
          )}

          {/* 近距離・車推奨判定バナー（飛行機・JR・バスが対象外で車のみ利用可能な場合） */}
          {estimates.some((e) => e.mode === 'car' && e.available) &&
            estimates.filter((e) => e.mode !== 'car' && e.available).length === 0 && (
            <div className="mb-4 flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50/90 p-4 text-amber-900 shadow-xs">
              <Car className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <div className="text-sm">
                <div className="font-extrabold text-amber-950">
                  近距離エリア判定：自家用車（マイカー）またはJR在来線での直行が最適です
                </div>
                <div className="mt-0.5 text-xs font-medium leading-relaxed text-amber-800">
                  出発地（{fromPlace.name}）から目的地（{toPlace.name}）までは新幹線・飛行機・都市間高速バスの運行区間外です。自家用車での直行、またはJR在来線＋ローカル交通のご利用が最も現実的でスムーズです。
                </div>
              </div>
            </div>
          )}

          {/* 4手段カード */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {sortedEstimates.map((est) => {
              const isCheapest = est.available && cheapestEst?.mode === est.mode;
              const isFastest = est.available && fastestEst?.mode === est.mode;

              return (
                <TransportCard
                  key={est.mode}
                  estimate={est}
                  fromPlace={fromPlace}
                  toPlace={toPlace}
                  hubs={hubs}
                  isCheapest={isCheapest}
                  isFastest={isFastest}
                  query={query}
                  showCarSettings={showCarSettings}
                  onToggleCarSettings={() => setShowCarSettings((p) => !p)}
                  onOpenCarModal={onOpenCarModal}
                  flightActualInput={flightActualInput}
                  appliedActualFlightYen={appliedActualFlightYen}
                  onChangeFlightActualInput={setFlightActualInput}
                  onApplyFlightActual={handleApplyFlightActual}
                  onResetFlightActual={handleResetFlightActual}
                  onChangeQuery={onChangeQuery}
                  onJumpToSales={onJumpToSales}
                  onOpenStep2={handleOpenStep2}
                />
              );
            })}
          </div>
        </section>

        {/* 予約開始スケジュール（直近3件＋すべて表示トグルで縦コンパクト化） */}
        <section className="surface-card p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-full bg-teal-600 px-2.5 py-0.5 text-xs font-extrabold text-white">
                  買い逃し防止
                </span>
                <h2 className="text-base font-extrabold tracking-tight text-slate-900 sm:text-lg">
                  {query.roundTrip && query.nights > 0
                    ? `${formatJpDateWithWeekday(query.departDate)}〜${formatJpDateWithWeekday(returnDate)}（${query.nights}泊${query.nights + 1}日）の予約開始カレンダー`
                    : `${formatJpDateWithWeekday(query.departDate)} 出発の予約開始カレンダー`}
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-slate-600">
                1ヶ月前10時などを自動逆算。10分前アラーム付きでカレンダー登録できます。
              </p>
            </div>
            {releaseDates.length > 3 && (
              <button
                type="button"
                onClick={() => setShowAllReleaseDates((prev) => !prev)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:border-teal-500 hover:text-teal-800"
              >
                <span>
                  {showAllReleaseDates
                    ? '直近3件のみ表示'
                    : `すべて表示（全${releaseDates.length}件）`}
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${
                    showAllReleaseDates ? 'rotate-180' : ''
                  }`}
                />
              </button>
            )}
          </div>

          <div className="space-y-2">
            {(showAllReleaseDates ? releaseDates : releaseDates.slice(0, 3)).map((item) => {
              const isUrgent = !item.isAlreadyOpen && item.daysUntilOpen <= 14;
              return (
                <div
                  key={item.id}
                  className={`flex flex-col justify-between gap-2 rounded-xl border p-2.5 transition-colors sm:flex-row sm:items-center sm:px-3.5 sm:py-2.5 ${
                    isUrgent
                      ? 'border-rose-300 bg-rose-50/50'
                      : item.isAlreadyOpen
                      ? 'border-slate-200 bg-slate-50/70'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                    <div
                      className={`tabular-nums flex w-full shrink-0 items-center justify-between overflow-hidden rounded-lg border text-center sm:w-32 sm:flex-col ${
                        item.isAlreadyOpen
                          ? 'border-slate-300 bg-white'
                          : isUrgent
                          ? 'border-rose-300 bg-white'
                          : 'border-teal-300 bg-white'
                      }`}
                    >
                      <div
                        className={`px-2 py-0.5 text-[11px] font-bold text-white sm:w-full ${
                          item.isAlreadyOpen
                            ? 'bg-slate-600'
                            : isUrgent
                            ? 'bg-rose-600'
                            : 'bg-teal-700'
                        }`}
                      >
                        {item.isAlreadyOpen ? '予約受付中' : `あと${item.daysUntilOpen}日`}
                      </div>
                      <div className="px-2 py-1 text-xs font-black text-slate-900 sm:py-1.5">
                        {formatJpDateWithWeekday(item.releaseDateStr).slice(5)} {item.releaseTimeStr}
                      </div>
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="text-sm font-extrabold text-slate-900">{item.title}</h3>
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                          {item.ruleLabel}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600">{item.description}</p>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
                    <CalendarAddButton
                      compact
                      label="通知登録"
                      filename={`release-${item.id}-${query.departDate}.ics`}
                      event={{
                        title: `【予約開始】${item.title}（${fromPlace.name}→${toPlace.name}）`,
                        startIso: item.releaseAt,
                        durationMinutes: 25,
                        alarmMinutesBefore: 10,
                        description: `${item.description}\n対象日: ${query.departDate}\n予約サイト: ${item.bookingUrl}`,
                        url: item.bookingUrl,
                      }}
                    />
                    <a
                      href={item.bookingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50"
                    >
                      <span>公式サイト</span>
                      <ExternalLink className="h-3 w-3 text-slate-400" />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 本来の目的地の宿・移動予約（クロスセル導線） */}
        <section id="booking-links" className="surface-card scroll-mt-20 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0062E3] text-white shadow-sm">
                <Hotel className="h-4 w-4" />
              </span>
              <h2 className="text-base font-extrabold text-slate-900 sm:text-lg">
                {toPlace.name}の宿・移動予約をまとめて確認
              </h2>
              <span className="rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700 tabular-nums">
                {query.nights === 0
                  ? `日帰り（参考: ${query.departDate}〜）`
                  : `${formatJpDateWithWeekday(query.departDate).slice(5)} → ${formatJpDateWithWeekday(returnDate).slice(5)}（${query.nights}泊・${query.people}名）`}
              </span>
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                条件自動反映
              </span>
            </div>
            <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">
              PR・アフィリエイト広告を含む
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {affiliateLinks.map(({ partner, url, prefillSummary, isPrefilled, ctaLabel }) => (
              <a
                key={partner.id}
                href={url}
                target="_blank"
                rel="noopener noreferrer sponsored"
                className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-3 transition-all hover:-translate-y-0.5 hover:border-[#0062E3] hover:bg-white hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1 whitespace-nowrap">
                      <span className="whitespace-nowrap rounded-md bg-[#0B2545] px-2 py-0.5 text-[10px] font-bold text-white">
                        {partner.badge}
                      </span>
                      {isPrefilled && (
                        <span className="inline-flex items-center gap-0.5 whitespace-nowrap rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-200/80">
                          <Check className="h-2.5 w-2.5 shrink-0" />
                          入力済
                        </span>
                      )}
                    </div>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-[#0062E3]" />
                  </div>
                  <h3 className="mt-2 text-sm font-extrabold text-slate-900">
                    {partner.name}
                  </h3>
                  <p className="mt-0.5 text-xs leading-snug text-slate-600">
                    {partner.description}
                  </p>
                  {prefillSummary && (
                    <div className="mt-2 rounded-lg border border-slate-200/80 bg-white px-2 py-1 text-[11px] font-bold text-slate-700">
                      {prefillSummary}
                    </div>
                  )}
                </div>
                <span className="mt-2.5 inline-flex items-center justify-center rounded-lg bg-[#0062E3] px-3 py-2 text-xs font-bold text-white transition-colors group-hover:bg-[#0048A5] sm:text-sm">
                  {ctaLabel}
                </span>
              </a>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};

interface TransportCardProps {
  estimate: TransportEstimate;
  fromPlace: PlacePoint;
  toPlace: PlacePoint;
  hubs: ResolvedRouteHubs;
  isCheapest: boolean;
  isFastest: boolean;
  query: TripQuery;
  showCarSettings: boolean;
  onToggleCarSettings: () => void;
  onOpenCarModal: () => void;
  flightActualInput: string;
  appliedActualFlightYen: number | null;
  onChangeFlightActualInput: (val: string) => void;
  onApplyFlightActual: () => void;
  onResetFlightActual: () => void;
  onChangeQuery: (updater: (prev: TripQuery) => TripQuery) => void;
  onJumpToSales: () => void;
  onOpenStep2?: () => void;
}

const TransportCard: React.FC<TransportCardProps> = ({
  estimate,
  fromPlace,
  toPlace,
  hubs,
  isCheapest,
  isFastest,
  query,
  showCarSettings,
  onToggleCarSettings,
  onOpenCarModal,
  flightActualInput,
  appliedActualFlightYen,
  onChangeFlightActualInput,
  onApplyFlightActual,
  onResetFlightActual,
  onChangeQuery,
  onJumpToSales,
  onOpenStep2,
}) => {
  const meta = MODE_META[estimate.mode];
  const tripFactor = query.roundTrip ? 2 : 1;

  const carHighwayRatio = useMemo(() => {
    if (!estimate.carBreakdown) return 50;
    const hw = estimate.carBreakdown.highwayFeeOneWay * tripFactor;
    const gas = estimate.carBreakdown.gasolineFeeOneWay * tripFactor;
    const sum = hw + gas;
    return sum > 0 ? Math.round((hw / sum) * 100) : 50;
  }, [estimate.carBreakdown, tripFactor]);

  const rakutenPackLink = useMemo(
    () => buildRakutenPackAffiliateUrl(toPlace, query, hubs),
    [toPlace, query, hubs]
  );
  const rakutenBusLink = useMemo(
    () => buildRakutenBusAffiliateUrl(fromPlace, toPlace, query),
    [fromPlace, toPlace, query]
  );
  const bushikakuBusLink = useMemo(
    () => buildBushikakuBusUrl(fromPlace, toPlace, query),
    [fromPlace, toPlace, query]
  );
  const venueFacilities = useMemo(() => lookupVenueFacilities(toPlace), [toPlace]);

  return (
    <div
      className={`surface-glass-card flex flex-col justify-between overflow-hidden rounded-2xl border transition-all duration-200 ${
        estimate.available
          ? `${meta.cardBorder} hover:-translate-y-0.5`
          : 'border-white/40 bg-white/80 opacity-90'
      }`}
    >
      <div>
        <div
          className={`flex items-center justify-between gap-2 px-4 py-2.5 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] ${
            estimate.available ? meta.headerGrad : 'bg-slate-500'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/15 ring-1 ring-white/25">
              {meta.whiteIcon}
            </span>
            <div>
              <h3 className="text-sm font-extrabold tracking-tight text-white sm:text-base">
                {estimate.label}
              </h3>
              <div className="flex items-center gap-1 text-xs font-bold text-white/95">
                <Clock className="h-3 w-3 text-white/85" />
                <span className="tabular-nums">合計目安: {estimate.durationLabel}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-1.5">
            {!estimate.available && (
              <span className="inline-flex items-center whitespace-nowrap rounded-full bg-white/95 px-2.5 py-0.5 text-xs font-extrabold text-slate-700 shadow-sm">
                {estimate.headline}
              </span>
            )}
            {isCheapest && (
              <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-amber-300 px-3 py-1 text-xs font-black text-[#0B2545] shadow-md ring-2 ring-white/85 sm:text-sm">
                <Award className="h-3.5 w-3.5 shrink-0" />
                最安目安
              </span>
            )}
            {isFastest && (
              <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-white px-3 py-1 text-xs font-black text-[#0050C8] shadow-md ring-2 ring-sky-200 sm:text-sm">
                <Zap className="h-3.5 w-3.5 shrink-0" />
                最速
              </span>
            )}
          </div>
        </div>

        <div className="p-4">
          {estimate.routeSummary && (
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-800">
                <Navigation className="h-3.5 w-3.5 text-slate-500" />
                <span>{estimate.routeSummary}</span>
              </div>
              {estimate.mode !== 'car' && onOpenStep2 && (
                <button
                  type="button"
                  onClick={onOpenStep2}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-bold text-[#0062E3] transition-colors hover:bg-blue-50 hover:underline"
                  title="出発駅・空港・バスターミナルを変更する"
                >
                  <span>発着拠点を変更（STEP 2）</span>
                  <ChevronRight className="h-3 w-3" />
                </button>
              )}
            </div>
          )}

          {estimate.available ? (
            <>
              <div className="flex flex-wrap items-baseline gap-2">
                <div
                  className={`tabular-nums text-3xl font-black leading-tight tracking-tight sm:text-[34px] ${meta.priceColor}`}
                >
                  {estimate.headline}
                </div>
                <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
                  {query.roundTrip ? '往復合計' : '片道'}{query.people > 1 ? `（${query.people}人分）` : '（1人）'}
                </span>
                {estimate.isActualPrice ? (
                  <span className="inline-flex items-center rounded-full border border-emerald-300 bg-emerald-100 px-2.5 py-0.5 text-xs font-extrabold text-emerald-800">
                    実価格反映中
                  </span>
                ) : (
                  estimate.priceTierLabel && (
                    <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-extrabold text-slate-700">
                      {estimate.priceTierLabel}
                    </span>
                  )
                )}
              </div>
              {estimate.regularTotalPriceYen &&
                estimate.regularTotalPriceYen - estimate.totalPriceYen >= 1000 &&
                !estimate.isActualPrice && (
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="tabular-nums text-slate-400 line-through">
                      通常目安 {formatYen(estimate.regularTotalPriceYen)}
                    </span>
                    <span className="tabular-nums rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] font-extrabold text-emerald-800">
                      約{formatYen(estimate.regularTotalPriceYen - estimate.totalPriceYen)}お得
                    </span>
                  </div>
                )}
              <p className="mt-1 text-sm font-bold text-slate-700">{estimate.subline}</p>
              {estimate.pricingBasisLabel && (
                <div className="mt-2 rounded-lg border border-sky-200/80 bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-900">
                  算出根拠：{estimate.pricingBasisLabel}
                </div>
              )}
            </>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="text-xl font-black text-slate-600 sm:text-2xl">
                {estimate.headline}
              </div>
              <p className="mt-1.5 text-sm font-semibold text-slate-600">
                {estimate.unavailableReason}
              </p>
              <p className="mt-1 text-xs font-medium text-slate-500 sm:text-sm">
                {estimate.subline}
              </p>
              {estimate.alternativeFlightPair && (
                <button
                  type="button"
                  onClick={() => {
                    const alt = estimate.alternativeFlightPair!;
                    onChangeQuery((prev) => ({
                      ...prev,
                      hubOverrides: {
                        ...prev.hubOverrides,
                        fromAirportCode: alt.fromCode,
                        toAirportCode: alt.toCode,
                      },
                    }));
                  }}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#0284C7] px-3.5 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#0369A1] sm:text-sm"
                >
                  <Plane className="h-3.5 w-3.5" />
                  <span>
                    代替空港（{estimate.alternativeFlightPair.fromName}空港 ⇄{' '}
                    {estimate.alternativeFlightPair.toName}空港）へ切替
                  </span>
                </button>
              )}
            </div>
          )}

          {estimate.lastMileNote && (
            <div className="mt-2.5 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600 sm:text-[13px]">
              <div className="flex flex-col gap-0.5">
                {estimate.lastMileNote.split(' / ').map((part, idx) => (
                  <span key={idx} className="leading-snug">
                    {part}
                  </span>
                ))}
                {estimate.mode !== 'car' && venueFacilities?.conveniences && venueFacilities.conveniences.length > 0 && (
                  <span className="mt-0.5 text-[11px] font-semibold text-emerald-700">
                    会場最寄りコンビニ：{venueFacilities.conveniences[0].name}（約{venueFacilities.conveniences[0].km}km）
                    {venueFacilities.conveniences[0].km >= 3 ? ' ※やや離れているため事前調達推奨' : ''}
                  </span>
                )}
              </div>
              {estimate.mode !== 'car' && onOpenStep2 && (
                <div className="mt-2 flex items-center justify-between border-t border-slate-200/60 pt-1.5 text-[11px]">
                  <span className="text-slate-500">※利用する駅・空港・バス停を変更したい場合</span>
                  <button
                    type="button"
                    onClick={onOpenStep2}
                    className="inline-flex items-center gap-0.5 font-bold text-[#0062E3] hover:underline"
                  >
                    <span>STEP 2 で拠点を変更</span>
                    <ChevronRight className="h-3 w-3" />
                  </button>
                </div>
              )}
            </div>
          )}

          {estimate.mode === 'car' && estimate.available && estimate.carBreakdown && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/60 p-3.5">
              <div className="mb-1.5 flex items-center justify-between text-xs font-bold text-slate-700 sm:text-sm">
                <span className="text-amber-800">
                  高速代 {carHighwayRatio}%（
                  {formatYen(estimate.carBreakdown.highwayFeeOneWay * tripFactor)}）
                </span>
                <span className="text-slate-700">
                  {estimate.carBreakdown.fuelUnitLabel} {100 - carHighwayRatio}%（
                  {formatYen(estimate.carBreakdown.gasolineFeeOneWay * tripFactor)}）
                </span>
              </div>
              <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="bg-amber-500 transition-all duration-300"
                  style={{ width: `${carHighwayRatio}%` }}
                />
                <div
                  className="bg-slate-700 transition-all duration-300"
                  style={{ width: `${100 - carHighwayRatio}%` }}
                />
              </div>
            </div>
          )}

          {estimate.available && (
            <ul className="mt-4 space-y-2 text-sm font-medium leading-relaxed text-slate-700">
              {estimate.highlights.map((h, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />
                  <span>{h}</span>
                </li>
              ))}
              {estimate.carBreakdown?.ferryOrBridgeNote && (
                <li className="flex items-start gap-2 text-amber-800">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                  <span>{estimate.carBreakdown.ferryOrBridgeNote}</span>
                </li>
              )}
            </ul>
          )}

          {estimate.mode === 'flight' && estimate.lccAlternativePair && estimate.available && (
            <div className="mt-3">
              <button
                type="button"
                onClick={() => {
                  const alt = estimate.lccAlternativePair!;
                  onChangeQuery((prev) => ({
                    ...prev,
                    hubOverrides: {
                      ...prev.hubOverrides,
                      fromAirportCode: alt.fromCode,
                      toAirportCode: alt.toCode,
                    },
                  }));
                }}
                className="inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50/80 px-3 py-2 text-xs font-bold text-[#0369A1] transition-colors hover:border-[#0284C7] hover:bg-sky-100/80 sm:text-sm"
              >
                <Plane className="h-3.5 w-3.5 shrink-0" />
                <span>
                  別空港LCCあり：{estimate.lccAlternativePair.fromName}空港 (
                  {estimate.lccAlternativePair.fromCode}) ⇄ {estimate.lccAlternativePair.toName}
                  空港 ({estimate.lccAlternativePair.toCode}) へ切替
                </span>
              </button>
            </div>
          )}

          {estimate.bookingAdvice && estimate.available && (
            <div
              className={`mt-3 rounded-xl border p-3 ${BOOKING_ADVICE_STYLE[estimate.bookingAdvice.action].box}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${BOOKING_ADVICE_STYLE[estimate.bookingAdvice.action].badge}`}
                  >
                    <Sparkles className="h-3 w-3 shrink-0" />
                    {estimate.bookingAdvice.verdictBadge}
                  </span>
                  {estimate.bookingAdvice.estimatedSavingsYen &&
                    estimate.bookingAdvice.estimatedSavingsYen >= 1000 && (
                      <span className="tabular-nums rounded bg-white/90 px-2 py-0.5 text-[11px] font-extrabold text-emerald-800 ring-1 ring-emerald-200">
                        約{formatYen(estimate.bookingAdvice.estimatedSavingsYen)}お得見込
                      </span>
                    )}
                </div>
                {estimate.mode === 'flight' && estimate.matchedSale?.minPriceYen && (
                  <span className="tabular-nums shrink-0 rounded bg-rose-600 px-2 py-0.5 text-[11px] font-extrabold text-white">
                    セール片道{formatYen(estimate.matchedSale.minPriceYen)}〜
                  </span>
                )}
              </div>

              <p className="mt-1.5 text-xs font-extrabold leading-snug text-slate-900 sm:text-sm">
                {estimate.bookingAdvice.headline}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-700">
                {estimate.bookingAdvice.reason}
              </p>

              {(estimate.bookingAdvice.nextTimingIso ||
                estimate.matchedSale ||
                estimate.bookingAdvice.nextTimingLabel) && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-black/5 pt-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    {estimate.bookingAdvice.nextTimingIso &&
                      estimate.bookingAdvice.nextTimingTitle && (
                        <CalendarAddButton
                          compact
                          placement="up"
                          label="開始通知を登録"
                          filename={`advice-${estimate.mode}-${query.departDate}.ics`}
                          event={{
                            title: estimate.bookingAdvice.nextTimingTitle,
                            startIso: estimate.bookingAdvice.nextTimingIso,
                            durationMinutes: 25,
                            alarmMinutesBefore: 10,
                            description: `${estimate.bookingAdvice.headline}\n${estimate.bookingAdvice.reason}`,
                            url:
                              estimate.bookingAdvice.nextTimingUrl ??
                              estimate.matchedSale?.officialUrl,
                          }}
                        />
                      )}
                    {estimate.bookingAdvice.nextTimingLabel && (
                      <span className="tabular-nums font-bold text-slate-700">
                        {estimate.bookingAdvice.nextTimingLabel}
                      </span>
                    )}
                  </div>

                  {estimate.matchedSale && (
                    <div className="flex items-center gap-2.5 font-bold">
                      <button
                        type="button"
                        onClick={onJumpToSales}
                        className="text-rose-700 hover:underline"
                      >
                        セール一覧へ →
                      </button>
                      <a
                        href={estimate.matchedSale.officialUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 text-slate-700 hover:text-slate-900 hover:underline"
                      >
                        公式 <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {estimate.mode === 'car' && estimate.available && (
            <div className="mt-4">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onToggleCarSettings}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-100/80 px-3 py-2 text-xs font-bold text-amber-900 transition-colors hover:bg-amber-200/80 sm:text-sm"
                >
                  <Settings2 className="h-4 w-4" />
                  <span>{showCarSettings ? '調整パネルを閉じる' : '車種・燃費・ETC割引を調整'}</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenCarModal}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs font-bold text-amber-900 transition-colors hover:bg-amber-50 sm:text-sm"
                >
                  <span>マイカー登録画面を開く</span>
                </button>
              </div>

              {showCarSettings && (
                <div className="animate-fadeIn mt-2.5 space-y-2.5 rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-slate-700">
                        車種区分
                      </label>
                      <select
                        value={query.carVehicleClass}
                        onChange={(e) =>
                          onChangeQuery((prev) => ({
                            ...prev,
                            carVehicleClass: e.target.value as VehicleClass,
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-bold text-slate-900"
                      >
                        {(Object.keys(VEHICLE_CLASS_META) as VehicleClass[]).map((vc) => (
                          <option key={vc} value={vc}>
                            {VEHICLE_CLASS_META[vc].label} ({VEHICLE_CLASS_META[vc].tollBadge})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-slate-700">
                        油種・燃料
                      </label>
                      <select
                        value={query.carFuelType}
                        onChange={(e) => {
                          const nextFuel = e.target.value as FuelType;
                          const fMeta = FUEL_TYPE_META[nextFuel];
                          onChangeQuery((prev) => ({
                            ...prev,
                            carFuelType: nextFuel,
                            fuelPrice: fMeta.defaultPrice,
                            carFuelEfficiency:
                              nextFuel === 'ev'
                                ? 6.5
                                : prev.carFuelType === 'ev'
                                ? fMeta.defaultEfficiency
                                : prev.carFuelEfficiency,
                          }));
                        }}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-bold text-slate-900"
                      >
                        {(Object.keys(FUEL_TYPE_META) as FuelType[]).map((ft) => (
                          <option key={ft} value={ft}>
                            {FUEL_TYPE_META[ft].label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-slate-700">
                        燃費 ({FUEL_TYPE_META[query.carFuelType].effUnit})
                      </label>
                      <input
                        type="number"
                        min={2}
                        max={60}
                        step={0.5}
                        value={query.carFuelEfficiency}
                        onChange={(e) =>
                          onChangeQuery((prev) => ({
                            ...prev,
                            carFuelEfficiency: Math.max(2, Number(e.target.value) || 16),
                          }))
                        }
                        className="tabular-nums w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-bold text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-slate-700">
                        単価 ({FUEL_TYPE_META[query.carFuelType].priceUnit})
                      </label>
                      <input
                        type="number"
                        min={10}
                        max={300}
                        step={1}
                        value={query.fuelPrice}
                        onChange={(e) =>
                          onChangeQuery((prev) => ({
                            ...prev,
                            fuelPrice: Math.max(10, Number(e.target.value) || 175),
                          }))
                        }
                        className="tabular-nums w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-bold text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-slate-700">
                        ETC割引
                      </label>
                      <select
                        value={query.etcDiscount}
                        onChange={(e) =>
                          onChangeQuery((prev) => ({
                            ...prev,
                            etcDiscount: e.target.value as EtcDiscountMode,
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-1.5 py-1.5 text-xs font-bold text-slate-900"
                      >
                        <option value="holiday">休日 30%OFF</option>
                        <option value="night">深夜 30%OFF</option>
                        <option value="normal">通常料金</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 条件自動入力済みの詳細検索ボタン群 */}
          {estimate.available && (
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
              {estimate.mode === 'flight' && (
                <>
                  <a
                    href={buildGoogleFlightsUrl(hubs, query)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0062E3] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#0048A5]"
                  >
                    <span>Googleフライトで検索（条件入力済）</span>
                    <ExternalLink className="h-4 w-4" />
                  </a>
                  <a
                    href={rakutenPackLink.url}
                    target="_blank"
                    rel="noopener noreferrer sponsored"
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-bold text-slate-700 transition-colors hover:border-[#0062E3] hover:text-[#0062E3]"
                  >
                    <span>
                      {rakutenPackLink.isPrefilled
                        ? '楽天楽パック (PR・条件入力済)'
                        : '楽天楽パック (PR)'}
                    </span>
                    <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                  </a>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      onApplyFlightActual();
                    }}
                    className="mt-1 flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2"
                  >
                    <label
                      htmlFor="flight-actual-price-input"
                      className="text-xs font-bold text-slate-700"
                    >
                      実価格を比較に反映（{query.roundTrip ? '往復' : '片道'}・{query.people}名）
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        id="flight-actual-price-input"
                        type="number"
                        inputMode="numeric"
                        min={100}
                        step={10}
                        value={flightActualInput}
                        onChange={(e) => onChangeFlightActualInput(e.target.value)}
                        placeholder="例: 24560"
                        className="tabular-nums w-28 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-900 outline-none focus:border-[#0062E3] sm:text-sm"
                      />
                      <button
                        type="submit"
                        className="rounded-lg bg-[#0B2545] px-3 py-1 text-xs font-bold text-white transition-colors hover:bg-[#0062E3]"
                      >
                        反映
                      </button>
                      {appliedActualFlightYen !== null && (
                        <button
                          type="button"
                          onClick={onResetFlightActual}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-100"
                        >
                          相場に戻す
                        </button>
                      )}
                    </div>
                  </form>
                </>
              )}

              {estimate.mode === 'shinkansen' && (
                <>
                  <a
                    href={buildYahooTransitRailUrl(hubs, toPlace, query)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#115E59]"
                  >
                    <span>Yahoo!路線で時刻・運賃を見る（条件入力済）</span>
                    <ExternalLink className="h-4 w-4" />
                  </a>
                  {estimate.label.includes('新幹線') && (
                    <>
                      <a
                        href="https://smart-ex.jp/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-bold text-slate-700 transition-colors hover:border-[#0F766E] hover:text-[#0F766E]"
                      >
                        <span>スマートEX</span>
                        <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                      </a>
                      <a
                        href="https://www.eki-net.com/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-bold text-slate-700 transition-colors hover:border-[#0F766E] hover:text-[#0F766E]"
                      >
                        <span>えきねっと</span>
                        <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                      </a>
                    </>
                  )}
                </>
              )}

              {estimate.mode === 'bus' && (
                <div className="flex w-full flex-col gap-2">
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={bushikakuBusLink.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#4338CA] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#3730A3]"
                    >
                      <span>
                        {bushikakuBusLink.isPrefilled
                          ? 'バス比較なびで全社比較（条件入力済）'
                          : 'バス比較なびで全国検索'}
                      </span>
                      <ExternalLink className="h-4 w-4" />
                    </a>
                    <a
                      href={rakutenBusLink.url}
                      target="_blank"
                      rel="noopener noreferrer sponsored"
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-bold text-slate-700 transition-colors hover:border-[#4338CA] hover:text-[#4338CA]"
                    >
                      <span>
                        {rakutenBusLink.isPrefilled
                          ? '楽天高速バス (PR・条件入力済)'
                          : '楽天高速バス (PR)'}
                      </span>
                      <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                    </a>
                    <a
                      href={buildYahooTransitBusUrl(hubs, toPlace, query)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-bold text-slate-700 transition-colors hover:border-[#4338CA] hover:text-[#4338CA]"
                    >
                      <span>Yahoo!路線（高速バス・条件入力済）</span>
                      <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                    </a>
                  </div>
                  {(bushikakuBusLink.shiftedDateLabel || rakutenBusLink.shiftedDateLabel) && (
                    <p className="text-[11px] font-medium text-amber-700">
                      ※出発日が発売前のため、直近の同曜日（{bushikakuBusLink.shiftedDateLabel || rakutenBusLink.shiftedDateLabel}）の運行便・標準料金で表示します（地方路線は楽天未掲載の場合あり）
                    </p>
                  )}
                </div>
              )}

              {estimate.mode === 'car' && (
                <div className="flex w-full flex-col gap-2">
                  {venueFacilities && (
                    <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-[11px] leading-relaxed text-amber-950">
                      <span className="font-extrabold">現地サポート：</span>
                      {venueFacilities.ics.length > 0 && (
                        <span className="mr-2">
                          最寄りIC={venueFacilities.ics.map((x) => `${x.name}(${x.km}km)`).join('・')}
                        </span>
                      )}
                      {venueFacilities.restAreas.length > 0 && (
                        <span className="mr-2">
                          ／ 道の駅・SA={venueFacilities.restAreas[0].name}({venueFacilities.restAreas[0].km}km)
                        </span>
                      )}
                      {venueFacilities.onsens.length > 0 && (
                        <span className="mr-2">
                          ／ 温泉={venueFacilities.onsens[0].name}({venueFacilities.onsens[0].km}km)
                        </span>
                      )}
                      {venueFacilities.conveniences && venueFacilities.conveniences.length > 0 ? (
                        <span>
                          ／ コンビニ={venueFacilities.conveniences[0].name}({venueFacilities.conveniences[0].km}km)
                          {venueFacilities.conveniences[0].km >= 3 ? ' ※会場周辺に少ないため事前調達推奨' : ''}
                        </span>
                      ) : (
                        <span>／ ※会場周辺15km圏内にコンビニなし（事前調達推奨）</span>
                      )}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2">
                  <a
                    href={buildGoogleMapsDrivingUrl(fromPlace, toPlace)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#D97706] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#B45309]"
                  >
                    <span>Googleマップでルート表示（条件入力済）</span>
                    <ExternalLink className="h-4 w-4" />
                  </a>
                  <a
                    href={DRIVEPLAZA_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-bold text-slate-700 transition-colors hover:border-[#D97706] hover:text-[#B45309]"
                  >
                    <span>ドラぷら高速料金検索</span>
                    <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                  </a>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {estimate.cautionNote && (
        <div className="border-t border-slate-100 bg-slate-50/80 px-5 py-3 text-xs text-slate-600">
          ※ {estimate.cautionNote}
        </div>
      )}
    </div>
  );
};
