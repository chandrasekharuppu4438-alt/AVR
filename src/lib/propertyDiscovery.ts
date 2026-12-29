import {
  Property,
  PropertySearchFilter,
  PropertySearchResult,
  PropertySortOption,
} from '../types/discovery';
import { PublicVentureProjection } from './publicProjection';

export const DEFAULT_PROPERTY_FILTER: PropertySearchFilter = {
  query: '',
  ventureId: 'ALL',
  location: 'ALL',
  category: 'ALL',
  availability: 'AVAILABLE',
  feature: 'ALL',
  sortBy: 'PRICE_ASC',
  page: 1,
  pageSize: 12,
};

export const SORT_OPTION_LABELS: Record<PropertySortOption, string> = {
  NEWEST: 'Newest First',
  PRICE_ASC: 'Price: Low to High',
  PRICE_DESC: 'Price: High to Low',
  AREA_ASC: 'Plot Area: Small to Large',
  AREA_DESC: 'Plot Area: Large to Small',
  ALPHA: 'Alphabetical (A–Z)',
};

/**
 * Planned composite Firestore indexes for server-side / bounded public queries
 * once a trusted public projection collection or `/api/v1/public/*` backend exists.
 */
export const FIRESTORE_DISCOVERY_INDEX_PLAN = [
  {
    collection: 'publicVentures (planned)',
    fields: ['isPublicVisible ASC', 'category ASC', 'district ASC', 'launchDate DESC'],
    purpose: 'Categorized & location-filtered venture listing with pagination',
  },
  {
    collection: 'publicProperties (planned)',
    fields: ['isPublicVisible ASC', 'availability ASC', 'ventureId ASC', 'totalPrice ASC'],
    purpose: 'Available plot discovery sorted by published price',
  },
  {
    collection: 'publicProperties (planned)',
    fields: ['isPublicVisible ASC', 'district ASC', 'category ASC', 'areaSqYd ASC'],
    purpose: 'Location & category discovery sorted by plot area',
  },
];

export function countActiveFilters(filter: PropertySearchFilter): number {
  let count = 0;
  if (filter.query.trim()) count++;
  if (filter.ventureId && filter.ventureId !== 'ALL') count++;
  if (filter.location && filter.location !== 'ALL') count++;
  if (filter.category && filter.category !== 'ALL') count++;
  if (filter.availability && filter.availability !== 'ALL') count++;
  if (filter.feature && filter.feature !== 'ALL') count++;
  if (typeof filter.minArea === 'number' && filter.minArea > 0) count++;
  if (typeof filter.maxArea === 'number' && filter.maxArea > 0) count++;
  if (typeof filter.minPrice === 'number' && filter.minPrice > 0) count++;
  if (typeof filter.maxPrice === 'number' && filter.maxPrice > 0) count++;
  return count;
}

export function getActiveFilterLabels(filter: PropertySearchFilter): string[] {
  const labels: string[] = [];
  if (filter.query.trim()) labels.push(`Search: "${filter.query.trim()}"`);
  if (filter.ventureId !== 'ALL') labels.push(`Venture: ${filter.ventureId}`);
  if (filter.location !== 'ALL') labels.push(`Location: ${filter.location}`);
  if (filter.category !== 'ALL') labels.push(`Category: ${filter.category}`);
  if (filter.availability !== 'ALL') labels.push(`Status: ${filter.availability}`);
  if (filter.feature !== 'ALL') labels.push(`Feature: ${filter.feature}`);
  if (typeof filter.minArea === 'number') labels.push(`Min Area: ${filter.minArea} yd²`);
  if (typeof filter.maxArea === 'number') labels.push(`Max Area: ${filter.maxArea} yd²`);
  if (typeof filter.minPrice === 'number') labels.push(`Min Price: ₹${filter.minPrice.toLocaleString('en-IN')}`);
  if (typeof filter.maxPrice === 'number') labels.push(`Max Price: ₹${filter.maxPrice.toLocaleString('en-IN')}`);
  return labels;
}

export function filterAndSortVentures(
  ventures: PublicVentureProjection[],
  opts: {
    category?: string;
    district?: string;
    visibility?: 'ALL' | 'FEATURED' | 'RECENT';
    page?: number;
    pageSize?: number;
  } = {}
): { items: PublicVentureProjection[]; total: number; page: number; totalPages: number } {
  const pageSize = Math.max(1, Math.min(50, opts.pageSize ?? 6));
  const filtered = ventures
    .filter((v) => v.isPublicVisible)
    .filter((v) => (!opts.category || opts.category === 'ALL' ? true : v.category === opts.category))
    .filter((v) => (!opts.district || opts.district === 'ALL' ? true : v.district === opts.district))
    .filter((v) => (opts.visibility === 'FEATURED' ? v.isFeatured : true));

  const sorted = [...filtered].sort((a, b) => {
    if (opts.visibility === 'RECENT') {
      return b.launchDate.localeCompare(a.launchDate);
    }
    return a.name.localeCompare(b.name);
  });

  const total = sorted.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.max(1, Math.min(opts.page ?? 1, totalPages));
  const start = (page - 1) * pageSize;

  return {
    items: sorted.slice(start, start + pageSize),
    total,
    page,
    totalPages,
  };
}

/**
 * Multi-criteria search & filter across strictly public Property fields.
 * Never inspects internal commission columns, customer PII, or notes.
 */
export function filterAndSortProperties(
  properties: Property[],
  inputFilter: Partial<PropertySearchFilter>
): PropertySearchResult {
  const filter: PropertySearchFilter = {
    ...DEFAULT_PROPERTY_FILTER,
    ...inputFilter,
  };
  const q = filter.query.trim().toLowerCase();

  const filtered = properties.filter((p) => {
    if (q) {
      const haystack = [
        p.ventureName,
        p.title,
        p.plotNumber,
        p.publicRef,
        p.location.locationLabel,
        p.location.district,
        p.location.state,
        p.category,
        `${p.areaSqYd}`,
        `${p.totalPrice}`,
        p.description,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    if (filter.ventureId && filter.ventureId !== 'ALL' && p.ventureId !== filter.ventureId) {
      return false;
    }
    if (filter.location && filter.location !== 'ALL' && p.location.district !== filter.location) {
      return false;
    }
    if (filter.category && filter.category !== 'ALL' && p.category !== filter.category) {
      return false;
    }
    if (filter.availability && filter.availability !== 'ALL' && p.availability !== filter.availability) {
      return false;
    }
    if (filter.feature && filter.feature !== 'ALL') {
      const want = filter.feature.toLowerCase();
      const matchesFeature =
        (want === 'corner' && p.isCorner) ||
        p.facing.toLowerCase() === want ||
        p.features.some((f) => f.label.toLowerCase().includes(want));
      if (!matchesFeature) return false;
    }
    if (typeof filter.minArea === 'number' && Number.isFinite(filter.minArea) && p.areaSqYd < filter.minArea) {
      return false;
    }
    if (typeof filter.maxArea === 'number' && Number.isFinite(filter.maxArea) && p.areaSqYd > filter.maxArea) {
      return false;
    }
    if (typeof filter.minPrice === 'number' && Number.isFinite(filter.minPrice) && p.totalPrice < filter.minPrice) {
      return false;
    }
    if (typeof filter.maxPrice === 'number' && Number.isFinite(filter.maxPrice) && p.totalPrice > filter.maxPrice) {
      return false;
    }
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    switch (filter.sortBy) {
      case 'NEWEST':
        return b.createdAt.localeCompare(a.createdAt) || a.plotNumber.localeCompare(b.plotNumber);
      case 'PRICE_ASC':
        return a.totalPrice - b.totalPrice;
      case 'PRICE_DESC':
        return b.totalPrice - a.totalPrice;
      case 'AREA_ASC':
        return a.areaSqYd - b.areaSqYd;
      case 'AREA_DESC':
        return b.areaSqYd - a.areaSqYd;
      case 'ALPHA':
      default:
        return a.title.localeCompare(b.title);
    }
  });

  const pageSize = Math.max(1, Math.min(48, filter.pageSize || 12));
  const total = sorted.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.max(1, Math.min(filter.page || 1, totalPages));
  const start = (page - 1) * pageSize;

  return {
    items: sorted.slice(start, start + pageSize),
    total,
    page,
    pageSize,
    totalPages,
    activeFilterCount: countActiveFilters(filter),
  };
}

function parsePositiveNum(raw: string | null): number | undefined {
  if (!raw) return undefined;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

const VALID_SORTS: PropertySortOption[] = ['NEWEST', 'PRICE_ASC', 'PRICE_DESC', 'AREA_ASC', 'AREA_DESC', 'ALPHA'];

export function parseSearchFilterFromParams(search?: string): PropertySearchFilter {
  if (!search) return { ...DEFAULT_PROPERTY_FILTER };
  const params = new URLSearchParams(search);
  const sortRaw = params.get('sort') as PropertySortOption | null;
  const pageRaw = parsePositiveNum(params.get('page'));

  return {
    query: (params.get('q') ?? '').slice(0, 120),
    ventureId: params.get('venture') || 'ALL',
    location: params.get('location') || 'ALL',
    category: params.get('category') || 'ALL',
    minArea: parsePositiveNum(params.get('minArea')),
    maxArea: parsePositiveNum(params.get('maxArea')),
    minPrice: parsePositiveNum(params.get('minPrice')),
    maxPrice: parsePositiveNum(params.get('maxPrice')),
    availability: params.get('status') || 'AVAILABLE',
    feature: params.get('feature') || 'ALL',
    sortBy: sortRaw && VALID_SORTS.includes(sortRaw) ? sortRaw : 'PRICE_ASC',
    page: pageRaw && pageRaw >= 1 ? Math.floor(pageRaw) : 1,
    pageSize: 12,
  };
}

export function serializeSearchFilterToParams(filter: PropertySearchFilter): string {
  const params = new URLSearchParams();
  if (filter.query.trim()) params.set('q', filter.query.trim().slice(0, 120));
  if (filter.ventureId !== 'ALL') params.set('venture', filter.ventureId);
  if (filter.location !== 'ALL') params.set('location', filter.location);
  if (filter.category !== 'ALL') params.set('category', filter.category);
  if (filter.availability !== 'AVAILABLE') params.set('status', filter.availability);
  if (filter.feature !== 'ALL') params.set('feature', filter.feature);
  if (typeof filter.minArea === 'number') params.set('minArea', String(filter.minArea));
  if (typeof filter.maxArea === 'number') params.set('maxArea', String(filter.maxArea));
  if (typeof filter.minPrice === 'number') params.set('minPrice', String(filter.minPrice));
  if (typeof filter.maxPrice === 'number') params.set('maxPrice', String(filter.maxPrice));
  if (filter.sortBy !== 'PRICE_ASC') params.set('sort', filter.sortBy);
  if (filter.page > 1) params.set('page', String(filter.page));
  return params.toString();
}

export function getRelatedProperties(
  target: Property,
  pool: Property[],
  maxItems = 3
): Property[] {
  return pool
    .filter((p) => p.id !== target.id && p.availability === 'AVAILABLE')
    .map((candidate) => {
      let score = 0;
      if (candidate.ventureId === target.ventureId) score += 3;
      if (candidate.location.district === target.location.district) score += 2;
      if (candidate.facing === target.facing) score += 1;
      if (Math.abs(candidate.areaSqYd - target.areaSqYd) <= 40) score += 1;
      return { candidate, score };
    })
    .sort((a, b) => b.score - a.score || a.candidate.totalPrice - b.candidate.totalPrice)
    .slice(0, maxItems)
    .map((x) => x.candidate);
}
