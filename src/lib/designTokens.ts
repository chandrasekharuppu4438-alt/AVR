/**
 * AJA Real Estate — Chapter 3 Centralized Design Tokens & Brand Specification
 *
 * Single source of truth for brand identity, dark/light color tokens,
 * typography scale, spacing/radius scales, responsive breakpoints,
 * and deterministic WCAG 2.2 contrast ratio calculations.
 */

export interface BrandIdentitySpec {
  name: string;
  shortMark: string;
  tagline: string;
  positioning: string;
  logoStatus: 'TEXT_WORDMARK_PLACEHOLDER' | 'OFFICIAL_ASSET';
  logoAssetNote: string;
  documentFooter: string;
  iconLibrary: string;
  visualTraits: string[];
}

export interface ColorToken {
  name: string;
  cssVar: string;
  dark: string;
  light: string;
  usage: string;
  category: 'BRAND' | 'SURFACE' | 'BORDER' | 'TEXT' | 'SEMANTIC';
}

export interface TypographyToken {
  role: string;
  family: string;
  sizeDesktop: string;
  sizeMobile: string;
  weight: string;
  lineHeight: string;
  letterSpacing: string;
  numericStyle?: string;
}

export interface BreakpointSpec {
  name: 'Mobile' | 'Tablet' | 'Desktop' | 'Large Desktop';
  minPx: number;
  maxPx: number | null;
  testViewport: string;
  layoutRule: string;
}

export const BRAND_IDENTITY: BrandIdentitySpec = {
  name: 'AJA Real Estate',
  shortMark: 'AJA',
  tagline: 'Architectural Land Assets & Transparent Advisory Network',
  positioning:
    'Premium Indian real estate development & channel advisory platform combining RERA-registered plotted layouts, 3D masterplans, and deterministic commission governance.',
  logoStatus: 'TEXT_WORDMARK_PLACEHOLDER',
  logoAssetNote:
    'No official raster/SVG logo exists in /public. Using a swappable editorial serif text wordmark (BrandWordmark.tsx) so an official emblem can be dropped in later without layout changes.',
  documentFooter: 'AJA Real Estate · Regulated Plotted Developments · Andhra Pradesh, India',
  iconLibrary: 'lucide-react (1.5px–2px stroke, consistent sizing)',
  visualTraits: [
    'Elegant',
    'Trustworthy',
    'Professional',
    'Modern',
    'Premium',
    'Clean',
    'Corporate',
  ],
};

export const COLOR_TOKENS: ColorToken[] = [
  // Brand & Accents
  { name: 'Primary Accent (Gold)', cssVar: '--aja-accent', dark: '#C9A45C', light: '#8A6721', usage: 'Primary CTAs, active nav, brand dividers', category: 'BRAND' },
  { name: 'Primary Accent Hover', cssVar: '--aja-accent-hover', dark: '#D8B772', light: '#70531A', usage: 'Hover/focus interactive emphasis', category: 'BRAND' },
  { name: 'Secondary Accent (Deep Navy/Gold Dim)', cssVar: '--aja-accent-muted', dark: '#8D723D', light: '#1B2A44', usage: 'Secondary badges, subtle borders', category: 'BRAND' },

  // Surfaces
  { name: 'Canvas Background', cssVar: '--aja-bg', dark: '#090B0E', light: '#F8F6F1', usage: 'Root page background', category: 'SURFACE' },
  { name: 'Primary Surface', cssVar: '--aja-surface', dark: '#101318', light: '#FFFFFF', usage: 'Cards, tables, sidebar panels', category: 'SURFACE' },
  { name: 'Elevated Surface', cssVar: '--aja-surface-elevated', dark: '#161B22', light: '#F1EDE4', usage: 'Dialogs, drawers, dropdown menus', category: 'SURFACE' },

  // Borders
  { name: 'Subtle Border', cssVar: '--aja-border', dark: '#222730', light: '#E3DDD0', usage: 'Hairline dividers, table rules, cards', category: 'BORDER' },
  { name: 'Strong Border', cssVar: '--aja-border-strong', dark: '#343C4A', light: '#C8BFA8', usage: 'Input outlines, active panels', category: 'BORDER' },

  // Text
  { name: 'Primary Text', cssVar: '--aja-text', dark: '#F4F1EA', light: '#121923', usage: 'Headings, KPI values, body copy', category: 'TEXT' },
  { name: 'Muted Text', cssVar: '--aja-text-muted', dark: '#A9A69E', light: '#4E5664', usage: 'Descriptions, table headers, captions', category: 'TEXT' },
  { name: 'Subtle Text', cssVar: '--aja-text-subtle', dark: '#8C929C', light: '#626A78', usage: 'Metadata, secondary timestamps', category: 'TEXT' },

  // Semantics
  { name: 'Success (Available / Verified)', cssVar: '--aja-success', dark: '#44B688', light: '#166547', usage: 'Available plots, verified payments, pass states', category: 'SEMANTIC' },
  { name: 'Warning (Reserved / Pending)', cssVar: '--aja-warning', dark: '#E5B354', light: '#8F5D0A', usage: 'Reserved plots, pending approvals, deferred config', category: 'SEMANTIC' },
  { name: 'Error (Sold / Rejected)', cssVar: '--aja-error', dark: '#E06C6C', light: '#9E2A2B', usage: 'Form validation errors, destructive actions, rejected KYC', category: 'SEMANTIC' },
  { name: 'Info (Advisory / Neutral)', cssVar: '--aja-info', dark: '#7CA8D8', light: '#1E4E79', usage: 'System hints, contextual tooltips', category: 'SEMANTIC' },
];

export const TYPOGRAPHY_SCALE: TypographyToken[] = [
  { role: 'Display / Hero H1', family: 'Cormorant Garamond (serif)', sizeDesktop: '3.5rem (56px)', sizeMobile: '2.25rem (36px)', weight: '500–600', lineHeight: '1.1', letterSpacing: '-0.02em' },
  { role: 'Page Heading H1', family: 'Cormorant Garamond (serif)', sizeDesktop: '1.875rem (30px)', sizeMobile: '1.5rem (24px)', weight: '500', lineHeight: '1.2', letterSpacing: '-0.01em' },
  { role: 'Section Heading H2', family: 'Cormorant Garamond (serif)', sizeDesktop: '1.5rem (24px)', sizeMobile: '1.25rem (20px)', weight: '500', lineHeight: '1.25', letterSpacing: '-0.005em' },
  { role: 'Card Heading H3', family: 'Plus Jakarta Sans (sans)', sizeDesktop: '1rem (16px)', sizeMobile: '0.9375rem (15px)', weight: '600', lineHeight: '1.4', letterSpacing: '0' },
  { role: 'Body Copy', family: 'Plus Jakarta Sans (sans)', sizeDesktop: '0.875rem (14px)', sizeMobile: '0.875rem (14px)', weight: '400', lineHeight: '1.6', letterSpacing: '0' },
  { role: 'Form Label & UI Control', family: 'Plus Jakarta Sans (sans)', sizeDesktop: '0.75rem (12px)', sizeMobile: '0.75rem (12px)', weight: '500', lineHeight: '1.4', letterSpacing: '0.01em' },
  { role: 'Numeric KPI / Ledger', family: 'JetBrains Mono (mono)', sizeDesktop: '1.25rem (20px)', sizeMobile: '1.125rem (18px)', weight: '600', lineHeight: '1.2', letterSpacing: '-0.01em', numericStyle: 'tabular-nums' },
  { role: 'Data Table Cell / Code', family: 'JetBrains Mono (mono)', sizeDesktop: '0.75rem (12px)', sizeMobile: '0.75rem (12px)', weight: '400–500', lineHeight: '1.45', letterSpacing: '0', numericStyle: 'tabular-nums' },
];

export const RESPONSIVE_BREAKPOINTS: BreakpointSpec[] = [
  { name: 'Mobile', minPx: 320, maxPx: 767, testViewport: '375 × 812', layoutRule: 'Single column stack, slide-out nav drawer, scrollable tables, sticky CTA accessibility' },
  { name: 'Tablet', minPx: 768, maxPx: 1023, testViewport: '768 × 1024', layoutRule: '2-column grids, collapsible nav drawer, balanced form grids, responsive charts' },
  { name: 'Desktop', minPx: 1024, maxPx: 1439, testViewport: '1366 × 768', layoutRule: 'Persistent collapsible sidebar, 3–4 column KPI grids, full table density' },
  { name: 'Large Desktop', minPx: 1440, maxPx: null, testViewport: '1920 × 1080', layoutRule: 'Centered max-w-[1280px–1440px] readable measure, balanced whitespace, zero stretch distortion' },
];

export const SPACING_AND_RADIUS_TOKENS = {
  spacingUnitPx: 4,
  cardPadding: '20px–24px (p-5 / p-6)',
  sectionGap: '32px (space-y-8)',
  controlHeight: '36px–40px (min-h-9 / h-10)',
  radiusButton: '6px (rounded-md)',
  radiusCard: '8px (rounded-lg)',
  radiusInput: '6px (rounded-md)',
  radiusModal: '12px (rounded-xl)',
} as const;

// ---------- WCAG 2.2 Relative Luminance & Contrast Helpers ----------

function parseHexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function channelToLinear(v: number): number {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHexToRgb(hex);
  return 0.2126 * channelToLinear(r) + 0.7152 * channelToLinear(g) + 0.0722 * channelToLinear(b);
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const bright = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return Number(((bright + 0.05) / (dark + 0.05)).toFixed(2));
}

export interface ContrastAuditPair {
  id: string;
  theme: 'DARK' | 'LIGHT';
  label: string;
  foreground: string;
  background: string;
  minRatio: number; // 4.5 for AA normal text, 3.0 for AA large text / UI
}

export const CONTRAST_AUDIT_PAIRS: ContrastAuditPair[] = [
  { id: 'D1', theme: 'DARK', label: 'Primary Ivory text on Obsidian canvas', foreground: '#F4F1EA', background: '#090B0E', minRatio: 4.5 },
  { id: 'D2', theme: 'DARK', label: 'Muted text on Primary Surface card', foreground: '#A9A69E', background: '#101318', minRatio: 4.5 },
  { id: 'D3', theme: 'DARK', label: 'Gold accent text on Primary Surface', foreground: '#C9A45C', background: '#101318', minRatio: 4.5 },
  { id: 'D4', theme: 'DARK', label: 'Obsidian button text on Gold CTA', foreground: '#090B0E', background: '#C9A45C', minRatio: 4.5 },
  { id: 'D5', theme: 'DARK', label: 'Success green text on Primary Surface', foreground: '#44B688', background: '#101318', minRatio: 4.5 },
  { id: 'D6', theme: 'DARK', label: 'Warning gold text on Primary Surface', foreground: '#E5B354', background: '#101318', minRatio: 4.5 },
  { id: 'D7', theme: 'DARK', label: 'Error text on Primary Surface', foreground: '#E06C6C', background: '#101318', minRatio: 4.5 },
  { id: 'L1', theme: 'LIGHT', label: 'Deep charcoal text on Warm Ivory canvas', foreground: '#121923', background: '#F8F6F1', minRatio: 4.5 },
  { id: 'L2', theme: 'LIGHT', label: 'Muted slate text on White card', foreground: '#4E5664', background: '#FFFFFF', minRatio: 4.5 },
  { id: 'L3', theme: 'LIGHT', label: 'Dark gold accent text on White card', foreground: '#8A6721', background: '#FFFFFF', minRatio: 4.5 },
  { id: 'L4', theme: 'LIGHT', label: 'White button text on Dark Gold CTA', foreground: '#FFFFFF', background: '#8A6721', minRatio: 4.5 },
  { id: 'L5', theme: 'LIGHT', label: 'Success text on White card', foreground: '#166547', background: '#FFFFFF', minRatio: 4.5 },
];
