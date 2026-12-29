import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  BRAND_IDENTITY,
  COLOR_TOKENS,
  CONTRAST_AUDIT_PAIRS,
  RESPONSIVE_BREAKPOINTS,
  TYPOGRAPHY_SCALE,
  getContrastRatio,
} from '../src/lib/designTokens.ts';
import {
  PORTAL_NAV_DEFINITIONS,
  PUBLIC_NAV_LINKS,
  getAuthorizedNavForRole,
  isTabAllowedForRole,
} from '../src/lib/navigationConfig.ts';
import {
  ACCESSIBILITY_CHECKLIST,
  CHAPTER_3_SUBMODULES,
  COMPONENT_CATALOG,
} from '../src/data/chapter3UiUx.ts';

test('Chapter 3 contains exactly 9 complete submodules (3.1–3.9)', () => {
  assert.equal(CHAPTER_3_SUBMODULES.length, 9);
  CHAPTER_3_SUBMODULES.forEach((sub, idx) => {
    assert.equal(sub.code, `3.${idx + 1}`);
    assert.ok(sub.title.length > 5);
    assert.ok(sub.keyPoints.length >= 3);
    assert.ok(sub.deliverable.length > 5);
    assert.equal(sub.status, 'COMPLETE');
  });
});

test('Brand identity preserves AJA Real Estate without inventing an unofficial logo', () => {
  assert.equal(BRAND_IDENTITY.name, 'AJA Real Estate');
  assert.equal(BRAND_IDENTITY.shortMark, 'AJA');
  assert.equal(BRAND_IDENTITY.logoStatus, 'TEXT_WORDMARK_PLACEHOLDER');
  assert.ok(BRAND_IDENTITY.visualTraits.length >= 5);
});

test('All audited dark and light theme color pairings meet WCAG 2.2 AA contrast (>= 4.5:1)', () => {
  assert.ok(COLOR_TOKENS.length >= 12);
  assert.ok(CONTRAST_AUDIT_PAIRS.length >= 10);
  CONTRAST_AUDIT_PAIRS.forEach((pair) => {
    const ratio = getContrastRatio(pair.foreground, pair.background);
    assert.ok(
      ratio >= pair.minRatio,
      `Contrast failure for ${pair.id} (${pair.label}): got ${ratio}:1, required >= ${pair.minRatio}:1`
    );
  });
});

test('Typography scale covers display, body, form, and tabular numeric roles', () => {
  assert.ok(TYPOGRAPHY_SCALE.length >= 7);
  assert.ok(TYPOGRAPHY_SCALE.some((t) => t.family.includes('Cormorant Garamond')));
  assert.ok(TYPOGRAPHY_SCALE.some((t) => t.family.includes('Plus Jakarta Sans')));
  assert.ok(TYPOGRAPHY_SCALE.some((t) => t.numericStyle === 'tabular-nums'));
});

test('Responsive breakpoints cover Mobile, Tablet, Desktop, and Large Desktop', () => {
  assert.equal(RESPONSIVE_BREAKPOINTS.length, 4);
  const names = RESPONSIVE_BREAKPOINTS.map((b) => b.name);
  assert.deepEqual(names, ['Mobile', 'Tablet', 'Desktop', 'Large Desktop']);
  assert.equal(RESPONSIVE_BREAKPOINTS[0].minPx, 320);
  assert.equal(RESPONSIVE_BREAKPOINTS[3].minPx, 1440);
});

test('Permission-aware navigation restricts CUSTOMER and preserves CHAIRMAN full visibility', () => {
  assert.ok(PUBLIC_NAV_LINKS.length >= 5);
  assert.ok(PUBLIC_NAV_LINKS.some((l) => l.href === '#financing'));

  const chairNav = getAuthorizedNavForRole('CHAIRMAN');
  assert.equal(chairNav.length, PORTAL_NAV_DEFINITIONS.length);

  // Customer MUST NOT see executive/admin/commission/audit modules
  assert.equal(isTabAllowedForRole('audit', 'CUSTOMER'), false);
  assert.equal(isTabAllowedForRole('settings', 'CUSTOMER'), false);
  assert.equal(isTabAllowedForRole('commissions', 'CUSTOMER'), false);
  assert.equal(isTabAllowedForRole('reports', 'CUSTOMER'), false);
  assert.equal(isTabAllowedForRole('design-system', 'CUSTOMER'), false);

  // Customer MUST retain core buyer modules
  assert.equal(isTabAllowedForRole('overview', 'CUSTOMER'), true);
  assert.equal(isTabAllowedForRole('bookings', 'CUSTOMER'), true);
  assert.equal(isTabAllowedForRole('payments', 'CUSTOMER'), true);
  assert.equal(isTabAllowedForRole('emi', 'CUSTOMER'), true);

  // Agent sees commission & CRM, not audit logs or system settings
  assert.equal(isTabAllowedForRole('commissions', 'AGENT'), true);
  assert.equal(isTabAllowedForRole('crm', 'AGENT'), true);
  assert.equal(isTabAllowedForRole('audit', 'AGENT'), false);
  assert.equal(isTabAllowedForRole('settings', 'AGENT'), false);
});

test('Component library catalog and accessibility checklist are populated', () => {
  assert.ok(COMPONENT_CATALOG.length >= 14);
  assert.ok(ACCESSIBILITY_CHECKLIST.length >= 7);
  assert.ok(ACCESSIBILITY_CHECKLIST.filter((i) => i.status === 'IMPLEMENTED').length >= 6);
});

test('All 9 required Chapter 3 docs/*.md files exist and are non-empty', () => {
  const requiredDocs = [
    'docs/BRAND_GUIDELINES.md',
    'docs/UI_UX_DESIGN_SYSTEM.md',
    'docs/COLOR_TYPOGRAPHY.md',
    'docs/COMPONENT_LIBRARY.md',
    'docs/NAVIGATION_INFORMATION_ARCHITECTURE.md',
    'docs/RESPONSIVE_DESIGN.md',
    'docs/DASHBOARD_DESIGN.md',
    'docs/ACCESSIBILITY_STANDARDS.md',
    'docs/UI_UX_VALIDATION.md',
  ];
  requiredDocs.forEach((rel) => {
    const abs = path.resolve(process.cwd(), rel);
    assert.ok(fs.existsSync(abs), `Missing required Chapter 3 doc: ${rel}`);
    const stat = fs.statSync(abs);
    assert.ok(stat.size > 400, `Chapter 3 doc too small: ${rel} (${stat.size} bytes)`);
  });
});

test('src/index.css defines both light and dark token variables and reduced-motion rule', () => {
  const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
  assert.ok(css.includes(':root {'));
  assert.ok(css.includes('.dark {'));
  assert.ok(css.includes('--aja-bg:'));
  assert.ok(css.includes('--aja-accent:'));
  assert.ok(css.includes('prefers-reduced-motion: reduce'));
  assert.ok(css.includes('#aja-printable-doc'));
});
