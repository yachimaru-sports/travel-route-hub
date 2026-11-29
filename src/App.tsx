import { useEffect, useMemo, useState } from 'react';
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
import { DEFAULT_HOME_PLACE } from './utils/placeSearch';
import {
  AppTab,
  getDefaultTripQuery,
  parseInitialStateFromUrl,
} from './utils/urlSync';
import { Header } from './components/Header';
import { EventContextBanner } from './components/EventContextBanner';
import { TripPlannerView } from './components/TripPlannerView';
import { SalesBoardView } from './components/SalesBoardView';
import { Footer } from './components/Footer';
import { LegalModal, ModalKind } from './components/LegalModal';
import { MyCarModal } from './components/MyCarModal';

const sales = salesRaw as TravelSale[];
const meta = metaRaw as MetaInfo;

export function App() {
  const [homePlace, setHomePlace] = useState<PlacePoint>(
    () => loadHomePlace() || DEFAULT_HOME_PLACE
  );
  const [carProfile, setCarProfile] = useState<CarProfile>(() => loadCarProfile());
  const [destinationHistory, setDestinationHistory] = useState<PlacePoint[]>(() =>
    loadDestinationHistory()
  );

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

  // URLパラメータ(?to=...)で目的地を指定して開かれた場合も入力履歴に記録する
  useEffect(() => {
    const toParam = new URLSearchParams(window.location.search).get('to');
    if (toParam && initial.query.toPlace) {
      setDestinationHistory((prev) => pushDestinationHistory(initial.query.toPlace, prev));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  return (
    <div className="bg-travel-canvas flex min-h-screen flex-col text-slate-900">
      <Header
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        liveSalesCount={liveSalesCount}
        lastSyncedJst={meta.lastSyncedJst}
        onOpenHelp={() => setModalKind('help')}
      />

      {query.eventName && (
        <EventContextBanner
          eventName={query.eventName}
          toCityName={query.toPlace.name}
          departDate={query.departDate}
          onClear={() => setQuery((prev) => ({ ...prev, eventName: null }))}
        />
      )}

      <main className="flex-1">
        {activeTab === 'planner' && (
          <TripPlannerView
            sales={sales}
            query={query}
            onChangeQuery={setQuery}
            homePlace={homePlace}
            onSaveHomePlace={handleSaveHome}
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
        )}

        {activeTab === 'sales' && (
          <SalesBoardView sales={sales} defaultHubFilter={defaultSaleHub} />
        )}
      </main>

      <Footer lastSyncedJst={meta.lastSyncedJst} onOpenLegal={() => setModalKind('legal')} />

      <LegalModal kind={modalKind} onClose={() => setModalKind(null)} />

      <MyCarModal
        open={carModalOpen}
        initialProfile={carProfile}
        onClose={() => setCarModalOpen(false)}
        onSave={handleSaveCarProfile}
      />
    </div>
  );
}

export default App;
