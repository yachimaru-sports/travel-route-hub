import { useEffect, useMemo, useState } from 'react';
import { Compass, Info, Monitor, RefreshCw, Tag, X } from 'lucide-react';
import salesRaw from './data/sales.json';
import metaRaw from './data/meta.json';
import { CarProfile, MetaInfo, PlacePoint, TravelSale, TripQuery } from './types';
import { getSaleStatus } from './utils/salesStatus';
import {
  clearDestinationHistory,
  loadCarProfile,
  loadDestinationHistory,
  loadHomePlace,
  pushDestinationHistory,
  removeDestinationHistoryItem,
  saveCarProfile,
  saveHomePlace,
} from './utils/storage';
import { DEFAULT_HOME_PLACE, inferIslandGroupFromPrefecture } from './utils/placeSearch';
import {
  AppTab,
  getDefaultTripQuery,
  parseInitialStateFromUrl,
  resolvePlaceFromUrlParams,
} from './utils/urlSync';
import { Header } from './components/Header';
import { EventContextBanner } from './components/EventContextBanner';
import { TripPlannerView } from './components/TripPlannerView';
import { MobileTravelView } from './components/MobileTravelView';
import { SalesBoardView } from './components/SalesBoardView';
import { Footer } from './components/Footer';
import { LegalModal, ModalKind } from './components/LegalModal';
import { MyCarModal } from './components/MyCarModal';
import { HomePlaceModal } from './components/HomePlaceModal';
import { ScrollToTopButton } from './components/ScrollToTopButton';

const sales = salesRaw as TravelSale[];
const meta = metaRaw as MetaInfo;

const DISPLAY_MODE_KEY = 'travel_route_hub_display_mode';
const RELOADED_BUILD_KEY = 'travel_route_hub_reloaded_build';

export function App() {
  const [homePlace, setHomePlace] = useState<PlacePoint>(
    () => loadHomePlace() || DEFAULT_HOME_PLACE
  );
  const [carProfile, setCarProfile] = useState<CarProfile>(() => loadCarProfile());
  const [destinationHistory, setDestinationHistory] = useState<PlacePoint[]>(() =>
    loadDestinationHistory()
  );
  const [betaNoticeOpen, setBetaNoticeOpen] = useState(false);

  // PC用画面 / スマホ用画面の切り替え管理（'auto': 画面幅自動 / 'pc': 強制PC版 / 'mobile': 強制スマホ版）
  const [displayMode, setDisplayMode] = useState<'auto' | 'pc' | 'mobile'>(() => {
    try {
      const saved = localStorage.getItem(DISPLAY_MODE_KEY);
      return saved === 'pc' || saved === 'mobile' ? saved : 'auto';
    } catch {
      return 'auto';
    }
  });
  const [isNarrowScreen, setIsNarrowScreen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  useEffect(() => {
    let prevNarrow = window.innerWidth < 768;
    const onResize = () => {
      const nextNarrow = window.innerWidth < 768;
      setIsNarrowScreen(nextNarrow);
      if (nextNarrow !== prevNarrow) {
        prevNarrow = nextNarrow;
        setDisplayMode('auto');
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const isPcView = displayMode === 'pc' || (displayMode === 'auto' && !isNarrowScreen);

  useEffect(() => {
    try {
      localStorage.setItem(DISPLAY_MODE_KEY, displayMode);
    } catch {
      // ignore
    }
    const vp = document.querySelector('meta[name="viewport"]');
    if (vp) {
      vp.setAttribute(
        'content',
        displayMode === 'pc' ? 'width=1280' : 'width=device-width, initial-scale=1.0'
      );
    }
  }, [displayMode]);

  const toggleDisplayMode = () => {
    setDisplayMode((prev) => {
      if (prev === 'pc') return 'mobile';
      if (prev === 'mobile') return 'pc';
      return isNarrowScreen ? 'pc' : 'mobile';
    });
  };

  // 開くたびに最新版（version.json）を照合し、新しいビルドがあれば自動で再読込する
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('_v')) {
        url.searchParams.delete('_v');
        window.history.replaceState(null, '', url.pathname + url.search + url.hash);
      }
    } catch {
      // ignore
    }

    if (!import.meta.env.PROD) return;

    const currentBuild = typeof __BUILD_TIME__ === 'string' ? __BUILD_TIME__ : '';
    if (!currentBuild) return;

    let lastCheckedAt = 0;

    const checkLatestBuild = async (force = false) => {
      const now = Date.now();
      if (!force && now - lastCheckedAt < 30_000) return;
      lastCheckedAt = now;

      try {
        const versionUrl = new URL('./version.json', window.location.href);
        versionUrl.searchParams.set('t', String(now));
        const res = await fetch(versionUrl.toString(), { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as { buildTime?: string };
        const remoteBuild = data?.buildTime || '';
        if (!remoteBuild || remoteBuild === currentBuild) return;

        try {
          if (sessionStorage.getItem(RELOADED_BUILD_KEY) === remoteBuild) return;
          sessionStorage.setItem(RELOADED_BUILD_KEY, remoteBuild);
        } catch {
          // ignore
        }

        const nextUrl = new URL(window.location.href);
        nextUrl.searchParams.set('_v', String(Date.now()));
        window.location.replace(nextUrl.toString());
      } catch {
        // オフライン・通信エラー時は現在の画面を維持
      }
    };

    void checkLatestBuild(true);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void checkLatestBuild(false);
      }
    };
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) {
        void checkLatestBuild(true);
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pageshow', onPageShow);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, []);

  const handleManualRefresh = () => {
    try {
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set('_v', String(Date.now()));
      window.location.replace(nextUrl.toString());
    } catch {
      window.location.reload();
    }
  };

  const initial = useMemo(() => {
    const baseDefaults = getDefaultTripQuery(
      homePlace,
      carProfile,
      destinationHistory[0] ?? null
    );
    return parseInitialStateFromUrl(window.location.search, baseDefaults);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [activeTab, setActiveTab] = useState<AppTab>(initial.tab);
  const [query, setQuery] = useState<TripQuery>(initial.query);
  const [modalKind, setModalKind] = useState<ModalKind>(null);
  const [carModalOpen, setCarModalOpen] = useState(false);
  const [homeModalOpen, setHomeModalOpen] = useState(false);

  // URLパラメータ(?to=...)で目的地を指定して開かれた場合も入力履歴に記録する
  useEffect(() => {
    const toParam = new URLSearchParams(window.location.search).get('to');
    if (toParam && initial.query.toPlace) {
      setDestinationHistory((prev) => pushDestinationHistory(initial.query.toPlace, prev));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 外部から既存タブが再利用（target="travel_route_hub_window"）された際、URLパラメータの変更を即座に検知して同期
  useEffect(() => {
    let lastSearch = window.location.search;

    const syncFromUrl = () => {
      const currentSearch = window.location.search;
      if (currentSearch && currentSearch !== lastSearch) {
        lastSearch = currentSearch;
        const baseDefaults = getDefaultTripQuery(
          homePlace,
          carProfile,
          destinationHistory[0] ?? null
        );
        const parsed = parseInitialStateFromUrl(currentSearch, baseDefaults);
        setQuery(parsed.query);
        setActiveTab(parsed.tab);
        if (parsed.query.toPlace) {
          setDestinationHistory((prev) => pushDestinationHistory(parsed.query.toPlace, prev));
        }
      }
    };

    window.addEventListener('popstate', syncFromUrl);
    window.addEventListener('focus', syncFromUrl);
    const handleVisibility = () => {
      if (!document.hidden) syncFromUrl();
    };
    document.addEventListener('visibilitychange', handleVisibility);

    // OUTDOOR RACE HUB等の同一オリジンサイトから「既に開いているタブ」へのリアルタイム連携を受信
    const handleSyncPayload = (payload: any) => {
      if (!payload || payload.type !== 'TRAVEL_ROUTE_SYNC') return;

      const baseDefaults = getDefaultTripQuery(
        homePlace,
        carProfile,
        destinationHistory[0] ?? null
      );

      let newQuery: TripQuery | null = null;
      let newTab: AppTab = 'planner';

      if (payload.url) {
        try {
          const parsedUrl = new URL(payload.url, window.location.href);
          const parsed = parseInitialStateFromUrl(parsedUrl.search, baseDefaults);
          newQuery = parsed.query;
          newTab = parsed.tab;
        } catch {
          // fallback
        }
      }

      if (!newQuery && payload.to) {
        const toPref = payload.toPref || '日本';
        const toPlace = resolvePlaceFromUrlParams(
          payload.to,
          payload.toLat ? String(payload.toLat) : null,
          payload.toLng ? String(payload.toLng) : null,
          toPref
        ) || {
          id: `sync:${payload.to}`,
          name: payload.to,
          prefecture: toPref,
          subtitle: toPref || '目的地',
          lat: Number(payload.toLat) || 0,
          lng: Number(payload.toLng) || 0,
          islandGroup: inferIslandGroupFromPrefecture(toPref),
          kind: 'spot',
        };

        newQuery = {
          ...baseDefaults,
          toPlace,
          departDate: payload.date || baseDefaults.departDate,
          eventName: payload.event || null,
        };
      }

      if (newQuery) {
        setQuery(newQuery);
        setActiveTab(newTab);
        if (newQuery.toPlace) {
          setDestinationHistory((prev) => pushDestinationHistory(newQuery!.toPlace, prev));
        }

        // URLバーも最新条件に書き換えて同期
        try {
          const currentUrl = new URL(window.location.href);
          if (newQuery.toPlace.name) currentUrl.searchParams.set('to', newQuery.toPlace.name);
          if (newQuery.toPlace.lat && newQuery.toPlace.lng) {
            currentUrl.searchParams.set('toLat', String(newQuery.toPlace.lat));
            currentUrl.searchParams.set('toLng', String(newQuery.toPlace.lng));
          }
          if (newQuery.toPlace.prefecture) currentUrl.searchParams.set('toPref', newQuery.toPlace.prefecture);
          if (newQuery.departDate) currentUrl.searchParams.set('date', newQuery.departDate);
          if (newQuery.eventName) currentUrl.searchParams.set('event', newQuery.eventName);
          window.history.replaceState(null, '', currentUrl.pathname + currentUrl.search + currentUrl.hash);
        } catch {
          // ignore
        }

        try {
          window.focus();
        } catch {
          // ignore
        }
      }
    };

    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel('travel_route_sync_channel');
        bc.onmessage = (event) => {
          handleSyncPayload(event.data);
        };
      }
    } catch {
      // ignore
    }

    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'travel_route_sync_payload' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          handleSyncPayload(parsed);
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener('storage', handleStorage);

    return () => {
      window.removeEventListener('popstate', syncFromUrl);
      window.removeEventListener('focus', syncFromUrl);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (bc) bc.close();
      window.removeEventListener('storage', handleStorage);
    };
  }, [homePlace, carProfile, destinationHistory]);

  // クエリ内の車パラメータが調整されたらローカル保存とバッジ表示も同期
  useEffect(() => {
    const nextProfile: CarProfile = {
      nickname: query.carNickname,
      vehicleClass: query.carVehicleClass,
      fuelType: query.carFuelType,
      fuelEfficiency: query.carFuelEfficiency,
      fuelPrice: query.fuelPrice,
      etcDiscount: query.etcDiscount,
    };
    setCarProfile(nextProfile);
    saveCarProfile(nextProfile);
  }, [
    query.carNickname,
    query.carVehicleClass,
    query.carFuelType,
    query.carFuelEfficiency,
    query.fuelPrice,
    query.etcDiscount,
  ]);

  const liveSalesCount = useMemo(
    () =>
      sales.filter((s) => {
        const st = getSaleStatus(s);
        return st === 'live' || st === 'regular';
      }).length,
    []
  );

  const handleSaveHome = (place: PlacePoint) => {
    setHomePlace(place);
    saveHomePlace(place);
  };

  const handleSaveHomeFromModal = (place: PlacePoint) => {
    handleSaveHome(place);
    setQuery((prev) => ({
      ...prev,
      fromPlace: place,
      hubOverrides: {},
    }));
  };

  const handleRecordDestination = (place: PlacePoint) => {
    setDestinationHistory((prev) => pushDestinationHistory(place, prev));
  };

  const handleRemoveDestinationHistory = (place: PlacePoint) => {
    setDestinationHistory((prev) => removeDestinationHistoryItem(place, prev));
  };

  const handleClearDestinationHistory = () => {
    clearDestinationHistory();
    setDestinationHistory([]);
  };

  const handleSaveCarProfile = (profile: CarProfile) => {
    setCarProfile(profile);
    saveCarProfile(profile);
    setQuery((prev) => ({
      ...prev,
      carNickname: profile.nickname,
      carVehicleClass: profile.vehicleClass,
      carFuelType: profile.fuelType,
      carFuelEfficiency: profile.fuelEfficiency,
      fuelPrice: profile.fuelPrice,
      etcDiscount: profile.etcDiscount,
    }));
  };

  const defaultSaleHub = query.fromPlace.prefecture.replace(/[都道府県]$/, '') || 'すべて';
  const isSimulatedPhoneFrame = !isPcView && !isNarrowScreen;

  return (
    <div
      className={`relative min-h-screen ${
        isSimulatedPhoneFrame ? 'bg-[#040D1C]/45 backdrop-blur-[2px]' : ''
      }`}
    >
      {/* ページ全画面を覆うシネマティック固定背景（タブ切替でクロスフェード） */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div
          className={`bg-fullscreen-planner absolute inset-0 transition-opacity duration-500 ${
            activeTab === 'planner' ? 'opacity-100' : 'opacity-0'
          }`}
        />
        <div
          className={`bg-fullscreen-sales absolute inset-0 transition-opacity duration-500 ${
            activeTab === 'sales' ? 'opacity-100' : 'opacity-0'
          }`}
        />
        <div className="bg-fullscreen-grid absolute inset-0 opacity-85" />
      </div>

      <div
        className={`relative z-10 flex min-h-screen flex-col text-slate-900 ${
          isSimulatedPhoneFrame
            ? 'mx-auto w-full max-w-[430px] border-x border-white/20 shadow-[0_24px_80px_rgba(0,0,0,0.65)]'
            : ''
        }`}
      >
        <Header
          activeTab={activeTab}
          onChangeTab={setActiveTab}
          liveSalesCount={liveSalesCount}
          lastSyncedJst={meta.lastSyncedJst}
          onOpenHelp={() => setModalKind('help')}
          isPcView={isPcView}
          onToggleDisplayMode={toggleDisplayMode}
          onManualRefresh={handleManualRefresh}
        />

        {/* インライン参考情報バー（他要素に重ならないレイアウト配置・タップで詳細表示） */}
        <div className="relative z-30 border-b border-amber-400/30 bg-amber-950/50 text-amber-100 backdrop-blur-sm">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-1 sm:px-6">
            <span className="truncate text-[11px] font-medium text-amber-100/90">
              ルート・料金は各社公開データに基づく参考目安です（最終金額は各予約サイトでご確認ください）
            </span>
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setBetaNoticeOpen((prev) => !prev)}
                aria-expanded={betaNoticeOpen}
                title="クリックして参考情報の詳細を確認"
                className="inline-flex items-center gap-1 rounded-full border border-amber-300/70 bg-amber-400 px-2.5 py-0.5 text-[11px] font-black text-slate-950 shadow-xs transition-all hover:bg-amber-300 active:scale-95 cursor-pointer"
              >
                <Info className="h-3.5 w-3.5 shrink-0 stroke-[2.5] text-slate-950" />
                <span>β版・詳細</span>
              </button>

              {betaNoticeOpen && (
                <div
                  role="dialog"
                  aria-label="参考情報に関するご注意"
                  className="absolute right-0 mt-2 w-[270px] rounded-xl border border-sky-300/40 bg-[#071B36]/95 p-3 text-left text-[11px] leading-relaxed text-slate-100 shadow-[0_12px_32px_rgba(2,10,24,0.7)] backdrop-blur-xl sm:w-[320px] z-50"
                >
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 font-extrabold text-sky-300">
                      <Info className="h-3.5 w-3.5 shrink-0" />
                      参考情報（β版・データ拡充中）
                    </span>
                    <button
                      type="button"
                      onClick={() => setBetaNoticeOpen(false)}
                      className="rounded p-0.5 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
                      aria-label="閉じる"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="text-slate-200">
                    ルートや料金には概算・未反映のデータが含まれる場合があります。最終的な時刻・金額は各予約サイト・公式サイトにてご確認ください。
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {query.eventName && (
          <EventContextBanner
            eventName={query.eventName}
            toCityName={query.toPlace.name}
            departDate={query.departDate}
            onClear={() => setQuery((prev) => ({ ...prev, eventName: null }))}
          />
        )}

        <main className="flex-1">
          {activeTab === 'planner' &&
            (isPcView ? (
              <TripPlannerView
                sales={sales}
                query={query}
                onChangeQuery={setQuery}
                homePlace={homePlace}
                onSaveHomePlace={handleSaveHome}
                onOpenHomeModal={() => setHomeModalOpen(true)}
                destinationHistory={destinationHistory}
                onRecordDestination={handleRecordDestination}
                onRemoveDestinationHistory={handleRemoveDestinationHistory}
                onClearDestinationHistory={handleClearDestinationHistory}
                carProfile={carProfile}
                onOpenCarModal={() => setCarModalOpen(true)}
                onJumpToSales={() => {
                  setActiveTab('sales');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            ) : (
              <MobileTravelView
                sales={sales}
                query={query}
                onChangeQuery={setQuery}
                homePlace={homePlace}
                onSaveHomePlace={handleSaveHome}
                onOpenHomeModal={() => setHomeModalOpen(true)}
                destinationHistory={destinationHistory}
                onRecordDestination={handleRecordDestination}
                onRemoveDestinationHistory={handleRemoveDestinationHistory}
                onClearDestinationHistory={handleClearDestinationHistory}
                carProfile={carProfile}
                onOpenCarModal={() => setCarModalOpen(true)}
                onJumpToSales={() => {
                  setActiveTab('sales');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            ))}

          {activeTab === 'sales' && (
            <SalesBoardView sales={sales} defaultHubFilter={defaultSaleHub} />
          )}
        </main>

        <Footer
          lastSyncedJst={meta.lastSyncedJst}
          onOpenLegal={() => setModalKind('legal')}
          isMobileMode={!isPcView}
        />

        <ScrollToTopButton isMobileMode={!isPcView} />

        {/* スマホ専用モード：画面下部固定ダークガラスボトムナビゲーション */}
        {!isPcView && (
          <nav
            aria-label="スマホ専用メニュー"
            className={`fixed bottom-0 left-1/2 z-40 grid w-full -translate-x-1/2 grid-cols-4 border-t border-white/15 bg-[#071830]/95 text-[11px] font-bold text-slate-300 shadow-[0_-8px_28px_rgba(3,10,24,0.5)] backdrop-blur-xl ${
              isSimulatedPhoneFrame ? 'max-w-[430px]' : ''
            }`}
          >
            <button
              type="button"
              onClick={() => {
                setActiveTab('planner');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`flex flex-col items-center justify-center gap-0.5 py-2 transition-colors ${
                activeTab === 'planner' ? 'text-sky-300' : 'text-slate-300/85 hover:text-white'
              }`}
            >
              <Compass className="h-4 w-4" />
              <span>移動比較</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('sales');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-2 transition-colors ${
                activeTab === 'sales' ? 'text-sky-300' : 'text-slate-300/85 hover:text-white'
              }`}
            >
              <div className="relative">
                <Tag className="h-4 w-4" />
                {liveSalesCount > 0 && (
                  <span className="tabular-nums absolute -right-3 -top-1.5 rounded-full bg-rose-600 px-1 text-[9px] font-black text-white">
                    {liveSalesCount}
                  </span>
                )}
              </div>
              <span>セール通知</span>
            </button>

            <button
              type="button"
              onClick={handleManualRefresh}
              className="flex flex-col items-center justify-center gap-0.5 py-2 text-emerald-300 transition-colors hover:bg-white/5"
            >
              <RefreshCw className="h-4 w-4" />
              <span>最新更新</span>
            </button>

            <button
              type="button"
              onClick={toggleDisplayMode}
              className="flex flex-col items-center justify-center gap-0.5 py-2 text-slate-200 transition-colors hover:bg-white/5"
            >
              <Monitor className="h-4 w-4 text-amber-300" />
              <span>PC版</span>
            </button>
          </nav>
        )}

        <LegalModal kind={modalKind} onClose={() => setModalKind(null)} />

        <MyCarModal
          open={carModalOpen}
          initialProfile={carProfile}
          onClose={() => setCarModalOpen(false)}
          onSave={handleSaveCarProfile}
        />

        <HomePlaceModal
          isOpen={homeModalOpen}
          homePlace={homePlace}
          onClose={() => setHomeModalOpen(false)}
          onSave={handleSaveHomeFromModal}
        />
      </div>
    </div>
  );
}

export default App;
