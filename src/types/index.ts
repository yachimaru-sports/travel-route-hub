export type AirlineId =
  | 'jal'
  | 'ana'
  | 'peach'
  | 'jetstar'
  | 'spring'
  | 'skymark'
  | 'airdo'
  | 'starflyer'
  | 'solaseed'
  | 'fda'
  | 'jr_shinkansen'
  | 'bus';

export type SaleStatus = 'live' | 'upcoming' | 'regular' | 'ended';

export type SaleCategory = 'flight' | 'shinkansen' | 'bus';

export interface FeaturedRoute {
  from: string;
  to: string;
  priceYen?: number;
}

export interface TravelSale {
  id: string;
  carrier: AirlineId;
  carrierName: string;
  category: SaleCategory;
  title: string;
  summary: string;
  saleStart: string | null;
  saleEnd: string | null;
  travelPeriod: string;
  minPriceYen: number | null;
  departureHubs: string[];
  featuredRoutes: FeaturedRoute[];
  officialUrl: string;
  sourceType: 'official' | 'rss' | 'gemini' | 'regular_rule' | 'manual';
  verifiedAt: string;
  notes?: string;
}

export type IslandGroup = 'honshu' | 'hokkaido' | 'shikoku' | 'kyushu' | 'okinawa';

export interface CityNode {
  id: string;
  name: string;
  prefecture: string;
  region: string;
  lat: number;
  lng: number;
  airportCode: string | null;
  airportName: string | null;
  shinkansenStation: string | null;
  busHubName: string;
  rakutenAreaCode: string;
  islandGroup: IslandGroup;
}

export type PlaceKind = 'station' | 'airport' | 'spot' | 'address' | 'city';

export interface PlacePoint {
  id: string;
  name: string;
  prefecture: string;
  subtitle?: string;
  lat: number;
  lng: number;
  islandGroup: IslandGroup;
  kind: PlaceKind;
}

export interface RailStationNode {
  id: string;
  name: string;
  prefecture: string;
  line: string;
  isShinkansen: boolean;
  hubRank: 1 | 2;
  lat: number;
  lng: number;
  islandGroup: IslandGroup;
}

export interface AirportNode {
  code: string;
  name: string;
  shortName: string;
  prefecture: string;
  lat: number;
  lng: number;
  islandGroup: IslandGroup;
  hubRank: 1 | 2 | 3;
}

export interface BusHubNode {
  id: string;
  name: string;
  city: string;
  prefecture: string;
  lat: number;
  lng: number;
  islandGroup: IslandGroup;
}

export interface PopularSpotNode {
  id: string;
  name: string;
  prefecture: string;
  category: string;
  lat: number;
  lng: number;
  islandGroup: IslandGroup;
  keywords: string[];
}

export interface HubCandidate<T> {
  node: T;
  distanceKm: number;
  accessMinutes: number;
}

export interface SideHubResolution {
  stations: HubCandidate<RailStationNode>[];
  airports: HubCandidate<AirportNode>[];
  busHubs: HubCandidate<BusHubNode>[];
}

export interface SelectedHubOverrides {
  fromStationId?: string;
  toStationId?: string;
  fromAirportCode?: string;
  toAirportCode?: string;
  fromBusHubId?: string;
  toBusHubId?: string;
}

export interface ResolvedRouteHubs {
  fromStation: HubCandidate<RailStationNode>;
  toStation: HubCandidate<RailStationNode>;
  fromAirport: HubCandidate<AirportNode>;
  toAirport: HubCandidate<AirportNode>;
  fromBusHub: HubCandidate<BusHubNode>;
  toBusHub: HubCandidate<BusHubNode>;
  fromCandidates: SideHubResolution;
  toCandidates: SideHubResolution;
  isFlightApplicable: boolean;
  isShinkansenApplicable: boolean;
  isBusApplicable: boolean;
  flightInapplicableReason?: string;
  shinkansenInapplicableReason?: string;
  busInapplicableReason?: string;
}

export type AffiliateCategory = 'hotel' | 'bus' | 'flight_ota' | 'pack' | 'rental_car';

export interface AffiliatePartner {
  id: string;
  name: string;
  category: AffiliateCategory;
  enabled: boolean;
  affiliateUrlTemplate: string;
  badge: string;
  description: string;
}

export type EtcDiscountMode = 'normal' | 'holiday' | 'night';

export type VehicleClass = 'standard' | 'kei' | 'motorcycle' | 'medium';

export type FuelType = 'regular' | 'premium' | 'diesel' | 'ev';

export interface CarProfile {
  nickname: string;
  vehicleClass: VehicleClass;
  fuelType: FuelType;
  fuelEfficiency: number;
  fuelPrice: number;
  etcDiscount: EtcDiscountMode;
}

export interface TripQuery {
  fromPlace: PlacePoint;
  toPlace: PlacePoint;
  hubOverrides: SelectedHubOverrides;
  departDate: string;
  nights: number;
  people: number;
  roundTrip: boolean;
  eventName: string | null;
  carNickname: string;
  carVehicleClass: VehicleClass;
  carFuelType: FuelType;
  carFuelEfficiency: number;
  fuelPrice: number;
  etcDiscount: EtcDiscountMode;
}

export type TransportMode = 'flight' | 'shinkansen' | 'bus' | 'car';

export type FlightCarrierTier = 'fsc_only' | 'mid_tier' | 'lcc';

export interface CarCostBreakdown {
  roadDistanceKm: number;
  highwayFeeOneWay: number;
  gasolineFeeOneWay: number;
  ferryOrBridgeNote: string | null;
  etcDiscountLabel: string;
  vehicleClassLabel: string;
  fuelTypeLabel: string;
  fuelUnitLabel: string;
}

export type BookingAdviceAction =
  | 'buy_now' // 短納期・通常運賃帯：待たずに今すぐ確保推奨
  | 'buy_early' // 早割受付中：枠が埋まる前に今すぐ予約がベスト
  | 'sale_live' // セール開催中：今すぐセール確認が狙い目
  | 'wait_sale' // セール開始待ち：今は通常契約せずセール開始を待つのがお得
  | 'wait_release'; // 予約開始前：発売開始・事前申込を待つ

export interface BookingAdvice {
  action: BookingAdviceAction;
  verdictBadge: string;
  tileShortBadge: string;
  headline: string;
  reason: string;
  estimatedSavingsYen?: number;
  nextTimingLabel?: string;
  nextTimingIso?: string;
  nextTimingTitle?: string;
  nextTimingUrl?: string;
}

export interface TransportEstimate {
  mode: TransportMode;
  label: string;
  available: boolean;
  unavailableReason?: string;
  totalPriceYen: number;
  totalPriceMaxYen?: number;
  oneWayPriceYen?: number;
  oneWayPriceMaxYen?: number;
  oneWayPerPersonPriceYen?: number;
  perPersonPriceYen: number;
  perPersonPriceMaxYen?: number;
  durationMinutes: number;
  durationLabel: string;
  headline: string;
  subline: string;
  routeSummary?: string;
  lastMileNote?: string;
  highlights: string[];
  carBreakdown?: CarCostBreakdown;
  matchedSale?: TravelSale | null;
  alternativeFlightPair?: {
    fromCode: string;
    fromName: string;
    toCode: string;
    toName: string;
  } | null;
  isActualPrice?: boolean;
  pricingBasisLabel?: string;
  daysUntilDepart?: number;
  priceTierLabel?: string;
  regularTotalPriceYen?: number;
  bookingAdvice?: BookingAdvice;
  lccAlternativePair?: {
    fromCode: string;
    fromName: string;
    toCode: string;
    toName: string;
  } | null;
  cautionNote?: string;
}

export interface ReleaseDateItem {
  id: string;
  category: TransportMode | 'lcc';
  title: string;
  provider: string;
  releaseAt: string;
  releaseDateStr: string;
  releaseTimeStr: string;
  ruleLabel: string;
  isExact: boolean;
  isAlreadyOpen: boolean;
  daysUntilOpen: number;
  description: string;
  bookingUrl: string;
}

export interface MetaInfo {
  lastSyncedAt: string;
  lastSyncedJst: string;
  salesCount: number;
  liveSalesCount: number;
  upcomingSalesCount: number;
  citiesCount: number;
  version: string;
}

export interface ChangelogEntry {
  date: string;
  timeJst: string;
  type: 'sale_added' | 'sale_updated' | 'sync_ok';
  title: string;
  detail: string;
  saleId?: string;
}
