import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  projectPlotForPublic,
  projectPropertyForPublic,
  projectVentureForPublic,
  sanitizePublicHighlights,
} from '../src/lib/publicProjection';
import {
  filterAndSortProperties,
  filterAndSortVentures,
  getRelatedProperties,
  parseSearchFilterFromParams,
  serializeSearchFilterToParams,
} from '../src/lib/propertyDiscovery';
import { deterministicRecommendationService } from '../src/lib/propertyRecommendations';
import {
  MAX_COMPARISON_ITEMS,
  addToComparison,
  clearComparison,
  decodeComparisonIds,
  encodeComparisonIds,
  toggleComparison,
} from '../src/lib/propertyComparison';
import {
  computeDiscoveryAnalyticsSummary,
  sanitizeQueryLengthBucket,
} from '../src/lib/discoveryAnalytics';
import { parsePublicHash } from '../src/lib/publicRoutes';
import { Plot, Venture } from '../src/types/aja';

const REQUIRED_CH5_DOCS = [
  'docs/PROPERTY_DISCOVERY_ARCHITECTURE.md',
  'docs/VENTURE_LISTING_AND_CATEGORIZATION.md',
  'docs/PROPERTY_SEARCH_FILTERING.md',
  'docs/PROPERTY_DETAILS.md',
  'docs/PROPERTY_IMAGE_GALLERY.md',
  'docs/LOCATION_MAP_INTEGRATION.md',
  'docs/PROPERTY_COMPARISON.md',
  'docs/PROPERTY_RECOMMENDATION_ENGINE.md',
  'docs/PROPERTY_DISCOVERY_ANALYTICS.md',
];

const FIXTURE_VENTURE_A: Venture = {
  id: 'fx-v1',
  ventureCode: 'FX-001',
  name: 'Alpha Approved Layout',
  location: 'Fixture Corridor A',
  district: 'Guntur',
  state: 'Andhra Pradesh',
  reraNumber: 'DEMO-001',
  developer: 'Fixture Dev',
  totalAcres: 30,
  totalPlots: 3,
  defaultRateColumn: 2000,
  pricePerSqYd: 20000,
  launchDate: '2026-02-01',
  status: 'ACTIVE',
  tagline: 'Fixture approved residential venture',
  description: 'CRDA approved layout fixture for automated unit testing.',
  highlights: [
    '40-ft avenue road',
    'Commission Rate Column A (₹2,000 / sq yd)',
    'Park zone',
  ],
  accentTint: '#1E7E5A',
};

const FIXTURE_VENTURE_B: Venture = {
  ...FIXTURE_VENTURE_A,
  id: 'fx-v2',
  ventureCode: 'FX-002',
  name: 'Beta Open Plot Enclave',
  location: 'Fixture Corridor B',
  district: 'Visakhapatnam',
  defaultRateColumn: 1500,
  pricePerSqYd: 15000,
  launchDate: '2026-05-01',
  status: 'PRE_LAUNCH',
  description: 'Fixture open plot venture for automated testing.',
  highlights: ['Open plot access road', 'Commission Rate Column C (₹1,500 / sq yd)'],
};

const FIXTURE_PLOTS: Plot[] = [
  {
    id: 'fx-p1',
    plotNumber: 'A-01',
    ventureId: 'fx-v1',
    row: 0,
    col: 0,
    widthFt: 40,
    lengthFt: 54,
    areaSqYd: 240,
    facing: 'Corner',
    pricePerSqYd: 21500,
    commissionRateColumn: 2000,
    totalPrice: 5160000,
    status: 'AVAILABLE',
    isCorner: true,
    reservedByMemberId: 'MEM-SECRET',
    customerName: 'Private Customer',
    bookingId: 'BKG-SECRET',
  },
  {
    id: 'fx-p2',
    plotNumber: 'A-02',
    ventureId: 'fx-v1',
    row: 0,
    col: 1,
    widthFt: 33,
    lengthFt: 50,
    areaSqYd: 183,
    facing: 'East',
    pricePerSqYd: 20000,
    commissionRateColumn: 2000,
    totalPrice: 3660000,
    status: 'AVAILABLE',
    isCorner: false,
  },
  {
    id: 'fx-p3',
    plotNumber: 'B-01',
    ventureId: 'fx-v2',
    row: 0,
    col: 0,
    widthFt: 36,
    lengthFt: 50,
    areaSqYd: 200,
    facing: 'North',
    pricePerSqYd: 15000,
    commissionRateColumn: 1500,
    totalPrice: 3000000,
    status: 'SOLD',
    isCorner: false,
    customerName: 'Sold Buyer PII',
  },
];

const PUBLIC_PROPS = FIXTURE_PLOTS.map((p) =>
  projectPropertyForPublic(p, p.ventureId === 'fx-v1' ? FIXTURE_VENTURE_A : FIXTURE_VENTURE_B)
);

test('Public projection strips commission columns, internal highlight bullets, PII, and fabricated coords/images', () => {
  const cleanHighlights = sanitizePublicHighlights(FIXTURE_VENTURE_A.highlights);
  assert.equal(cleanHighlights.some((h) => /commission/i.test(h)), false);
  assert.equal(cleanHighlights.includes('40-ft avenue road'), true);

  const pubV = projectVentureForPublic(FIXTURE_VENTURE_A, FIXTURE_PLOTS);
  assert.equal('defaultRateColumn' in (pubV as unknown as Record<string, unknown>), false);
  assert.equal(pubV.highlights.some((h) => /commission/i.test(h)), false);
  assert.equal(pubV.locationMeta.coordinates, null);
  assert.equal(pubV.images.length, 0);
  assert.equal(pubV.reraVerificationStatus, 'PENDING_VERIFICATION');

  const pubPlot = projectPlotForPublic(FIXTURE_PLOTS[0], FIXTURE_VENTURE_A) as unknown as Record<string, unknown>;
  assert.equal('commissionRateColumn' in pubPlot, false);
  assert.equal('reservedByMemberId' in pubPlot, false);
  assert.equal('customerName' in pubPlot, false);
  assert.equal('bookingId' in pubPlot, false);

  const prop = PUBLIC_PROPS[0];
  assert.equal(prop.location.coordinates, null);
  assert.equal(prop.images.length, 0);
  assert.equal(prop.approvalStatus, 'PENDING_VERIFICATION');
});

test('Venture categorization, filtering, and pagination work deterministically', () => {
  const pubVentures = [
    projectVentureForPublic(FIXTURE_VENTURE_A, FIXTURE_PLOTS),
    projectVentureForPublic(FIXTURE_VENTURE_B, FIXTURE_PLOTS),
  ];

  const gunturOnly = filterAndSortVentures(pubVentures, { district: 'Guntur' });
  assert.equal(gunturOnly.total, 1);
  assert.equal(gunturOnly.items[0].id, 'fx-v1');

  const recent = filterAndSortVentures(pubVentures, { visibility: 'RECENT', pageSize: 1, page: 1 });
  assert.equal(recent.totalPages, 2);
  assert.equal(recent.items[0].id, 'fx-v2');
});

test('Property search, combined filters, sorting, and URL query persistence work cleanly', () => {
  const bySearch = filterAndSortProperties(PUBLIC_PROPS, { query: 'A-01', availability: 'ALL' });
  assert.equal(bySearch.total, 1);
  assert.equal(bySearch.items[0].id, 'fx-p1');

  const combined = filterAndSortProperties(PUBLIC_PROPS, {
    ventureId: 'fx-v1',
    minArea: 200,
    feature: 'corner',
    availability: 'AVAILABLE',
  });
  assert.equal(combined.total, 1);
  assert.equal(combined.items[0].plotNumber, 'A-01');

  const priceDesc = filterAndSortProperties(PUBLIC_PROPS, { availability: 'ALL', sortBy: 'PRICE_DESC' });
  assert.deepEqual(priceDesc.items.map((p) => p.id), ['fx-p1', 'fx-p2', 'fx-p3']);

  const areaAsc = filterAndSortProperties(PUBLIC_PROPS, { availability: 'ALL', sortBy: 'AREA_ASC' });
  assert.deepEqual(areaAsc.items.map((p) => p.id), ['fx-p2', 'fx-p3', 'fx-p1']);

  const serialized = serializeSearchFilterToParams({
    query: 'corner',
    ventureId: 'fx-v1',
    location: 'Guntur',
    category: 'ALL',
    minArea: 180,
    availability: 'ALL',
    feature: 'corner',
    sortBy: 'AREA_DESC',
    page: 2,
    pageSize: 12,
  });
  const parsed = parseSearchFilterFromParams(serialized);
  assert.equal(parsed.query, 'corner');
  assert.equal(parsed.ventureId, 'fx-v1');
  assert.equal(parsed.location, 'Guntur');
  assert.equal(parsed.minArea, 180);
  assert.equal(parsed.sortBy, 'AREA_DESC');
  assert.equal(parsed.page, 2);

  const hashMatch = parsePublicHash(`#/properties?${serialized}`);
  assert.equal(hashMatch.page, 'PROPERTIES');
  assert.ok(hashMatch.search?.includes('venture=fx-v1'));
});

test('Related properties exclude self and unavailable plots', () => {
  const related = getRelatedProperties(PUBLIC_PROPS[0], PUBLIC_PROPS, 3);
  assert.equal(related.some((p) => p.id === 'fx-p1'), false);
  assert.equal(related.some((p) => p.availability === 'SOLD'), false);
  assert.equal(related.length, 1);
  assert.equal(related[0].id, 'fx-p2');
});

test('Comparison enforces max-4 limit and validates shareable URL IDs safely', () => {
  let ids: string[] = [];
  ids = addToComparison(ids, 'p1');
  ids = addToComparison(ids, 'p2');
  ids = addToComparison(ids, 'p3');
  ids = addToComparison(ids, 'p4');
  const overflow = toggleComparison(ids, 'p5');
  assert.equal(overflow.limitReached, true);
  assert.equal(overflow.next.length, MAX_COMPARISON_ITEMS);

  const encoded = encodeComparisonIds([...ids, 'bad id! <script>']);
  assert.equal(decodeComparisonIds(encoded).length, 4);
  assert.equal(decodeComparisonIds(encoded).some((id) => id.includes('script')), false);
  assert.deepEqual(clearComparison(), []);
});

test('Recommendation engine is deterministic, explainable, excludes SOLD plots, and never invents prefs', () => {
  const emptyPrefs = deterministicRecommendationService.recommend(PUBLIC_PROPS, {
    requiredFeatures: [],
  });
  assert.equal(emptyPrefs.length, 0);

  const recs = deterministicRecommendationService.recommend(
    PUBLIC_PROPS,
    {
      preferredDistrict: 'Guntur',
      maxBudget: 4000000,
      requiredFeatures: ['east'],
    },
    3
  );
  assert.ok(recs.length >= 1);
  assert.equal(recs[0].property.id, 'fx-p2');
  assert.equal(recs[0].engineType, 'DETERMINISTIC_RULES');
  assert.equal(recs.some((r) => r.property.availability !== 'AVAILABLE'), false);
  assert.ok(recs[0].reasons.length === 3);
  assert.equal(recs[0].matchPercentage, 100);
});

test('Discovery analytics aggregation computes exact counts and avoids storing raw query text', () => {
  assert.equal(sanitizeQueryLengthBucket('east'), 'SHORT');
  assert.equal(sanitizeQueryLengthBucket('east facing plot'), 'MEDIUM');
  assert.equal(sanitizeQueryLengthBucket('very long search phrase about plots'), 'LONG');

  const summary = computeDiscoveryAnalyticsSummary(
    [
      { id: '1', type: 'VENTURE_VIEWED', timestamp: '2026-12-28T00:00:00Z', ventureId: 'fx-v1', locationLabel: 'Guntur' },
      { id: '2', type: 'PROPERTY_VIEWED', timestamp: '2026-12-28T00:01:00Z', propertyId: 'fx-p1', ventureId: 'fx-v1', locationLabel: 'Guntur' },
      { id: '3', type: 'SEARCH_PERFORMED', timestamp: '2026-12-28T00:02:00Z', queryLengthBucket: 'SHORT' },
      { id: '4', type: 'FILTER_APPLIED', timestamp: '2026-12-28T00:03:00Z', filterKeys: ['venture', 'feature'] },
      { id: '5', type: 'COMPARISON_ADDED', timestamp: '2026-12-28T00:04:00Z', propertyId: 'fx-p1' },
      { id: '6', type: 'ENQUIRY_CTA_CLICKED', timestamp: '2026-12-28T00:05:00Z', ventureId: 'fx-v1' },
    ],
    [projectVentureForPublic(FIXTURE_VENTURE_A, FIXTURE_PLOTS)],
    PUBLIC_PROPS
  );

  assert.equal(summary.totalEvents, 6);
  assert.equal(summary.mostViewedVentures[0].count, 1);
  assert.equal(summary.mostViewedProperties[0].count, 1);
  assert.equal(summary.searchCount, 1);
  assert.equal(summary.comparisonAddCount, 1);
  assert.equal(summary.enquiryClickCount, 1);
  assert.equal(summary.popularLocations[0].label, 'Guntur');
});

test('All 9 required Chapter 5 docs/*.md files exist and are non-empty', () => {
  for (const relPath of REQUIRED_CH5_DOCS) {
    const absPath = path.resolve(relPath);
    assert.equal(fs.existsSync(absPath), true, `Missing required doc: ${relPath}`);
    const content = fs.readFileSync(absPath, 'utf-8').trim();
    assert.ok(content.length > 100, `Doc too short: ${relPath}`);
  }
});

test('Compare route parses cleanly and preserves legacy #financing anchor', () => {
  assert.deepEqual(parsePublicHash('#/compare?ids=p1,p2'), {
    page: 'COMPARE',
    search: 'ids=p1,p2',
  });
  assert.equal(parsePublicHash('#financing').page, 'EMI');
  assert.equal(parsePublicHash('#/about').page, 'ABOUT');
});
