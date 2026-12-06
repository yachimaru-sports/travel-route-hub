import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Award,
  Bus,
  CalendarClock,
  CalendarDays,
  Car,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  ExternalLink,
  Home,
  Hotel,
  MapPin,
  Navigation,
  Plane,
  Settings2,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Train,
  X,
  Zap,
} from 'lucide-react';
import {
  CarProfile,
  EtcDiscountMode,
  PlacePoint,
  TransportMode,
  TravelSale,
  TripQuery,
  VehicleClass,
} from '../types';
import {
  formatCarProfileBadge,
  VEHICLE_CLASS_META,
} from '../utils/carProfile';
import { calcDistanceKm, selectActiveHubs } from '../utils/hubResolver';
import { lookupVenueFacilities, preloadRoadChunkForPlace } from '../utils/osrmLookup';
import {
  BOOKING_ADVICE_STYLE,
  calculateHubTransportEstimates,
  formatYen,
  getQuickLeadDateOptions,
} from '../utils/transportCalculator';
import {
  addDaysYmd,
  calculateReleaseDates,
  formatJpDateWithWeekday,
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

interface MobileTravelViewProps {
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

const MOBILE_MODE_META: Record<
  TransportMode,
  {
    short: string;
    icon: React.ReactNode;
    whiteIcon: React.ReactNode;
    headerBg: string;
    activeTile: string;
    priceColor: string;
  }
> = {
  flight: {
    short: '飛行機',
    icon: <Plane className="h-4 w-4 text-[#0284C7]" />,
    whiteIcon: <Plane className="h-4 w-4 text-white" />,
    headerBg: 'bg-gradient-to-r from-[#0284C7] to-[#0369A1]',
    activeTile: 'border-[#0284C7] bg-sky-50/90 ring-2 ring-[#0284C7]/25',
    priceColor: 'text-[#0369A1]',
  },
  shinkansen: {
    short: 'JR・新幹線',
    icon: <Train className="h-4 w-4 text-[#0F766E]" />,
    whiteIcon: <Train className="h-4 w-4 text-white" />,
    headerBg: 'bg-gradient-to-r from-[#0F766E] to-[#115E59]',
    activeTile: 'border-[#0F766E] bg-teal-50/90 ring-2 ring-[#0F766E]/25',
    priceColor: 'text-[#0F766E]',
  },
  bus: {
    short: '高速バス',
    icon: <Bus className="h-4 w-4 text-[#4338CA]" />,
    whiteIcon: <Bus className="h-4 w-4 text-white" />,
    headerBg: 'bg-gradient-to-r from-[#4338CA] to-[#3730A3]',
    activeTile: 'border-[#4338CA] bg-indigo-50/90 ring-2 ring-[#4338CA]/25',
    priceColor: 'text-[#4338CA]',
  },
  car: {
    short: 'マイカー',
    icon: <Car className="h-4 w-4 text-[#D97706]" />,
    whiteIcon: <Car className="h-4 w-4 text-white" />,
    headerBg: 'bg-gradient-to-r from-[#D97706] to-[#B45309]',
    activeTile: 'border-[#D97706] bg-amber-50/90 ring-2 ring-[#D97706]/25',
    priceColor: 'text-[#B45309]',
  },
};

export const MobileTravelView: React.FC<MobileTravelViewProps> = ({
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
  const [isConditionOpen, setIsConditionOpen] = useState(false);
  const [isHubSelectOpen, setIsHubSelectOpen] = useState(false);
  const [isReleaseOpen, setIsReleaseOpen] = useState(false);
  const [isBookingOpen, setIsBookingOpen] = useState(false);
  const [showCarSettings, setShowCarSettings] = useState(false);
  const [justSavedHome, setJustSavedHome] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [flightActualInput, setFlightActualInput] = useState('');
  const [appliedActualFlightYen, setAppliedActualFlightYen] = useState<number | null>(null);
  const [selectedMode, setSelectedMode] = useState<TransportMode | null>(null);

  const { fromPlace, toPlace } = query;

  // ルート・日程・人数・発着空港が変わったら入力済みの実価格をリセット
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

  const { cheapestEst, fastestEst } = useMemo(() => {
    const avail = estimates.filter((e) => e.available);
    const minP = avail.length > 0 ? Math.min(...avail.map((e) => e.totalPriceYen)) : null;
    const minD = avail.length > 0 ? Math.min(...avail.map((e) => e.durationMinutes)) : null;
    return {
      cheapestEst: minP !== null ? avail.find((e) => e.totalPriceYen === minP) ?? null : null,
      fastestEst: minD !== null ? avail.find((e) => e.durationMinutes === minD) ?? null : null,
    };
  }, [estimates]);

  const activeMode: TransportMode = useMemo(() => {
    if (selectedMode && estimates.some((e) => e.mode === selectedMode)) {
      return selectedMode;
    }
    return cheapestEst?.mode || estimates.find((e) => e.available)?.mode || 'shinkansen';
  }, [selectedMode, cheapestEst, estimates]);

  const activeEstimate = useMemo(
    () => estimates.find((e) => e.mode === activeMode) || estimates[0],
    [estimates, activeMode]
  );

  const returnDate = useMemo(
    () => addDaysYmd(query.departDate, Math.max(0, query.nights)),
    [query.departDate, query.nights]
  );

  const quickLeadDates = useMemo(() => getQuickLeadDateOptions(), []);
  const upcomingHolidays = useMemo(() => getUpcomingHolidayPeaks().slice(0, 3), []);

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

  const isUsingSavedHome =
    fromPlace.name === homePlace.name && fromPlace.prefecture === homePlace.prefecture;

  const tripFactor = query.roundTrip ? 2 : 1;
  const carHighwayRatio = useMemo(() => {
    if (!activeEstimate?.carBreakdown) return 50;
    const hw = activeEstimate.carBreakdown.highwayFeeOneWay * tripFactor;
    const gas = activeEstimate.carBreakdown.gasolineFeeOneWay * tripFactor;
    const sum = hw + gas;
    return sum > 0 ? Math.round((hw / sum) * 100) : 50;
  }, [activeEstimate?.carBreakdown, tripFactor]);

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
      await navigator.clipboard.writeText(buildShareUrl(query));
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // ignore
    }
  };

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

  const activeMeta = MOBILE_MODE_META[activeEstimate.mode];

  return (
    <div className="pb-2">
      {/* スマホ専用・シネマティック透過ヒーロー＆ルート要約 */}
      <section className="relative overflow-hidden px-3 pb-7 pt-2.5 text-white">
        <HeroBackdrop watermarkText="MOBILE ROUTE" />
        <div className="relative z-10 space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#071A33]/55 px-2 py-0.5 text-sky-100 ring-1 ring-white/25 backdrop-blur-md">
              <MapPin className="h-3 w-3 text-sky-300" />
              <span className="tabular-nums">直線 {straightKm.toLocaleString()}km</span>
            </span>
            {nextUpcomingRelease && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#071A33]/55 px-2 py-0.5 text-teal-100 ring-1 ring-teal-300/40 backdrop-blur-md">
                <CalendarClock className="h-3 w-3 text-teal-300" />
                <span className="tabular-nums">
                  予約開始まで あと{nextUpcomingRelease.daysUntilOpen}日
                </span>
              </span>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h1 className="truncate text-base font-extrabold tracking-tight text-white drop-shadow-[0_2px_8px_rgba(4,14,30,0.55)]">
                {fromPlace.name} ⇄ {toPlace.name}
              </h1>
              <p className="tabular-nums text-[11px] font-semibold text-sky-100/95">
                {query.roundTrip
                  ? query.nights > 0
                    ? `${formatJpDateWithWeekday(query.departDate).slice(5)} → ${formatJpDateWithWeekday(returnDate).slice(5)}（${query.nights}泊・往復・${query.people}名）`
                    : `${formatJpDateWithWeekday(query.departDate).slice(5)}（日帰り往復・${query.people}名）`
                  : `${formatJpDateWithWeekday(query.departDate).slice(5)}（片道・${query.people}名）`}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setIsConditionOpen((prev) => !prev)}
              aria-expanded={isConditionOpen}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-white px-2.5 py-1.5 text-xs font-extrabold text-[#0B2545] shadow-md transition-colors hover:bg-sky-50"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#0062E3]" />
              <span>{isConditionOpen ? '閉じる' : '条件変更'}</span>
            </button>
          </div>
        </div>
      </section>

      <div className="relative z-20 -mt-3.5 space-y-2.5 px-3">
        {/* 折りたたみ式：条件変更パネル */}
        {isConditionOpen && (
          <section className="surface-card animate-fadeIn space-y-2 p-3">
            {/* 自宅＆マイカー */}
            <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 pb-2">
              <button
                type="button"
                onClick={onOpenHomeModal}
                className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
              >
                <Home className="h-3 w-3 text-emerald-600" />
                <span>自宅：{homePlace.name}</span>
                <span className="rounded bg-white/90 px-1 py-0.5 text-[10px] font-extrabold text-emerald-700">
                  変更
                </span>
              </button>
              {!isUsingSavedHome ? (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeQuery((prev) => ({
                        ...prev,
                        fromPlace: homePlace,
                        hubOverrides: {},
                      }))
                    }
                    className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700"
                  >
                    自宅に戻す
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSaveHomePlace(fromPlace);
                      setJustSavedHome(true);
                      setTimeout(() => setJustSavedHome(false), 1800);
                    }}
                    className="rounded-lg bg-emerald-600 px-2 py-0.5 text-[11px] font-bold text-white"
                  >
                    自宅保存
                  </button>
                </>
              ) : justSavedHome ? (
                <span className="text-[11px] font-bold text-emerald-700">✓ 更新済</span>
              ) : null}

              <button
                type="button"
                onClick={onOpenCarModal}
                className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-900"
              >
                <Car className="h-3 w-3 text-[#D97706]" />
                <span>{formatCarProfileBadge(carProfile)}</span>
              </button>
            </div>

            {/* 出発地・入替・目的地 */}
            <div className="space-y-2">
              <PlaceAutocompleteInput
                id="mobile-from-place"
                label="出発地（自宅・最寄り）"
                placeholder="例：東広島市、広島駅"
                value={fromPlace}
                mode="origin"
                compact
                onSelect={(place) =>
                  onChangeQuery((prev) => ({
                    ...prev,
                    fromPlace: place,
                    hubOverrides: {},
                  }))
                }
              />

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleSwap}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-700"
                >
                  <ArrowLeftRight className="h-3 w-3 text-[#0062E3]" />
                  <span>出発地と目的地を入替</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyShareUrl}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700"
                >
                  {copiedUrl ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-600" />
                      <span>URLコピー済</span>
                    </>
                  ) : (
                    <>
                      <Share2 className="h-3 w-3 text-slate-500" />
                      <span>条件URL</span>
                    </>
                  )}
                </button>
              </div>

              <PlaceAutocompleteInput
                id="mobile-to-place"
                label="本来の目的地"
                placeholder="例：品川駅、白馬村、軽井沢"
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

            {/* 最近の目的地 */}
            {destinationHistory.length > 0 && (
              <div className="flex flex-wrap items-center gap-1 border-t border-slate-100 pt-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600">
                  <Clock className="h-3 w-3 text-slate-400" />
                  履歴：
                </span>
                {destinationHistory.slice(0, 5).map((item) => {
                  const active =
                    toPlace.name === item.name && toPlace.prefecture === item.prefecture;
                  return (
                    <span
                      key={`${item.prefecture}-${item.name}`}
                      className={`inline-flex items-center overflow-hidden rounded-full text-[11px] font-bold ${
                        active ? 'bg-[#0062E3] text-white' : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onChangeQuery((prev) => ({
                            ...prev,
                            toPlace: item,
                            hubOverrides: {},
                          }));
                          onRecordDestination(item);
                        }}
                        className="py-0.5 pl-2 pr-1"
                      >
                        {item.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveDestinationHistory(item)}
                        aria-label={`${item.name}を履歴から削除`}
                        className="py-0.5 pl-0.5 pr-1.5 opacity-75 hover:opacity-100"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </span>
                  );
                })}
                <button
                  type="button"
                  onClick={onClearDestinationHistory}
                  className="ml-auto text-[11px] font-semibold text-slate-500 underline"
                >
                  クリア
                </button>
              </div>
            )}

            {/* 日付・行程・泊数・人数（2行の密なグリッド） */}
            <div className="grid grid-cols-12 gap-2">
              <div className="col-span-7">
                <label
                  htmlFor="mobile-depart-date"
                  className="mb-0.5 block text-[11px] font-bold text-slate-700"
                >
                  出発日（往路）
                </label>
                <input
                  id="mobile-depart-date"
                  type="date"
                  value={query.departDate}
                  onChange={(e) =>
                    onChangeQuery((prev) => ({
                      ...prev,
                      departDate: e.target.value || prev.departDate,
                    }))
                  }
                  className="tabular-nums h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-slate-900"
                />
              </div>

              <div className="col-span-5">
                <span className="mb-0.5 block text-[11px] font-bold text-slate-700">行程</span>
                <div className="grid h-9 grid-cols-2 rounded-xl border border-slate-200 bg-slate-100 p-0.5">
                  <button
                    type="button"
                    onClick={() => onChangeQuery((prev) => ({ ...prev, roundTrip: true }))}
                    className={`rounded-lg text-xs font-bold ${
                      query.roundTrip ? 'bg-[#0062E3] text-white shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    往復
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeQuery((prev) => ({ ...prev, roundTrip: false }))}
                    className={`rounded-lg text-xs font-bold ${
                      !query.roundTrip ? 'bg-[#0062E3] text-white shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    片道
                  </button>
                </div>
              </div>

              <div className="col-span-6">
                <label
                  htmlFor="mobile-nights"
                  className="mb-0.5 block text-[11px] font-bold text-slate-700"
                >
                  泊数
                </label>
                <select
                  id="mobile-nights"
                  value={query.nights}
                  onChange={(e) =>
                    onChangeQuery((prev) => ({ ...prev, nights: Number(e.target.value) }))
                  }
                  className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-slate-900"
                >
                  <option value={0}>日帰り</option>
                  {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                    <option key={n} value={n}>
                      {n}泊{n + 1}日
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-span-6">
                <label
                  htmlFor="mobile-people"
                  className="mb-0.5 block text-[11px] font-bold text-slate-700"
                >
                  人数
                </label>
                <select
                  id="mobile-people"
                  value={query.people}
                  onChange={(e) =>
                    onChangeQuery((prev) => ({ ...prev, people: Number(e.target.value) }))
                  }
                  className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-slate-900"
                >
                  {[1, 2, 3, 4, 5, 6].map((p) => (
                    <option key={p} value={p}>
                      {p}人
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-span-12 flex flex-wrap items-center gap-1">
                <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-slate-600">
                  <CalendarDays className="h-3 w-3 text-[#0F766E]" />
                  時期：
                </span>
                {quickLeadDates.map((opt) => {
                  const active = query.departDate === opt.date;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeQuery((prev) => ({ ...prev, departDate: opt.date }))}
                      className={`tabular-nums rounded-full border px-2 py-0.5 text-[11px] font-extrabold ${
                        active
                          ? 'border-[#0B2545] bg-[#0B2545] text-white'
                          : 'border-sky-200 bg-sky-50 text-[#0369A1]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
                {upcomingHolidays.map((peak) => {
                  const [, mStr, dStr] = peak.targetDate.split('-');
                  const active = query.departDate === peak.targetDate;
                  return (
                    <button
                      key={peak.id}
                      type="button"
                      onClick={() =>
                        onChangeQuery((prev) => ({ ...prev, departDate: peak.targetDate }))
                      }
                      className={`tabular-nums rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        active ? 'bg-[#0062E3] text-white' : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {peak.seasonTag} {Number(mStr)}/{Number(dStr)}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsConditionOpen(false)}
              className="w-full rounded-xl bg-[#0B2545] py-2.5 text-xs font-extrabold text-white shadow-sm sm:text-sm"
            >
              この条件で比較を見る
            </button>
          </section>
        )}

        {/* 2列サマリー＆4交通 2x2 比較タイル */}
        <section className="surface-card space-y-2 p-2.5">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-teal-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                <Award className="h-3 w-3" />
                最安目安
              </span>
              <div className="mt-0.5 flex items-baseline justify-between gap-1">
                <span className="text-xs font-extrabold text-slate-800">
                  {cheapestEst ? MOBILE_MODE_META[cheapestEst.mode].short : '—'}
                </span>
                <span className="tabular-nums text-base font-black text-[#0F766E]">
                  {cheapestEst ? formatYen(cheapestEst.totalPriceYen) : '—'}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#0062E3] px-2 py-0.5 text-[10px] font-extrabold text-white">
                <Zap className="h-3 w-3" />
                最速目安
              </span>
              <div className="mt-0.5 flex items-baseline justify-between gap-1">
                <span className="text-xs font-extrabold text-slate-800">
                  {fastestEst ? MOBILE_MODE_META[fastestEst.mode].short : '—'}
                </span>
                <span className="tabular-nums text-base font-black text-[#0369A1]">
                  {fastestEst ? fastestEst.durationLabel : '—'}
                </span>
              </div>
            </div>
          </div>

          {query.nights > 0 && (
            <div className="flex items-center justify-between rounded-lg border border-blue-200/80 bg-blue-50/70 px-2.5 py-1 text-[11px] font-bold text-slate-800">
              <span>
                宿代目安（{query.nights}泊・{query.people}名）：
                <strong className="tabular-nums text-[#0062E3]">
                  約{formatYen(query.nights * query.people * 9000)}〜
                </strong>
              </span>
              <button
                type="button"
                onClick={() => setIsBookingOpen(true)}
                className="text-[11px] font-extrabold text-[#0062E3] underline"
              >
                宿を見る
              </button>
            </div>
          )}

          {/* 4交通 2x2 タップタイル */}
          <div className="grid grid-cols-2 gap-1.5">
            {estimates.map((est) => {
              const meta = MOBILE_MODE_META[est.mode];
              const isSelected = activeEstimate.mode === est.mode;
              const isCheapest = est.available && cheapestEst?.mode === est.mode;
              const isFastest = est.available && fastestEst?.mode === est.mode;

              return (
                <button
                  key={est.mode}
                  type="button"
                  onClick={() => setSelectedMode(est.mode)}
                  aria-pressed={isSelected}
                  className={`flex flex-col justify-between rounded-xl border p-2 text-left transition-all ${
                    isSelected
                      ? meta.activeTile
                      : est.available
                      ? 'border-slate-200 bg-white hover:border-slate-300'
                      : 'border-slate-200 bg-slate-50 opacity-75'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1 text-xs font-extrabold text-slate-800">
                      {meta.icon}
                      <span>{meta.short}</span>
                    </span>
                    <div className="flex items-center gap-0.5">
                      {isCheapest && (
                        <span className="rounded bg-amber-300 px-1 py-0.5 text-[10px] font-black leading-none text-[#0B2545]">
                          安
                        </span>
                      )}
                      {isFastest && (
                        <span className="rounded bg-[#0062E3] px-1 py-0.5 text-[10px] font-black leading-none text-white">
                          速
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-1 space-y-1">
                    {est.available ? (
                      <>
                        <div className="flex items-baseline justify-between gap-1">
                          <span
                            className={`tabular-nums text-sm font-black leading-tight ${meta.priceColor}`}
                          >
                            {est.isActualPrice
                              ? formatYen(est.totalPriceYen)
                              : `${formatYen(est.totalPriceYen)}〜`}
                          </span>
                          <span className="tabular-nums text-[10px] font-semibold text-slate-600">
                            {est.durationLabel}
                          </span>
                        </div>
                        {est.bookingAdvice && (
                          <div className="flex items-center">
                            <span
                              className={`max-w-full truncate rounded border px-1.5 py-0.5 text-[10px] font-extrabold leading-none ${BOOKING_ADVICE_STYLE[est.bookingAdvice.action].tile}`}
                            >
                              {est.bookingAdvice.verdictBadge}
                            </span>
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="text-[11px] font-extrabold text-slate-500">
                        {est.headline}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* 海外エリア対象外バナー */}
        {estimates.every((e) => !e.available && e.headline === '海外・対象外') && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-sky-300 bg-sky-50/95 p-3 text-sky-900 shadow-xs">
            <Plane className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
            <div className="text-xs">
              <div className="font-extrabold text-sky-950">
                海外目的地のため国内移動比較の対象外です
              </div>
              <div className="mt-0.5 text-[11px] font-medium leading-relaxed text-sky-800">
                目的地（{toPlace.name}）は海外エリアのため、国内交通の比較は行いません。
              </div>
            </div>
          </div>
        )}

        {/* 近距離・車推奨判定バナー（飛行機・JR・バスが対象外で車のみ利用可能な場合） */}
        {estimates.some((e) => e.mode === 'car' && e.available) &&
          estimates.filter((e) => e.mode !== 'car' && e.available).length === 0 && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50/95 p-3 text-amber-900 shadow-xs">
            <Car className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div className="text-xs">
              <div className="font-extrabold text-amber-950">
                近距離エリア判定：自家用車またはJR在来線が最適です
              </div>
              <div className="mt-0.5 text-[11px] font-medium leading-relaxed text-amber-800">
                新幹線・飛行機・高速バスの運行区間外です。自家用車（マイカー）での直行が最もスムーズです。
              </div>
            </div>
          </div>
        )}

        {/* 選択中交通手段の詳細＆拠点切替＆予約アクションカード */}
        <section className="surface-glass-card overflow-hidden rounded-2xl border border-white/65">
          <div
            className={`flex items-center justify-between gap-2 px-3.5 py-2 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] ${
              activeEstimate.available ? activeMeta.headerBg : 'bg-slate-500'
            }`}
          >
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/15">
                {activeMeta.whiteIcon}
              </span>
              <div>
                <h2 className="text-sm font-extrabold text-white">{activeEstimate.label}</h2>
                <p className="tabular-nums text-[11px] font-bold text-white/90">
                  合計目安: {activeEstimate.durationLabel}
                </p>
              </div>
            </div>
            {activeEstimate.available && cheapestEst?.mode === activeEstimate.mode && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-300 px-2 py-0.5 text-[11px] font-black text-[#0B2545]">
                <Award className="h-3 w-3" />
                最安目安
              </span>
            )}
          </div>

          <div className="space-y-2 p-3">
            {(activeEstimate.routeSummary || activeEstimate.mode !== 'car') && (
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                {activeEstimate.routeSummary && (
                  <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-bold text-slate-800">
                    <Navigation className="h-3 w-3 shrink-0 text-slate-500" />
                    <span>{activeEstimate.routeSummary}</span>
                  </div>
                )}
                {activeEstimate.mode !== 'car' && (
                  <button
                    type="button"
                    onClick={() => setIsHubSelectOpen((p) => !p)}
                    aria-expanded={isHubSelectOpen}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-[#0062E3] hover:bg-sky-50"
                  >
                    <span>{isHubSelectOpen ? '拠点閉じる' : '拠点変更'}</span>
                    <ChevronDown
                      className={`h-3 w-3 transition-transform ${
                        isHubSelectOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                )}
              </div>
            )}

            {activeEstimate.available ? (
              <>
                <div className="flex flex-wrap items-baseline gap-1.5">
                  <div className={`tabular-nums text-2xl font-black ${activeMeta.priceColor}`}>
                    {activeEstimate.headline}
                  </div>
                  <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                    {query.roundTrip ? '往復合計' : '片道'}{query.people > 1 ? `（${query.people}人分）` : '（1人）'}
                  </span>
                  {activeEstimate.isActualPrice ? (
                    <span className="rounded-full border border-emerald-300 bg-emerald-100 px-2 py-0.5 text-[11px] font-extrabold text-emerald-800">
                      実価格反映中
                    </span>
                  ) : (
                    activeEstimate.priceTierLabel && (
                      <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-extrabold text-slate-700">
                        {activeEstimate.priceTierLabel}
                      </span>
                    )
                  )}
                </div>
                {activeEstimate.regularTotalPriceYen &&
                  activeEstimate.regularTotalPriceYen - activeEstimate.totalPriceYen >= 1000 &&
                  !activeEstimate.isActualPrice && (
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="tabular-nums text-slate-400 line-through">
                        通常目安 {formatYen(activeEstimate.regularTotalPriceYen)}
                      </span>
                      <span className="tabular-nums rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-800">
                        約{formatYen(activeEstimate.regularTotalPriceYen - activeEstimate.totalPriceYen)}お得
                      </span>
                    </div>
                  )}
                <p className="text-xs font-bold text-slate-700">{activeEstimate.subline}</p>
                {activeEstimate.pricingBasisLabel && (
                  <div className="rounded-lg border border-sky-200/80 bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-sky-900">
                    算出根拠：{activeEstimate.pricingBasisLabel}
                  </div>
                )}
              </>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-base font-black text-slate-700">{activeEstimate.headline}</div>
                <p className="mt-1 text-xs font-semibold text-slate-600">
                  {activeEstimate.unavailableReason}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">{activeEstimate.subline}</p>
                {activeEstimate.alternativeFlightPair && (
                  <button
                    type="button"
                    onClick={() => {
                      const alt = activeEstimate.alternativeFlightPair!;
                      onChangeQuery((prev) => ({
                        ...prev,
                        hubOverrides: {
                          ...prev.hubOverrides,
                          fromAirportCode: alt.fromCode,
                          toAirportCode: alt.toCode,
                        },
                      }));
                    }}
                    className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0284C7] px-3 py-1.5 text-xs font-bold text-white"
                  >
                    <Plane className="h-3.5 w-3.5" />
                    <span>
                      代替空港（{activeEstimate.alternativeFlightPair.fromName} ⇄{' '}
                      {activeEstimate.alternativeFlightPair.toName}）へ切替
                    </span>
                  </button>
                )}
              </div>
            )}

            {/* 別空港LCC切替 */}
            {activeEstimate.mode === 'flight' &&
              activeEstimate.lccAlternativePair &&
              activeEstimate.available && (
                <button
                  type="button"
                  onClick={() => {
                    const alt = activeEstimate.lccAlternativePair!;
                    onChangeQuery((prev) => ({
                      ...prev,
                      hubOverrides: {
                        ...prev.hubOverrides,
                        fromAirportCode: alt.fromCode,
                        toAirportCode: alt.toCode,
                      },
                    }));
                  }}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-xs font-bold text-[#0369A1]"
                >
                  <Plane className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    別空港LCCあり：{activeEstimate.lccAlternativePair.fromName} (
                    {activeEstimate.lccAlternativePair.fromCode}) ⇄{' '}
                    {activeEstimate.lccAlternativePair.toName} (
                    {activeEstimate.lccAlternativePair.toCode}) へ切替
                  </span>
                </button>
              )}

            {/* 該当手段の発着拠点切替（折りたたみ式） */}
            {isHubSelectOpen && activeEstimate.mode === 'flight' && (
              <div className="animate-fadeIn grid grid-cols-1 gap-1.5 rounded-xl border border-sky-100 bg-sky-50/50 p-2.5">
                <span className="text-[11px] font-extrabold text-[#0369A1]">利用空港を切替</span>
                <select
                  aria-label="出発側最寄り空港"
                  value={hubs.fromAirport.node.code}
                  onChange={(e) =>
                    onChangeQuery((prev) => ({
                      ...prev,
                      hubOverrides: { ...prev.hubOverrides, fromAirportCode: e.target.value },
                    }))
                  }
                  className="w-full rounded-lg border border-sky-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900"
                >
                  {hubs.fromCandidates.airports.map((c) => (
                    <option key={c.node.code} value={c.node.code}>
                      発：{c.node.name} ({c.node.code}) · 約{c.accessMinutes}分
                    </option>
                  ))}
                </select>
                <select
                  aria-label="目的地側最寄り空港"
                  value={hubs.toAirport.node.code}
                  onChange={(e) =>
                    onChangeQuery((prev) => ({
                      ...prev,
                      hubOverrides: { ...prev.hubOverrides, toAirportCode: e.target.value },
                    }))
                  }
                  className="w-full rounded-lg border border-sky-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900"
                >
                  {hubs.toCandidates.airports.map((c) => (
                    <option key={c.node.code} value={c.node.code}>
                      着：{c.node.name} ({c.node.code}) · 約{c.accessMinutes}分
                    </option>
                  ))}
                </select>
              </div>
            )}

            {isHubSelectOpen && activeEstimate.mode === 'shinkansen' && (
              <div className="animate-fadeIn grid grid-cols-1 gap-1.5 rounded-xl border border-teal-100 bg-teal-50/50 p-2.5">
                <span className="text-[11px] font-extrabold text-[#0F766E]">利用駅を切替</span>
                <select
                  aria-label="出発側最寄り主要駅"
                  value={hubs.fromStation.node.id}
                  onChange={(e) =>
                    onChangeQuery((prev) => ({
                      ...prev,
                      hubOverrides: { ...prev.hubOverrides, fromStationId: e.target.value },
                    }))
                  }
                  className="w-full rounded-lg border border-teal-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900"
                >
                  {hubs.fromCandidates.stations.map((c) => (
                    <option key={c.node.id} value={c.node.id}>
                      発：{c.node.name} · 約{c.accessMinutes}分
                    </option>
                  ))}
                </select>
                <select
                  aria-label="目的地側最寄り主要駅"
                  value={hubs.toStation.node.id}
                  onChange={(e) =>
                    onChangeQuery((prev) => ({
                      ...prev,
                      hubOverrides: { ...prev.hubOverrides, toStationId: e.target.value },
                    }))
                  }
                  className="w-full rounded-lg border border-teal-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900"
                >
                  {hubs.toCandidates.stations.map((c) => (
                    <option key={c.node.id} value={c.node.id}>
                      着：{c.node.name} · 約{c.accessMinutes}分
                    </option>
                  ))}
                </select>
              </div>
            )}

            {isHubSelectOpen && activeEstimate.mode === 'bus' && (
              <div className="animate-fadeIn grid grid-cols-1 gap-1.5 rounded-xl border border-indigo-100 bg-indigo-50/50 p-2.5">
                <span className="text-[11px] font-extrabold text-[#4338CA]">
                  利用バスターミナルを切替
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
                  className="w-full rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900"
                >
                  {hubs.fromCandidates.busHubs.map((c) => (
                    <option key={c.node.id} value={c.node.id}>
                      発：{c.node.name} · 約{c.accessMinutes}分
                    </option>
                  ))}
                </select>
                <select
                  aria-label="目的地側バスターミナル"
                  value={hubs.toBusHub.node.id}
                  onChange={(e) =>
                    onChangeQuery((prev) => ({
                      ...prev,
                      hubOverrides: { ...prev.hubOverrides, toBusHubId: e.target.value },
                    }))
                  }
                  className="w-full rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900"
                >
                  {hubs.toCandidates.busHubs.map((c) => (
                    <option key={c.node.id} value={c.node.id}>
                      着：{c.node.name} · 約{c.accessMinutes}分
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* 車の内訳とクイック調整 */}
            {activeEstimate.mode === 'car' &&
              activeEstimate.available &&
              activeEstimate.carBreakdown && (
                <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50/60 p-2.5">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                    <span className="text-amber-800">
                      高速代 {carHighwayRatio}%（
                      {formatYen(activeEstimate.carBreakdown.highwayFeeOneWay * tripFactor)}）
                    </span>
                    <span>
                      {activeEstimate.carBreakdown.fuelUnitLabel} {100 - carHighwayRatio}%（
                      {formatYen(activeEstimate.carBreakdown.gasolineFeeOneWay * tripFactor)}）
                    </span>
                  </div>
                  <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-200">
                    <div className="bg-amber-500" style={{ width: `${carHighwayRatio}%` }} />
                    <div className="bg-slate-700" style={{ width: `${100 - carHighwayRatio}%` }} />
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => setShowCarSettings((p) => !p)}
                      className="inline-flex items-center gap-1 rounded-lg bg-amber-200/80 px-2.5 py-1 text-xs font-bold text-amber-950"
                    >
                      <Settings2 className="h-3.5 w-3.5" />
                      <span>{showCarSettings ? '調整を閉じる' : '車種・燃費・ETC調整'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={onOpenCarModal}
                      className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-xs font-bold text-amber-900"
                    >
                      マイカー登録画面
                    </button>
                  </div>

                  {showCarSettings && (
                    <div className="grid grid-cols-2 gap-2 border-t border-amber-200/80 pt-2">
                      <select
                        aria-label="車種区分"
                        value={query.carVehicleClass}
                        onChange={(e) =>
                          onChangeQuery((prev) => ({
                            ...prev,
                            carVehicleClass: e.target.value as VehicleClass,
                          }))
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-bold"
                      >
                        {(Object.keys(VEHICLE_CLASS_META) as VehicleClass[]).map((vc) => (
                          <option key={vc} value={vc}>
                            {VEHICLE_CLASS_META[vc].label}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label="ETC割引"
                        value={query.etcDiscount}
                        onChange={(e) =>
                          onChangeQuery((prev) => ({
                            ...prev,
                            etcDiscount: e.target.value as EtcDiscountMode,
                          }))
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-bold"
                      >
                        <option value="holiday">休日 30%OFF</option>
                        <option value="night">深夜 30%OFF</option>
                        <option value="normal">通常料金</option>
                      </select>
                      <input
                        type="number"
                        aria-label="燃費"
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
                        className="tabular-nums rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-bold"
                      />
                      <input
                        type="number"
                        aria-label="燃料単価"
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
                        className="tabular-nums rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-bold"
                      />
                    </div>
                  )}
                </div>
              )}

            {activeEstimate.lastMileNote && (
              <div className="rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-600">
                {activeEstimate.lastMileNote.split(' / ').map((part, idx) => (
                  <div key={idx}>{part}</div>
                ))}
                {activeEstimate.mode !== 'car' && venueFacilities?.conveniences && venueFacilities.conveniences.length > 0 && (
                  <div className="mt-0.5 text-[11px] font-semibold text-emerald-700">
                    会場最寄りコンビニ：{venueFacilities.conveniences[0].name}（約{venueFacilities.conveniences[0].km}km）
                  </div>
                )}
              </div>
            )}

            {activeEstimate.available && (
              <ul className="space-y-1 text-xs font-medium text-slate-700">
                {activeEstimate.highlights.map((h, idx) => (
                  <li key={idx} className="flex items-start gap-1.5">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            )}

            {/* 買い時ジャッジ＆セール・発売情報統合ボックス */}
            {activeEstimate.bookingAdvice && activeEstimate.available && (
              <div
                className={`rounded-xl border p-2.5 ${BOOKING_ADVICE_STYLE[activeEstimate.bookingAdvice.action].box}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-extrabold ${BOOKING_ADVICE_STYLE[activeEstimate.bookingAdvice.action].badge}`}
                  >
                    <Sparkles className="h-3 w-3 shrink-0" />
                    {activeEstimate.bookingAdvice.verdictBadge}
                  </span>
                  {activeEstimate.mode === 'flight' && activeEstimate.matchedSale?.minPriceYen && (
                    <span className="tabular-nums shrink-0 rounded bg-rose-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                      セール片道{formatYen(activeEstimate.matchedSale.minPriceYen)}〜
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs font-extrabold leading-snug text-slate-900">
                  {activeEstimate.bookingAdvice.headline}
                </p>
                <p className="mt-0.5 text-[11px] leading-snug text-slate-700">
                  {activeEstimate.bookingAdvice.reason}
                </p>

                {(activeEstimate.bookingAdvice.nextTimingIso || activeEstimate.matchedSale) && (
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 border-t border-black/5 pt-1.5 text-[11px]">
                    {activeEstimate.bookingAdvice.nextTimingIso &&
                      activeEstimate.bookingAdvice.nextTimingTitle && (
                        <CalendarAddButton
                          compact
                          placement="up"
                          label="開始通知を登録"
                          filename={`mobile-advice-${activeEstimate.mode}-${query.departDate}.ics`}
                          event={{
                            title: activeEstimate.bookingAdvice.nextTimingTitle,
                            startIso: activeEstimate.bookingAdvice.nextTimingIso,
                            durationMinutes: 25,
                            alarmMinutesBefore: 10,
                            description: `${activeEstimate.bookingAdvice.headline}\n${activeEstimate.bookingAdvice.reason}`,
                            url:
                              activeEstimate.bookingAdvice.nextTimingUrl ??
                              activeEstimate.matchedSale?.officialUrl,
                          }}
                        />
                      )}
                    {activeEstimate.matchedSale && (
                      <div className="ml-auto flex items-center gap-2.5 font-bold">
                        <button
                          type="button"
                          onClick={onJumpToSales}
                          className="text-rose-700 underline"
                        >
                          セール一覧 →
                        </button>
                        <a
                          href={activeEstimate.matchedSale.officialUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 text-slate-700 underline"
                        >
                          公式 <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* 条件入力済みの検索ボタン群 */}
            {activeEstimate.available && (
              <div className="space-y-1.5 border-t border-slate-100 pt-2.5">
                {activeEstimate.mode === 'flight' && (
                  <>
                    <a
                      href={buildGoogleFlightsUrl(hubs, query)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0062E3] px-4 py-2.5 text-sm font-bold text-white shadow-sm"
                    >
                      <span>Googleフライトで検索（条件入力済）</span>
                      <ExternalLink className="h-4 w-4" />
                    </a>
                    <a
                      href={rakutenPackLink.url}
                      target="_blank"
                      rel="noopener noreferrer sponsored"
                      className="flex w-full items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-700"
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
                        handleApplyFlightActual();
                      }}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2"
                    >
                      <div className="flex items-center gap-1.5">
                        <label
                          htmlFor="mobile-flight-actual-input"
                          className="shrink-0 text-[11px] font-bold text-slate-700"
                        >
                          確定価格({query.roundTrip ? '往復' : '片道'})
                        </label>
                        <input
                          id="mobile-flight-actual-input"
                          type="number"
                          inputMode="numeric"
                          min={100}
                          step={10}
                          value={flightActualInput}
                          onChange={(e) => setFlightActualInput(e.target.value)}
                          placeholder="例: 24560"
                          className="tabular-nums h-8 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-900"
                        />
                        <button
                          type="submit"
                          className="h-8 shrink-0 rounded-lg bg-[#0B2545] px-3 text-xs font-bold text-white"
                        >
                          反映
                        </button>
                        {appliedActualFlightYen !== null && (
                          <button
                            type="button"
                            onClick={handleResetFlightActual}
                            className="h-8 shrink-0 rounded-lg border border-slate-300 bg-white px-2 text-xs font-bold text-slate-700"
                          >
                            戻す
                          </button>
                        )}
                      </div>
                    </form>
                  </>
                )}

                {activeEstimate.mode === 'shinkansen' && (
                  <>
                    <a
                      href={buildYahooTransitRailUrl(hubs, toPlace, query)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-2.5 text-sm font-bold text-white shadow-sm"
                    >
                      <span>Yahoo!路線で時刻・運賃を見る（条件入力済）</span>
                      <ExternalLink className="h-4 w-4" />
                    </a>
                    {activeEstimate.label.includes('新幹線') && (
                      <div className="grid grid-cols-2 gap-2">
                        <a
                          href="https://smart-ex.jp/"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white py-2 text-xs font-bold text-slate-700"
                        >
                          <span>スマートEX</span>
                          <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                        </a>
                        <a
                          href="https://www.eki-net.com/"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white py-2 text-xs font-bold text-slate-700"
                        >
                          <span>えきねっと</span>
                          <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                        </a>
                      </div>
                    )}
                  </>
                )}

                {activeEstimate.mode === 'bus' && (
                  <>
                    <a
                      href={bushikakuBusLink.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#4338CA] px-4 py-2.5 text-sm font-bold text-white shadow-sm"
                    >
                      <span>
                        {bushikakuBusLink.isPrefilled
                          ? 'バス比較なびで全社比較（条件入力済）'
                          : 'バス比較なびで全国検索'}
                      </span>
                      <ExternalLink className="h-4 w-4" />
                    </a>
                    <div className="grid grid-cols-2 gap-1.5">
                      <a
                        href={rakutenBusLink.url}
                        target="_blank"
                        rel="noopener noreferrer sponsored"
                        className="flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs font-bold text-slate-700"
                      >
                        <span>楽天高速バス(PR)</span>
                        <ExternalLink className="h-3 w-3 text-slate-400" />
                      </a>
                      <a
                        href={buildYahooTransitBusUrl(hubs, toPlace, query)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs font-bold text-slate-700"
                      >
                        <span>Yahoo!路線(バス)</span>
                        <ExternalLink className="h-3 w-3 text-slate-400" />
                      </a>
                    </div>
                    {(bushikakuBusLink.shiftedDateLabel || rakutenBusLink.shiftedDateLabel) && (
                      <p className="text-[11px] font-medium text-amber-700">
                        ※発売前のため直近の同曜日（{bushikakuBusLink.shiftedDateLabel || rakutenBusLink.shiftedDateLabel}）で便・料金を表示します
                      </p>
                    )}
                  </>
                )}

                {activeEstimate.mode === 'car' && (
                  <>
                    {venueFacilities && (
                      <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-[11px] leading-relaxed text-amber-950">
                        <span className="font-extrabold">現地サポート：</span>
                        {venueFacilities.ics.length > 0 && (
                          <span>
                            IC={venueFacilities.ics[0].name}({venueFacilities.ics[0].km}km)
                          </span>
                        )}
                        {venueFacilities.restAreas.length > 0 && (
                          <span>
                            {' '}／ 道の駅={venueFacilities.restAreas[0].name}({venueFacilities.restAreas[0].km}km)
                          </span>
                        )}
                        {venueFacilities.onsens.length > 0 && (
                          <span>
                            {' '}／ 温泉={venueFacilities.onsens[0].name}({venueFacilities.onsens[0].km}km)
                          </span>
                        )}
                        {venueFacilities.conveniences && venueFacilities.conveniences.length > 0 ? (
                          <span>
                            {' '}／ コンビニ={venueFacilities.conveniences[0].name}({venueFacilities.conveniences[0].km}km)
                            {venueFacilities.conveniences[0].km >= 3 ? ' ※事前調達推奨' : ''}
                          </span>
                        ) : (
                          <span> ／ ※周辺コンビニなし(事前調達推奨)</span>
                        )}
                      </div>
                    )}
                    <a
                      href={buildGoogleMapsDrivingUrl(fromPlace, toPlace)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#D97706] px-4 py-2.5 text-sm font-bold text-white shadow-sm"
                    >
                      <span>Googleマップでルート表示（条件入力済）</span>
                      <ExternalLink className="h-4 w-4" />
                    </a>
                    <a
                      href={DRIVEPLAZA_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex w-full items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white py-2 text-xs font-bold text-slate-700"
                    >
                      <span>ドラぷら高速料金検索</span>
                      <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                    </a>
                  </>
                )}
              </div>
            )}
          </div>
        </section>

        {/* 折りたたみ：予約開始カレンダー */}
        <section className="surface-card overflow-hidden">
          <button
            type="button"
            onClick={() => setIsReleaseOpen((p) => !p)}
            aria-expanded={isReleaseOpen}
            className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left"
          >
            <div>
              <div className="flex items-center gap-1.5">
                <span className="rounded-full bg-teal-600 px-2 py-0.5 text-[11px] font-extrabold text-white">
                  予約開始日
                </span>
                {nextUpcomingRelease && (
                  <span className="tabular-nums text-xs font-extrabold text-[#0F766E]">
                    あと{nextUpcomingRelease.daysUntilOpen}日
                  </span>
                )}
              </div>
              <div className="mt-0.5 text-sm font-extrabold text-slate-900">
                1ヶ月前10時など予約開始カレンダー（{releaseDates.length}件）
              </div>
            </div>
            <ChevronDown
              className={`h-5 w-5 shrink-0 text-slate-500 transition-transform ${
                isReleaseOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {isReleaseOpen && (
            <div className="space-y-2 border-t border-slate-100 px-3.5 py-2.5">
              {releaseDates.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`tabular-nums rounded px-2 py-0.5 text-[11px] font-extrabold text-white ${
                        item.isAlreadyOpen ? 'bg-slate-600' : 'bg-teal-700'
                      }`}
                    >
                      {item.isAlreadyOpen ? '予約受付中' : `あと${item.daysUntilOpen}日`}
                    </span>
                    <span className="tabular-nums text-xs font-extrabold text-slate-800">
                      {formatJpDateWithWeekday(item.releaseDateStr).slice(5)} {item.releaseTimeStr}
                    </span>
                  </div>
                  <div className="mt-1.5 text-sm font-extrabold text-slate-900">{item.title}</div>
                  <p className="mt-0.5 text-xs text-slate-600">{item.description}</p>
                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <CalendarAddButton
                      compact
                      placement="up"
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
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700"
                    >
                      <span>公式サイト</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 折りたたみ：目的地の宿・移動予約 */}
        <section id="mobile-booking-links" className="surface-card overflow-hidden">
          <button
            type="button"
            onClick={() => setIsBookingOpen((p) => !p)}
            aria-expanded={isBookingOpen}
            className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left"
          >
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>日時・場所・人数を自動反映（PR）</span>
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
                <Hotel className="h-4 w-4 text-[#0062E3]" />
                <span>{toPlace.name}の宿・移動予約（楽天トラベル）</span>
              </div>
            </div>
            <ChevronDown
              className={`h-5 w-5 shrink-0 text-slate-500 transition-transform ${
                isBookingOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {isBookingOpen && (
            <div className="space-y-2 border-t border-slate-100 px-3.5 py-2.5">
              {affiliateLinks.map(({ partner, url, prefillSummary, ctaLabel }) => (
                <a
                  key={partner.id}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer sponsored"
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-slate-900">{partner.name}</div>
                    {prefillSummary && (
                      <div className="mt-0.5 truncate text-[11px] font-semibold text-slate-600">
                        {prefillSummary}
                      </div>
                    )}
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#0062E3] px-3 py-2 text-xs font-bold text-white">
                    <span>{ctaLabel}</span>
                    <ExternalLink className="h-3 w-3" />
                  </span>
                </a>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
