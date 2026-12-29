import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Compass,
  ImageOff,
  MapPin,
  Scale,
  X,
} from 'lucide-react';
import { useAjaStore } from '../../context/AjaStoreContext';
import {
  DEFAULT_PROPERTY_FILTER,
  SORT_OPTION_LABELS,
  filterAndSortProperties,
  filterAndSortVentures,
  getActiveFilterLabels,
  getRelatedProperties,
  parseSearchFilterFromParams,
  serializeSearchFilterToParams,
} from '../../lib/propertyDiscovery';
import {
  projectPropertyForPublic,
  projectVentureForPublic,
} from '../../lib/publicProjection';
import { PublicPageId } from '../../lib/publicRoutes';
import {
  Property,
  PropertySearchFilter,
  PropertySortOption,
} from '../../types/discovery';
import { formatINR } from '../../lib/commissionEngine';
import {
  recordDiscoveryEvent,
  sanitizeQueryLengthBucket,
} from '../../lib/discoveryAnalytics';
import { PropertyGallery } from '../../components/public/discovery/PropertyGallery';
import { PropertyLocationMap } from '../../components/public/discovery/PropertyLocationMap';
import { PropertyComparisonTable } from '../../components/public/discovery/PropertyComparisonDrawer';
import { RecommendationPanel } from '../../components/public/discovery/RecommendationPanel';
import {
  ContactEnquiryForm,
  EnquiryConfirmationData,
} from '../../components/public/forms/ContactEnquiryForm';
import {
  Badge,
  Breadcrumbs,
  Button,
  Card,
  EmptyState,
  Input,
  Pagination,
  SearchInput,
  Select,
} from '../../components/ui';

function DiscoveryHeader({
  eyebrow,
  title,
  subtitle,
  breadcrumbs,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  breadcrumbs: { label: string; onClick?: () => void }[];
}) {
  return (
    <div className="border-b border-white/10 bg-[#0D1015] py-12 lg:py-16">
      <div className="mx-auto max-w-[1280px] px-5 lg:px-8">
        <Breadcrumbs items={breadcrumbs} />
        <p className="mt-5 font-mono text-[11px] font-semibold tracking-wider text-[#C9A45C] uppercase">
          {eyebrow}
        </p>
        <h1 className="mt-2 max-w-3xl font-display text-4xl font-medium leading-[1.1] text-[#F4F1EA] sm:text-5xl">
          {title}
        </h1>
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-[#A9A69E]">{subtitle}</p>
      </div>
    </div>
  );
}

interface DiscoveryNavHandlers {
  onNavigate: (page: PublicPageId, plotId?: string, search?: string) => void;
  onEnquireWithContext?: (opts: { category?: string; ventureId?: string; plotNumber?: string }) => void;
  onInspectVentureIn3D?: (ventureId: string) => void;
}

// ============================================================================
// 5.2 Venture Listing & Categorization
// ============================================================================

export function DiscoveryVenturesPage({
  onNavigate,
  onInspectVentureIn3D,
  onEnquireWithContext,
}: DiscoveryNavHandlers) {
  const { ventures, plots } = useAjaStore();
  const [category, setCategory] = useState('ALL');
  const [district, setDistrict] = useState('ALL');
  const [visibility, setVisibility] = useState<'ALL' | 'FEATURED' | 'RECENT'>('ALL');
  const [page, setPage] = useState(1);

  const publicVentures = useMemo(
    () => ventures.map((v) => projectVentureForPublic(v, plots)),
    [ventures, plots]
  );

  const categories = useMemo(
    () => Array.from(new Set(publicVentures.map((v) => v.category))).sort(),
    [publicVentures]
  );
  const districts = useMemo(
    () => Array.from(new Set(publicVentures.map((v) => v.district))).sort(),
    [publicVentures]
  );

  const result = useMemo(
    () => filterAndSortVentures(publicVentures, { category, district, visibility, page, pageSize: 4 }),
    [publicVentures, category, district, visibility, page]
  );

  const handleReset = () => {
    setCategory('ALL');
    setDistrict('ALL');
    setVisibility('ALL');
    setPage(1);
  };

  return (
    <div>
      <DiscoveryHeader
        eyebrow="5.2 Venture Discovery"
        title="Categorized plotted ventures"
        subtitle="Browse public-safe venture records projected from the platform inventory. Internal commission columns, unpublished drafts, and fabricated imagery are strictly excluded."
        breadcrumbs={[
          { label: 'Home', onClick: () => onNavigate('HOME') },
          { label: 'Ventures' },
        ]}
      />

      <div className="mx-auto max-w-[1280px] space-y-8 px-5 py-12 lg:px-8">
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-white/10 bg-[#101318] p-4 sm:grid-cols-2 lg:grid-cols-4">
          <Select
            label="Category"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
              recordDiscoveryEvent('FILTER_APPLIED', {
                filterKeys: ['venture_category'],
                sourcePage: 'VENTURES',
              });
            }}
            options={[
              { value: 'ALL', label: 'All Categories' },
              ...categories.map((c) => ({ value: c, label: c })),
            ]}
          />
          <Select
            label="District"
            value={district}
            onChange={(e) => {
              setDistrict(e.target.value);
              setPage(1);
              recordDiscoveryEvent('FILTER_APPLIED', {
                filterKeys: ['venture_district'],
                locationLabel: e.target.value !== 'ALL' ? e.target.value : undefined,
                sourcePage: 'VENTURES',
              });
            }}
            options={[
              { value: 'ALL', label: 'All Districts' },
              ...districts.map((d) => ({ value: d, label: d })),
            ]}
          />
          <Select
            label="View Mode"
            value={visibility}
            onChange={(e) => {
              setVisibility(e.target.value as 'ALL' | 'FEATURED' | 'RECENT');
              setPage(1);
            }}
            options={[
              { value: 'ALL', label: 'All Published Ventures' },
              { value: 'FEATURED', label: 'Featured Ventures' },
              { value: 'RECENT', label: 'Recently Added' },
            ]}
          />
          <div className="flex items-end">
            <Button variant="outline" size="md" className="w-full" onClick={handleReset}>
              Clear Filters
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#8C929C] tabular-nums">
          <span className="font-mono">
            Showing {result.items.length} of {result.total} venture{result.total === 1 ? '' : 's'}
          </span>
          <span className="text-[11px]">
            Illustrative demonstration dataset — verify legal approvals before reservation.
          </span>
        </div>

        {result.items.length === 0 ? (
          <EmptyState
            title="No ventures match the selected filters"
            description="Reset category, district, or featured filters to see all available ventures."
            action={
              <Button variant="outline" size="sm" onClick={handleReset}>
                Reset Filters
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {result.items.map((v) => (
              <article
                key={v.id}
                className="flex flex-col justify-between overflow-hidden rounded-xl border border-white/10 bg-[#101318] transition-colors hover:border-[#C9A45C]/45"
              >
                {/* Cover image placeholder (zero fabricated photos) */}
                <div className="flex h-40 flex-col items-center justify-center border-b border-white/8 bg-[#0B0F14] px-4 text-center">
                  <ImageOff className="h-5 w-5 text-[#6D737D]" aria-hidden="true" />
                  <p className="mt-2 font-mono text-[10px] tracking-wider text-[#8C929C] uppercase">
                    Cover Photograph Pending Approval
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#6D737D]">{v.category}</p>
                </div>

                <div className="flex flex-1 flex-col justify-between p-6">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-mono text-[#C9A45C]">
                        {v.ventureCode} · {v.reraNumber}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {v.isFeatured && <Badge tone="accent">Featured</Badge>}
                        <Badge
                          tone={
                            v.status === 'ACTIVE'
                              ? 'success'
                              : v.status === 'PRE_LAUNCH'
                              ? 'warning'
                              : 'neutral'
                          }
                        >
                          {v.status.replace('_', ' ')}
                        </Badge>
                      </div>
                    </div>

                    <h2 className="mt-3 font-display text-3xl text-[#F4F1EA]">{v.name}</h2>
                    <p className="mt-1.5 flex items-center gap-1.5 text-xs text-[#A9A69E]">
                      <MapPin className="h-3.5 w-3.5 text-[#C9A45C]" aria-hidden="true" />
                      {v.location} ({v.district}, {v.state})
                    </p>
                    <p className="mt-3 text-xs leading-relaxed text-[#A9A69E]">{v.description}</p>

                    <ul className="mt-4 space-y-1.5 text-xs text-[#D6D2C9]">
                      {v.highlights.slice(0, 3).map((h) => (
                        <li key={h} className="flex items-start gap-2">
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C9A45C]" aria-hidden="true" />
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-6 border-t border-white/10 pt-5 space-y-4">
                    <div className="grid grid-cols-3 gap-3 text-xs tabular-nums">
                      <div>
                        <span className="text-[#8C929C]">Plot Sizes</span>
                        <p className="mt-0.5 font-mono text-[13px] text-[#F4F1EA]">
                          {v.plotSizeRange
                            ? `${v.plotSizeRange.minSqYd}–${v.plotSizeRange.maxSqYd} yd²`
                            : 'Not provided'}
                        </p>
                      </div>
                      <div>
                        <span className="text-[#8C929C]">Available</span>
                        <p className="mt-0.5 font-mono text-[13px] text-[#44B688]">
                          {v.availablePlotCount} / {v.totalPlots}
                        </p>
                      </div>
                      <div>
                        <span className="text-[#8C929C]">Price Range</span>
                        <p className="mt-0.5 font-mono text-[12px] text-[#C9A45C]">
                          {v.priceRange
                            ? `${formatINR(v.priceRange.min)}`
                            : 'Not provided'}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => {
                          recordDiscoveryEvent('VENTURE_VIEWED', {
                            ventureId: v.id,
                            locationLabel: v.district,
                            sourcePage: 'VENTURES',
                          });
                          onNavigate('PROPERTIES', undefined, `venture=${encodeURIComponent(v.id)}`);
                        }}
                        rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                      >
                        View Details
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          recordDiscoveryEvent('ENQUIRY_CTA_CLICKED', {
                            ventureId: v.id,
                            locationLabel: v.district,
                            sourcePage: 'VENTURES',
                          });
                          onEnquireWithContext?.({
                            category: 'Site Visit Request',
                            ventureId: v.id,
                          });
                          onNavigate('CONTACT');
                        }}
                      >
                        Enquire Now
                      </Button>
                      {onInspectVentureIn3D && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            recordDiscoveryEvent('VENTURE_VIEWED', {
                              ventureId: v.id,
                              locationLabel: v.district,
                              sourcePage: 'VENTURES_3D',
                            });
                            onInspectVentureIn3D(v.id);
                          }}
                        >
                          3D Layout
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        {result.totalPages > 1 && (
          <div className="flex justify-center pt-2">
            <Pagination page={result.page} totalPages={result.totalPages} onPageChange={setPage} />
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 5.3 Property Search, Filtering, Sorting & 5.8 Recommendations
// ============================================================================

export function DiscoveryPropertiesPage({
  searchParamsRaw,
  compareIds,
  compareWarning,
  onToggleCompare,
  onNavigate,
}: DiscoveryNavHandlers & {
  searchParamsRaw?: string;
  compareIds: string[];
  compareWarning: string | null;
  onToggleCompare: (id: string) => void;
}) {
  const { ventures, plots } = useAjaStore();

  const [filter, setFilter] = useState<PropertySearchFilter>(() =>
    parseSearchFilterFromParams(searchParamsRaw)
  );
  const [searchDraft, setSearchDraft] = useState(filter.query);

  // Sync incoming hash query changes (e.g. clicking View Details on Ventures page)
  useEffect(() => {
    const parsed = parseSearchFilterFromParams(searchParamsRaw);
    setFilter(parsed);
    setSearchDraft(parsed.query);
  }, [searchParamsRaw]);

  // Debounce search input cleanly (250 ms)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (searchDraft !== filter.query) {
        const next = { ...filter, query: searchDraft, page: 1 };
        setFilter(next);
        if (searchDraft.trim()) {
          recordDiscoveryEvent('SEARCH_PERFORMED', {
            queryLengthBucket: sanitizeQueryLengthBucket(searchDraft),
            sourcePage: 'PROPERTIES',
          });
        }
        const qs = serializeSearchFilterToParams(next);
        const target = qs ? `#/properties?${qs}` : '#/properties';
        if (typeof window !== 'undefined' && window.location.hash !== target) {
          window.history.replaceState(null, '', target);
        }
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchDraft, filter]);

  const updateFilter = (patch: Partial<PropertySearchFilter>, trackKey?: string) => {
    const next: PropertySearchFilter = {
      ...filter,
      ...patch,
      page: patch.page ?? 1,
    };
    setFilter(next);
    if (trackKey) {
      recordDiscoveryEvent('FILTER_APPLIED', {
        filterKeys: [trackKey],
        locationLabel: next.location !== 'ALL' ? next.location : undefined,
        sourcePage: 'PROPERTIES',
      });
    }
    const qs = serializeSearchFilterToParams(next);
    const target = qs ? `#/properties?${qs}` : '#/properties';
    if (typeof window !== 'undefined' && window.location.hash !== target) {
      window.history.replaceState(null, '', target);
    }
  };

  const publicProperties: Property[] = useMemo(() => {
    const vMap = new Map(ventures.map((v) => [v.id, v]));
    return plots
      .map((p) => {
        const v = vMap.get(p.ventureId);
        return v ? projectPropertyForPublic(p, v) : null;
      })
      .filter((p): p is Property => Boolean(p));
  }, [ventures, plots]);

  const districts = useMemo(
    () => Array.from(new Set(publicProperties.map((p) => p.location.district))).sort(),
    [publicProperties]
  );
  const categories = useMemo(
    () => Array.from(new Set(publicProperties.map((p) => p.category))).sort(),
    [publicProperties]
  );

  const searchResult = useMemo(
    () => filterAndSortProperties(publicProperties, filter),
    [publicProperties, filter]
  );
  const activeLabels = useMemo(() => getActiveFilterLabels(filter), [filter]);

  const handleReset = () => {
    setSearchDraft('');
    setFilter({ ...DEFAULT_PROPERTY_FILTER });
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', '#/properties');
    }
  };

  return (
    <div>
      <DiscoveryHeader
        eyebrow="5.3 Property Discovery"
        title="Search, filter, and compare plotted inventory"
        subtitle="Combine keyword search, district, category, area, price, and feature filters across public-safe property records. URL query state is preserved for easy sharing."
        breadcrumbs={[
          { label: 'Home', onClick: () => onNavigate('HOME') },
          { label: 'Ventures', onClick: () => onNavigate('VENTURES') },
          { label: 'Property Listings' },
        ]}
      />

      <div className="mx-auto max-w-[1280px] space-y-8 px-5 py-12 lg:px-8">
        {/* Search & Combined Filter Panel */}
        <section className="rounded-xl border border-white/10 bg-[#101318] p-5 space-y-4">
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <SearchInput
                aria-label="Search public property listings"
                value={searchDraft}
                onChange={(e) => setSearchDraft(e.target.value)}
                onClear={() => setSearchDraft('')}
                placeholder="Search venture, plot number, district, size..."
              />
            </div>
            <div className="lg:col-span-3">
              <Select
                aria-label="Sort properties"
                value={filter.sortBy}
                onChange={(e) => updateFilter({ sortBy: e.target.value as PropertySortOption })}
                options={Object.entries(SORT_OPTION_LABELS).map(([value, label]) => ({
                  value,
                  label,
                }))}
              />
            </div>
            <div className="lg:col-span-2">
              <Button variant="outline" size="md" className="w-full" onClick={handleReset}>
                Clear All
              </Button>
            </div>
            <div className="lg:col-span-2">
              <Button
                variant="secondary"
                size="md"
                className="w-full"
                onClick={() => onNavigate('COMPARE')}
                leftIcon={<Scale className="h-3.5 w-3.5" />}
              >
                Compare ({compareIds.length})
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Select
              label="Venture"
              value={filter.ventureId}
              onChange={(e) => updateFilter({ ventureId: e.target.value }, 'venture')}
              options={[
                { value: 'ALL', label: 'All Ventures' },
                ...ventures.map((v) => ({ value: v.id, label: v.name })),
              ]}
            />
            <Select
              label="District / Location"
              value={filter.location}
              onChange={(e) => updateFilter({ location: e.target.value }, 'location')}
              options={[
                { value: 'ALL', label: 'All Districts' },
                ...districts.map((d) => ({ value: d, label: d })),
              ]}
            />
            <Select
              label="Category"
              value={filter.category}
              onChange={(e) => updateFilter({ category: e.target.value }, 'category')}
              options={[
                { value: 'ALL', label: 'All Categories' },
                ...categories.map((c) => ({ value: c, label: c })),
              ]}
            />
            <Select
              label="Availability"
              value={filter.availability}
              onChange={(e) => updateFilter({ availability: e.target.value }, 'availability')}
              options={[
                { value: 'ALL', label: 'All Statuses' },
                { value: 'AVAILABLE', label: 'Available' },
                { value: 'RESERVED', label: 'Reserved' },
                { value: 'SOLD', label: 'Sold' },
              ]}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Select
              label="Feature / Facing"
              value={filter.feature}
              onChange={(e) => updateFilter({ feature: e.target.value }, 'feature')}
              options={[
                { value: 'ALL', label: 'Any Feature' },
                { value: 'corner', label: 'Corner Plot' },
                { value: 'East', label: 'East Facing' },
                { value: 'North', label: 'North Facing' },
                { value: 'North-East', label: 'North-East Facing' },
                { value: 'West', label: 'West Facing' },
                { value: 'South', label: 'South Facing' },
              ]}
            />
            <Input
              label="Min Area (sq yd)"
              type="number"
              min={0}
              placeholder="e.g. 180"
              value={filter.minArea ?? ''}
              onChange={(e) =>
                updateFilter(
                  { minArea: e.target.value ? Number(e.target.value) : undefined },
                  'minArea'
                )
              }
            />
            <Input
              label="Max Area (sq yd)"
              type="number"
              min={0}
              placeholder="e.g. 300"
              value={filter.maxArea ?? ''}
              onChange={(e) =>
                updateFilter(
                  { maxArea: e.target.value ? Number(e.target.value) : undefined },
                  'maxArea'
                )
              }
            />
            <Input
              label="Min Price (₹)"
              type="number"
              min={0}
              step={100000}
              placeholder="Optional"
              value={filter.minPrice ?? ''}
              onChange={(e) =>
                updateFilter(
                  { minPrice: e.target.value ? Number(e.target.value) : undefined },
                  'minPrice'
                )
              }
            />
            <Input
              label="Max Price (₹)"
              type="number"
              min={0}
              step={100000}
              placeholder="Optional"
              value={filter.maxPrice ?? ''}
              onChange={(e) =>
                updateFilter(
                  { maxPrice: e.target.value ? Number(e.target.value) : undefined },
                  'maxPrice'
                )
              }
            />
          </div>

          {activeLabels.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-t border-white/8 pt-3">
              <span className="font-mono text-[10px] tracking-wider text-[#8C929C] uppercase">
                Active Filters ({activeLabels.length}):
              </span>
              {activeLabels.map((lbl) => (
                <Badge key={lbl} tone="accent">
                  {lbl}
                </Badge>
              ))}
            </div>
          )}
        </section>

        {compareWarning && (
          <div
            role="status"
            className="rounded-md border border-[#C9A45C]/45 bg-[#C9A45C]/10 px-4 py-2.5 text-xs text-[#E5D3A8]"
          >
            {compareWarning}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#8C929C] tabular-nums">
          <span className="font-mono">
            {searchResult.total} matching plot{searchResult.total === 1 ? '' : 's'} · Page {searchResult.page} of {searchResult.totalPages}
          </span>
          <span className="text-[11px]">
            Note: Public listings show approved fields only (no internal commissions or customer PII).
          </span>
        </div>

        {searchResult.items.length === 0 ? (
          <EmptyState
            title="No plots match your search criteria"
            description="Try removing one or more filters or broadening your price and plot area range."
            action={
              <Button variant="outline" size="sm" onClick={handleReset}>
                Clear All Filters
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {searchResult.items.map((p) => {
              const isSelectedForCompare = compareIds.includes(p.id);
              return (
                <article
                  key={p.id}
                  className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#101318] p-5 transition-colors hover:border-[#C9A45C]/45"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-mono text-sm font-semibold text-[#C9A45C]">
                          {p.plotNumber}
                        </p>
                        <p className="mt-0.5 text-xs font-medium text-[#F4F1EA]">{p.ventureName}</p>
                        <p className="text-[11px] text-[#8C929C]">
                          {p.location.district} · {p.category}
                        </p>
                      </div>
                      <Badge
                        tone={
                          p.availability === 'AVAILABLE'
                            ? 'success'
                            : p.availability === 'RESERVED'
                            ? 'warning'
                            : 'error'
                        }
                      >
                        {p.availability}
                      </Badge>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/8 pt-4 text-xs tabular-nums">
                      <div>
                        <span className="text-[#8C929C]">Area</span>
                        <p className="font-mono text-[#F4F1EA]">{p.areaSqYd} sq yd</p>
                      </div>
                      <div>
                        <span className="text-[#8C929C]">Dimensions</span>
                        <p className="font-mono text-[#F4F1EA]">
                          {p.widthFt}×{p.lengthFt} ft
                        </p>
                      </div>
                      <div>
                        <span className="text-[#8C929C]">Facing</span>
                        <p className="text-[#F4F1EA]">
                          {p.facing}
                          {p.isCorner ? ' · Corner' : ''}
                        </p>
                      </div>
                      <div>
                        <span className="text-[#8C929C]">Published Est.</span>
                        <p className="font-mono font-semibold text-[#C9A45C]">
                          {formatINR(p.totalPrice)}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 flex items-center gap-2 border-t border-white/8 pt-3.5">
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      onClick={() => onNavigate('PROPERTY_DETAIL', p.id)}
                    >
                      View Details
                    </Button>
                    <Button
                      variant={isSelectedForCompare ? 'primary' : 'ghost'}
                      size="sm"
                      onClick={() => onToggleCompare(p.id)}
                      aria-pressed={isSelectedForCompare}
                      leftIcon={isSelectedForCompare ? <Check className="h-3.5 w-3.5" /> : <Scale className="h-3.5 w-3.5" />}
                    >
                      {isSelectedForCompare ? 'Added' : 'Compare'}
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {searchResult.totalPages > 1 && (
          <div className="flex justify-center pt-2">
            <Pagination
              page={searchResult.page}
              totalPages={searchResult.totalPages}
              onPageChange={(nextPage) => updateFilter({ page: nextPage })}
            />
          </div>
        )}

        {/* 5.8 Transparent Deterministic Recommendations */}
        <div className="pt-4">
          <RecommendationPanel
            properties={publicProperties}
            districts={districts}
            categories={categories}
            onViewProperty={(id) => onNavigate('PROPERTY_DETAIL', id)}
          />
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 5.4 Property Details, 5.5 Gallery, 5.6 Map, Related & Enquiry
// ============================================================================

export function DiscoveryPropertyDetailPage({
  plotId,
  compareIds,
  onToggleCompare,
  onNavigate,
  onInspectVentureIn3D,
  onEnquirySubmitted,
}: DiscoveryNavHandlers & {
  plotId?: string;
  compareIds: string[];
  onToggleCompare: (id: string) => void;
  onEnquirySubmitted: (data: EnquiryConfirmationData) => void;
}) {
  const { ventures, plots } = useAjaStore();

  const allPublicProperties = useMemo(() => {
    const vMap = new Map(ventures.map((v) => [v.id, v]));
    return plots
      .map((p) => {
        const v = vMap.get(p.ventureId);
        return v ? projectPropertyForPublic(p, v) : null;
      })
      .filter((p): p is Property => Boolean(p));
  }, [ventures, plots]);

  const property = useMemo(
    () => allPublicProperties.find((p) => p.id === plotId) ?? null,
    [allPublicProperties, plotId]
  );

  useEffect(() => {
    if (!property) return;
    recordDiscoveryEvent('PROPERTY_VIEWED', {
      propertyId: property.id,
      ventureId: property.ventureId,
      locationLabel: property.location.district,
      sourcePage: 'PROPERTY_DETAIL',
    });
  }, [property]);

  const related = useMemo(
    () => (property ? getRelatedProperties(property, allPublicProperties, 3) : []),
    [property, allPublicProperties]
  );

  if (!property) {
    return (
      <div className="mx-auto max-w-[900px] px-5 py-20 lg:px-8">
        <EmptyState
          title="Property not found"
          description="The requested plot reference could not be located in the current public listing."
          action={
            <Button variant="primary" onClick={() => onNavigate('PROPERTIES')}>
              Browse Property Listings
            </Button>
          }
        />
      </div>
    );
  }

  const isCompared = compareIds.includes(property.id);

  return (
    <div>
      <DiscoveryHeader
        eyebrow={`${property.publicRef} · ${property.category}`}
        title={property.title}
        subtitle="Public-safe specification sheet showing explicit verification statuses. Confidential legal/financial documents, internal commission allocations, and buyer PII are excluded."
        breadcrumbs={[
          { label: 'Home', onClick: () => onNavigate('HOME') },
          { label: 'Properties', onClick: () => onNavigate('PROPERTIES') },
          { label: property.plotNumber },
        ]}
      />

      <div className="mx-auto max-w-[1280px] space-y-10 px-5 py-12 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onNavigate('PROPERTIES')}
            className="inline-flex items-center gap-1.5 text-xs text-[#A9A69E] hover:text-[#C9A45C]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Property Listings
          </button>

          <Button
            variant={isCompared ? 'primary' : 'outline'}
            size="sm"
            onClick={() => onToggleCompare(property.id)}
            leftIcon={isCompared ? <Check className="h-3.5 w-3.5" /> : <Scale className="h-3.5 w-3.5" />}
          >
            {isCompared ? 'Added to Compare' : 'Add to Compare'}
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="space-y-8 lg:col-span-8">
            {/* 5.5 Image Gallery */}
            <PropertyGallery images={property.images} title={property.title} />

            {/* Overview & Verification Matrix */}
            <Card className="border-white/10 bg-[#101318] space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                <div>
                  <h2 className="font-display text-3xl text-[#F4F1EA]">Overview &amp; Specifications</h2>
                  <p className="mt-1 text-xs text-[#A9A69E]">{property.description}</p>
                </div>
                <Badge
                  tone={
                    property.availability === 'AVAILABLE'
                      ? 'success'
                      : property.availability === 'RESERVED'
                      ? 'warning'
                      : 'error'
                  }
                >
                  {property.availability}
                </Badge>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs sm:grid-cols-3 tabular-nums">
                <div className="rounded-md border border-white/8 bg-[#090B0E] p-3.5">
                  <span className="text-[#8C929C]">Plot Area</span>
                  <p className="mt-1 font-mono text-base text-[#F4F1EA]">{property.areaSqYd} sq yd</p>
                </div>
                <div className="rounded-md border border-white/8 bg-[#090B0E] p-3.5">
                  <span className="text-[#8C929C]">Dimensions</span>
                  <p className="mt-1 font-mono text-base text-[#F4F1EA]">
                    {property.widthFt}×{property.lengthFt} ft
                  </p>
                </div>
                <div className="rounded-md border border-white/8 bg-[#090B0E] p-3.5">
                  <span className="text-[#8C929C]">Orientation</span>
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-[#F4F1EA]">
                    <Compass className="h-4 w-4 text-[#C9A45C]" aria-hidden="true" />
                    {property.facing}
                  </p>
                </div>
                <div className="rounded-md border border-white/8 bg-[#090B0E] p-3.5">
                  <span className="text-[#8C929C]">Published Rate</span>
                  <p className="mt-1 font-mono text-base text-[#F4F1EA]">
                    {formatINR(property.pricePerSqYd)}/yd²
                  </p>
                </div>
                <div className="rounded-md border border-[#C9A45C]/30 bg-[#090B0E] p-3.5">
                  <span className="text-[#8C929C]">Published Estimate</span>
                  <p className="mt-1 font-mono text-base font-semibold text-[#C9A45C]">
                    {formatINR(property.totalPrice)}
                  </p>
                </div>
                <div className="rounded-md border border-white/8 bg-[#090B0E] p-3.5">
                  <span className="text-[#8C929C]">Approval Reference</span>
                  <p className="mt-1 text-xs text-[#F4F1EA]">{property.approvalLabel}</p>
                  <p className="mt-0.5 text-[10px] text-[#E5B354]">
                    {property.approvalStatus.replace(/_/g, ' ')}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-5 border-t border-white/8 pt-5 sm:grid-cols-2">
                <div>
                  <h3 className="font-mono text-[10px] font-semibold tracking-wider text-[#C9A45C] uppercase">
                    Key Features
                  </h3>
                  <ul className="mt-2.5 space-y-1.5 text-xs text-[#D6D2C9]">
                    {property.features.map((f) => (
                      <li key={f.id} className="flex items-start justify-between gap-2">
                        <span>{f.label}</span>
                        <span className="text-[10px] text-[#8C929C]">
                          {f.verificationStatus.replace(/_/g, ' ')}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="font-mono text-[10px] font-semibold tracking-wider text-[#C9A45C] uppercase">
                    Public Amenities
                  </h3>
                  {property.amenities.length > 0 ? (
                    <ul className="mt-2.5 space-y-1.5 text-xs text-[#D6D2C9]">
                      {property.amenities.map((a) => (
                        <li key={a} className="flex items-start gap-2">
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C9A45C]" aria-hidden="true" />
                          <span>{a}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2.5 text-xs text-[#8C929C]">Not provided</p>
                  )}
                </div>
              </div>

              <p className="text-[11px] text-[#8C929C]">{property.dataSourceLabel}</p>
            </Card>

            {/* 5.6 Location & Map */}
            <PropertyLocationMap title={property.title} location={property.location} />
          </div>

          <aside className="space-y-6 lg:col-span-4">
            <Card className="border-white/10 bg-[#101318] space-y-3">
              <h3 className="font-display text-2xl text-[#F4F1EA]">Actions &amp; Planning</h3>
              <Button
                variant="outline"
                className="w-full"
                onClick={() => {
                  recordDiscoveryEvent('EMI_OPENED_FROM_PROPERTY', {
                    propertyId: property.id,
                    ventureId: property.ventureId,
                    sourcePage: 'PROPERTY_DETAIL',
                  });
                  onNavigate('EMI');
                }}
              >
                Open EMI Planner
              </Button>
              {onInspectVentureIn3D && (
                <Button
                  variant="secondary"
                  className="w-full"
                  onClick={() => onInspectVentureIn3D(property.ventureId)}
                >
                  Inspect Venture in 3D
                </Button>
              )}
              <Button
                variant="ghost"
                className="w-full"
                onClick={() => onNavigate('COMPARE')}
                leftIcon={<Scale className="h-3.5 w-3.5" />}
              >
                Go to Comparison ({compareIds.length})
              </Button>
            </Card>

            <div className="space-y-2">
              <h3 className="font-display text-xl text-[#F4F1EA]">Enquire About {property.plotNumber}</h3>
              <ContactEnquiryForm
                defaultCategory="Plot Purchase Enquiry"
                defaultVentureId={property.ventureId}
                defaultPlotNumber={property.plotNumber}
                onSuccess={(conf) => {
                  recordDiscoveryEvent('ENQUIRY_CTA_CLICKED', {
                    propertyId: property.id,
                    ventureId: property.ventureId,
                    sourcePage: 'PROPERTY_DETAIL_FORM',
                  });
                  onEnquirySubmitted(conf);
                }}
              />
            </div>
          </aside>
        </div>

        {/* Related Available Properties */}
        {related.length > 0 && (
          <section className="border-t border-white/10 pt-10 space-y-5">
            <h2 className="font-display text-3xl text-[#F4F1EA]">Related Available Plots</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {related.map((r) => (
                <article key={r.id} className="rounded-xl border border-white/10 bg-[#101318] p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-semibold text-[#C9A45C]">{r.plotNumber}</span>
                    <Badge tone="success">AVAILABLE</Badge>
                  </div>
                  <p className="text-xs font-medium text-[#F4F1EA]">{r.ventureName}</p>
                  <p className="font-mono text-xs text-[#A9A69E] tabular-nums">
                    {r.areaSqYd} sq yd · {r.facing} · {formatINR(r.totalPrice)}
                  </p>
                  <Button variant="outline" size="sm" onClick={() => onNavigate('PROPERTY_DETAIL', r.id)}>
                    Inspect Plot
                  </Button>
                </article>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 5.7 Property Comparison Page
// ============================================================================

export function DiscoveryComparePage({
  compareIds,
  onRemove,
  onClear,
  onNavigate,
}: DiscoveryNavHandlers & {
  compareIds: string[];
  onRemove: (id: string) => void;
  onClear: () => void;
}) {
  const { ventures, plots } = useAjaStore();

  useEffect(() => {
    recordDiscoveryEvent('COMPARISON_OPENED', { sourcePage: 'COMPARE' });
  }, []);

  const comparedProperties = useMemo(() => {
    const vMap = new Map(ventures.map((v) => [v.id, v]));
    const pMap = new Map(plots.map((p) => [p.id, p]));
    return compareIds
      .map((id) => {
        const plot = pMap.get(id);
        const venture = plot ? vMap.get(plot.ventureId) : undefined;
        return plot && venture ? projectPropertyForPublic(plot, venture) : null;
      })
      .filter((p): p is Property => Boolean(p));
  }, [compareIds, ventures, plots]);

  return (
    <div>
      <DiscoveryHeader
        eyebrow="5.7 Property Comparison"
        title="Compare up to four plots side by side"
        subtitle="Only approved public fields are compared. Missing values are labeled explicitly rather than inferred."
        breadcrumbs={[
          { label: 'Home', onClick: () => onNavigate('HOME') },
          { label: 'Properties', onClick: () => onNavigate('PROPERTIES') },
          { label: 'Compare' },
        ]}
      />
      <div className="mx-auto max-w-[1280px] px-5 py-12 lg:px-8">
        <PropertyComparisonTable
          properties={comparedProperties}
          onRemove={onRemove}
          onClear={onClear}
          onBrowse={() => onNavigate('PROPERTIES')}
          onViewDetail={(id) => onNavigate('PROPERTY_DETAIL', id)}
        />
      </div>
    </div>
  );
}
