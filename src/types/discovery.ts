import { Plot, PlotStatus, Venture } from './aja';

export type { Venture, Plot };

export type VerificationStatus = 'VERIFIED' | 'NOT_PROVIDED' | 'PENDING_VERIFICATION';

export type VentureCategory =
  | 'Residential Plots'
  | 'Residential Ventures'
  | 'Approved Layouts'
  | 'Open Plot Projects';

export type PropertyAvailability = PlotStatus;

export type PropertyImageCategory =
  | 'VENTURE_OVERVIEW'
  | 'PLOT_LAYOUT'
  | 'SITE_PHOTO'
  | 'AMENITIES'
  | 'LOCATION'
  | 'APPROVED_DOCUMENT';

export interface PropertyImage {
  id: string;
  url: string;
  alt: string;
  category: PropertyImageCategory;
  caption?: string;
  isPublicApproved: boolean;
  isPlaceholder?: boolean;
}

export interface PropertyLandmark {
  name: string;
  distanceLabel: string;
  verificationStatus: VerificationStatus;
}

export interface VerifiedCoordinates {
  lat: number;
  lng: number;
  verificationStatus: 'VERIFIED';
  sourceLabel: string;
}

export interface PropertyLocation {
  locationLabel: string;
  district: string;
  state: string;
  coordinates: VerifiedCoordinates | null;
  roadAccessLabel: string;
  roadAccessStatus: VerificationStatus;
  landmarks: PropertyLandmark[];
}

export interface PropertyFeature {
  id: string;
  label: string;
  group: 'Orientation' | 'Dimensions' | 'Access' | 'Community';
  verificationStatus: VerificationStatus;
}

/**
 * Unified public-safe Property model projected from Plot + Venture.
 * Contains strictly approved public fields — zero internal commissions or PII.
 */
export interface Property {
  id: string;
  publicRef: string;
  title: string;
  plotNumber: string;
  ventureId: string;
  ventureName: string;
  ventureCode: string;
  category: VentureCategory;
  widthFt: number;
  lengthFt: number;
  areaSqYd: number;
  facing: Plot['facing'];
  pricePerSqYd: number;
  totalPrice: number;
  availability: PropertyAvailability;
  status: PropertyAvailability;
  isCorner: boolean;
  location: PropertyLocation;
  features: PropertyFeature[];
  amenities: string[];
  approvalLabel: string;
  approvalStatus: VerificationStatus;
  description: string;
  images: PropertyImage[];
  createdAt: string;
  dataSourceLabel: string;
}

export type PropertySortOption =
  | 'NEWEST'
  | 'PRICE_ASC'
  | 'PRICE_DESC'
  | 'AREA_ASC'
  | 'AREA_DESC'
  | 'ALPHA';

export interface PropertySearchFilter {
  query: string;
  ventureId: string;
  location: string;
  category: string;
  minArea?: number;
  maxArea?: number;
  minPrice?: number;
  maxPrice?: number;
  availability: string;
  feature: string;
  sortBy: PropertySortOption;
  page: number;
  pageSize: number;
}

export interface PropertySearchResult {
  items: Property[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  activeFilterCount: number;
}

export interface RecommendationPreferences {
  maxBudget?: number;
  minBudget?: number;
  preferredDistrict?: string;
  minAreaSqYd?: number;
  maxAreaSqYd?: number;
  preferredCategory?: string;
  requiredFeatures: string[];
}

export interface RecommendationMatchReason {
  criterion: 'LOCATION' | 'BUDGET' | 'AREA' | 'CATEGORY' | 'FEATURE';
  label: string;
  score: number;
  maxScore: number;
  matched: boolean;
}

export interface PropertyRecommendation {
  property: Property;
  totalScore: number;
  maxPossibleScore: number;
  matchPercentage: number;
  reasons: RecommendationMatchReason[];
  engineType: 'DETERMINISTIC_RULES';
}

export type DiscoveryAnalyticsEventType =
  | 'VENTURE_VIEWED'
  | 'PROPERTY_VIEWED'
  | 'SEARCH_PERFORMED'
  | 'FILTER_APPLIED'
  | 'COMPARISON_ADDED'
  | 'COMPARISON_OPENED'
  | 'EMI_OPENED_FROM_PROPERTY'
  | 'ENQUIRY_CTA_CLICKED';

export interface DiscoveryAnalyticsEvent {
  id: string;
  type: DiscoveryAnalyticsEventType;
  timestamp: string;
  ventureId?: string;
  propertyId?: string;
  locationLabel?: string;
  filterKeys?: string[];
  queryLengthBucket?: 'SHORT' | 'MEDIUM' | 'LONG';
  sourcePage?: string;
}

export interface DiscoveryAnalyticsSummary {
  totalEvents: number;
  mostViewedVentures: { id: string; label: string; count: number }[];
  mostViewedProperties: { id: string; label: string; count: number }[];
  popularLocations: { label: string; count: number }[];
  filterUsage: { filter: string; count: number }[];
  searchCount: number;
  comparisonAddCount: number;
  comparisonOpenCount: number;
  emiOpenCount: number;
  enquiryClickCount: number;
}
