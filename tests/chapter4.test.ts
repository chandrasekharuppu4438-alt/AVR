import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  CHAPTER_4_SUBMODULES,
  COMPANY_PUBLIC_PROFILE,
  LEADERSHIP_SLOTS,
  PUBLIC_SERVICES,
} from '../src/data/chapter4PublicContent';
import {
  projectPlotForPublic,
  projectVentureForPublic,
} from '../src/lib/publicProjection';
import {
  PUBLIC_ROUTE_PATHS,
  PUBLIC_SEO_MAP,
  PublicPageId,
  parsePublicHash,
} from '../src/lib/publicRoutes';
import {
  buildBreadcrumbJsonLd,
  buildOrganizationJsonLd,
} from '../src/lib/publicSeo';
import {
  MAX_ENQUIRY_MESSAGE_LENGTH,
  buildEnquiryFingerprint,
  validateEnquiryForm,
} from '../src/lib/enquiryValidation';
import { Plot, Venture } from '../src/types/aja';

const REQUIRED_CH4_DOCS = [
  'docs/PUBLIC_WEBSITE_ARCHITECTURE.md',
  'docs/HOMEPAGE_IMPLEMENTATION.md',
  'docs/ABOUT_COMPANY_PROFILE.md',
  'docs/LEADERSHIP_PRESENTATION.md',
  'docs/SERVICES_INFORMATION_ARCHITECTURE.md',
  'docs/CONTACT_ENQUIRY_WORKFLOW.md',
  'docs/PUBLIC_NAVIGATION.md',
  'docs/SEO_IMPLEMENTATION.md',
  'docs/PUBLIC_WEBSITE_PERFORMANCE.md',
];

const SAMPLE_VENTURE: Venture = {
  id: 'v-test',
  ventureCode: 'AJA-V1',
  name: 'Test Venture',
  location: 'Corridor A',
  district: 'NTR',
  state: 'Andhra Pradesh',
  reraNumber: 'P00000000000',
  developer: 'AJA Real Estate',
  totalAcres: 12,
  totalPlots: 20,
  defaultRateColumn: 2000,
  pricePerSqYd: 18500,
  launchDate: '2026-01-01',
  status: 'ACTIVE',
  tagline: 'Tagline',
  description: 'Description',
  highlights: ['Wide roads'],
  accentTint: '#C9A45C',
};

const SAMPLE_PLOT: Plot = {
  id: 'p-101',
  plotNumber: 'A-101',
  ventureId: 'v-test',
  row: 1,
  col: 1,
  widthFt: 30,
  lengthFt: 54,
  areaSqYd: 180,
  facing: 'East',
  pricePerSqYd: 18500,
  commissionRateColumn: 2000,
  totalPrice: 3330000,
  status: 'RESERVED',
  isCorner: true,
  reservedByMemberId: 'MEM-SECRET-01',
  customerName: 'Confidential Buyer Name',
  bookingId: 'BKG-INTERNAL-999',
};

test('Chapter 4 contains exactly 9 complete submodules (4.1–4.9)', () => {
  assert.equal(CHAPTER_4_SUBMODULES.length, 9);
  const codes = CHAPTER_4_SUBMODULES.map((m) => m.code);
  assert.deepEqual(codes, ['4.1', '4.2', '4.3', '4.4', '4.5', '4.6', '4.7', '4.8', '4.9']);
  for (const mod of CHAPTER_4_SUBMODULES) {
    assert.equal(mod.status, 'COMPLETE');
    assert.ok(mod.deliverable.startsWith('docs/'));
  }
});

test('Public hash router parses all 13 pages, legacy #financing, dynamic plot detail, and 404', () => {
  assert.equal(parsePublicHash('').page, 'HOME');
  assert.equal(parsePublicHash('#/').page, 'HOME');
  assert.equal(parsePublicHash('#masterplan').page, 'HOME');
  assert.equal(parsePublicHash('#financing').page, 'EMI');
  assert.equal(parsePublicHash('#/emi-planner').page, 'EMI');
  assert.equal(parsePublicHash('#/about').page, 'ABOUT');
  assert.equal(parsePublicHash('#/company-profile').page, 'COMPANY_PROFILE');
  assert.equal(parsePublicHash('#/leadership').page, 'LEADERSHIP');
  assert.equal(parsePublicHash('#/services').page, 'SERVICES');
  assert.equal(parsePublicHash('#ventures').page, 'VENTURES');
  assert.equal(parsePublicHash('#/ventures').page, 'VENTURES');
  assert.equal(parsePublicHash('#/properties').page, 'PROPERTIES');
  assert.deepEqual(parsePublicHash('#/properties/plot_42'), {
    page: 'PROPERTY_DETAIL',
    plotId: 'plot_42',
  });
  assert.equal(parsePublicHash('#contact').page, 'CONTACT');
  assert.equal(parsePublicHash('#/enquiry-confirmation').page, 'CONFIRMATION');
  assert.equal(parsePublicHash('#/privacy-policy').page, 'PRIVACY');
  assert.equal(parsePublicHash('#/terms').page, 'TERMS');
  assert.equal(parsePublicHash('#/non-existent-route').page, 'NOT_FOUND');

  // Every static route path resolves back to itself
  for (const [page, hash] of Object.entries(PUBLIC_ROUTE_PATHS)) {
    assert.equal(parsePublicHash(hash).page, page as PublicPageId);
  }
});

test('Public-data projection strips internal commission rate columns and PII', () => {
  const pubVenture = projectVentureForPublic(SAMPLE_VENTURE, [SAMPLE_PLOT]) as unknown as Record<string, unknown>;
  assert.equal('defaultRateColumn' in pubVenture, false);
  assert.equal('accentTint' in pubVenture, false);
  assert.equal(pubVenture.availablePlotCount, 0);

  const pubPlot = projectPlotForPublic(SAMPLE_PLOT, SAMPLE_VENTURE) as unknown as Record<string, unknown>;
  assert.equal('commissionRateColumn' in pubPlot, false);
  assert.equal('reservedByMemberId' in pubPlot, false);
  assert.equal('customerName' in pubPlot, false);
  assert.equal('bookingId' in pubPlot, false);
  assert.equal(pubPlot.plotNumber, 'A-101');
  assert.equal(pubPlot.ventureName, 'Test Venture');
});

test('Enquiry form validation enforces required fields, format bounds, message limit, and consent', () => {
  const invalid = validateEnquiryForm({
    fullName: 'A',
    mobile: '1234',
    email: 'bad-email',
    category: '',
    ventureId: 'v-1',
    message: 'x'.repeat(MAX_ENQUIRY_MESSAGE_LENGTH + 1),
    consent: false,
  });
  assert.ok(invalid.fullName);
  assert.ok(invalid.mobile);
  assert.ok(invalid.email);
  assert.ok(invalid.category);
  assert.ok(invalid.message);
  assert.ok(invalid.consent);

  const valid = validateEnquiryForm({
    fullName: 'Ravi Kumar',
    mobile: '+91 98765 43210',
    email: 'ravi@example.com',
    category: 'Plot Purchase Enquiry',
    ventureId: 'v-1',
    message: 'Interested in an East-facing corner plot.',
    consent: true,
  });
  assert.deepEqual(valid, {});

  const fpA = buildEnquiryFingerprint({
    fullName: 'Ravi Kumar',
    mobile: '+91 98765 43210',
    email: 'ravi@example.com',
    category: 'Plot Purchase Enquiry',
    ventureId: 'v-1',
    plotNumber: 'A-101',
    message: 'First message',
    consent: true,
  });
  const fpB = buildEnquiryFingerprint({
    fullName: '  ravi kumar ',
    mobile: '+91-9876543210',
    email: 'ravi@example.com',
    category: 'plot purchase enquiry',
    ventureId: 'v-1',
    plotNumber: 'A-101',
    message: 'Retry message',
    consent: true,
  });
  assert.equal(fpA, fpB);
});

test('Company profile and leadership slots contain no fabricated verified credentials or names', () => {
  assert.equal(COMPANY_PUBLIC_PROFILE.officeAddressStatus, 'PENDING_VERIFICATION');
  assert.equal(COMPANY_PUBLIC_PROFILE.socialLinks.length, 0);
  assert.ok(LEADERSHIP_SLOTS.length >= 3);
  for (const slot of LEADERSHIP_SLOTS) {
    assert.equal(slot.isVerified, false);
    assert.match(slot.displayName, /Pending/i);
  }
});

test('Public services distinguish OFFERED vs PLANNED items', () => {
  const offered = PUBLIC_SERVICES.filter((s) => s.availability === 'OFFERED');
  const planned = PUBLIC_SERVICES.filter((s) => s.availability === 'PLANNED');
  assert.ok(offered.length >= 4);
  assert.ok(planned.length >= 2);
  for (const svc of PUBLIC_SERVICES) {
    assert.ok(svc.enquiryCategory.length > 0);
    assert.ok(svc.benefits.length >= 2);
  }
});

test('SEO map defines unique non-empty titles & descriptions and valid JSON-LD graphs', () => {
  const entries = Object.values(PUBLIC_SEO_MAP);
  const titles = new Set(entries.map((e) => e.title));
  const descs = new Set(entries.map((e) => e.description));
  assert.equal(titles.size, entries.length);
  assert.equal(descs.size, entries.length);

  const org = buildOrganizationJsonLd('https://example.com');
  assert.equal(org['@context'], 'https://schema.org');
  assert.equal(org['@type'], 'Organization');
  assert.equal(org.name, 'AJA Real Estate');

  const crumbs = buildBreadcrumbJsonLd('VENTURES', 'https://example.com');
  assert.equal(crumbs['@type'], 'BreadcrumbList');
  assert.equal((crumbs.itemListElement as unknown[]).length, 2);
});

test('public/robots.txt, public/sitemap.xml, and all 9 Chapter 4 docs/*.md exist and are non-empty', () => {
  const robots = fs.readFileSync(path.resolve('public/robots.txt'), 'utf-8');
  assert.match(robots, /User-agent:\s*\*/);
  assert.match(robots, /Sitemap:/);

  const sitemap = fs.readFileSync(path.resolve('public/sitemap.xml'), 'utf-8');
  assert.match(sitemap, /<urlset/);
  assert.match(sitemap, /<\/urlset>/);

  for (const relPath of REQUIRED_CH4_DOCS) {
    const absPath = path.resolve(relPath);
    assert.equal(fs.existsSync(absPath), true, `Missing required doc: ${relPath}`);
    const content = fs.readFileSync(absPath, 'utf-8').trim();
    assert.ok(content.length > 100, `Doc too short: ${relPath}`);
  }
});
