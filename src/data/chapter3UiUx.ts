export interface Chapter3Submodule {
  code: string;
  title: string;
  summary: string;
  keyPoints: string[];
  deliverable: string;
  status: 'COMPLETE';
}

export interface UxPrinciple {
  title: string;
  description: string;
  application: string;
}

export interface ComponentCatalogItem {
  name: string;
  category: 'ACTION' | 'FORM' | 'DATA' | 'OVERLAY' | 'NAV' | 'FEEDBACK';
  variants: string;
  accessibilityNote: string;
}

export interface AccessibilityCheckItem {
  id: string;
  wcag: string;
  requirement: string;
  status: 'IMPLEMENTED' | 'PARTIAL_FUTURE';
  evidence: string;
}

export const CHAPTER_3_META = {
  chapter: 3,
  phase: 'UI/UX Design & Branding',
  title: 'UI/UX Design System & Brand Identity',
  targetStandard: 'WCAG 2.2 AA',
  summaryNote:
    'Formalizes AJA Real Estate’s luxury obsidian-and-gold design system with persistent light/dark theme tokens, a reusable TypeScript UI component library, permission-aware role navigation, responsive layouts (320px–1920px+), and an integrated validation showcase inside the live portal.',
};

export const CHAPTER_3_SUBMODULES: Chapter3Submodule[] = [
  {
    code: '3.1',
    title: 'AJA Real Estate Brand Identity',
    summary:
      'Establishes a restrained, corporate Indian real estate identity using deep charcoal/obsidian, champagne gold, warm ivory, and editorial serif typography.',
    keyPoints: [
      'No official logo asset found in /public — implemented swappable text-based BrandWordmark component (compact AJA monogram + full wordmark).',
      'Consistent positioning across public website header/footer, portal sidebar, mobile drawer, and printable statements.',
      'Uniform iconography via lucide-react with crisp stroke weights and zero mismatched clip-art.',
    ],
    deliverable: 'docs/BRAND_GUIDELINES.md & src/components/shared/BrandWordmark.tsx',
    status: 'COMPLETE',
  },
  {
    code: '3.2',
    title: 'UI/UX Design Principles',
    summary:
      'Defines predictable interaction standards across public visitors, customers, agents, managers, and executive leadership.',
    keyPoints: [
      'Clear visual hierarchy, 4px spacing grid, calm surfaces, restrained accents, and tabular-nums financial legibility.',
      'Consistent feedback patterns: toast notifications, loading skeletons, empty states, error banners, and confirmation dialogs.',
      'Zero visual clutter: subtle borders replace heavy shadows and excessive gradients.',
    ],
    deliverable: 'docs/UI_UX_DESIGN_SYSTEM.md',
    status: 'COMPLETE',
  },
  {
    code: '3.3',
    title: 'Color Palette & Typography',
    summary:
      'Centralizes semantic CSS custom properties for both Dark (obsidian/gold) and Light (warm ivory/charcoal/gold) themes plus full typography scale.',
    keyPoints: [
      'Cormorant Garamond (display), Plus Jakarta Sans (body/forms), JetBrains Mono with tabular-nums (ledgers/KPIs).',
      'WCAG 2.2 AA contrast audit mathematically verified via getContrastRatio() in src/lib/designTokens.ts.',
      'Theme preference persisted safely via ThemeContext (defaults to signature dark obsidian/gold).',
    ],
    deliverable: 'docs/COLOR_TYPOGRAPHY.md, src/index.css & src/lib/designTokens.ts',
    status: 'COMPLETE',
  },
  {
    code: '3.4',
    title: 'Design System & Component Library',
    summary:
      'Implements reusable, accessible TypeScript components with consistent variants across actions, forms, data display, overlays, navigation, and feedback.',
    keyPoints: [
      'Buttons (primary, secondary, outline, ghost, destructive, loading, disabled) & IconButton.',
      'Accessible Input, Textarea, Select, Checkbox, RadioGroup, DateField, SearchInput with aria-invalid & role="alert" errors.',
      'ModalDialog, ConfirmDialog, Drawer, Tabs, DropdownMenu, Tooltip, Breadcrumbs, Pagination, DataTable, Skeleton, EmptyState, ErrorState.',
    ],
    deliverable: 'docs/COMPONENT_LIBRARY.md & src/components/ui/index.tsx',
    status: 'COMPLETE',
  },
  {
    code: '3.5',
    title: 'Navigation & Information Architecture',
    summary:
      'Centralizes public website navigation and permission-aware grouped sidebar menus tailored to all 5 roles.',
    keyPoints: [
      'CUSTOMER role restricted to profile, masterplan, properties, inventory, bookings, payment history, EMI planner, and notifications.',
      'CHAIRMAN & SENIOR_MANAGEMENT retain Audit Logs, Cadre Settings, Executive Reports, and Governance Specs.',
      'Preserves every existing PortalTab ID and route behavior without breaking deep links.',
    ],
    deliverable: 'docs/NAVIGATION_INFORMATION_ARCHITECTURE.md & src/lib/navigationConfig.ts',
    status: 'COMPLETE',
  },
  {
    code: '3.6',
    title: 'Responsive Web Design',
    summary:
      'Supports Mobile (320–767px), Tablet (768–1023px), Desktop (1024–1439px), and Large Desktop (1440px+) with controlled overflow.',
    keyPoints: [
      'Mobile drawer navigation, collapsible desktop sidebar, responsive header controls, horizontally scrollable DataTable wrapper.',
      'Tested layout structure for 375×812, 768×1024, 1366×768, and 1920×1080 viewports.',
      'overflow-x: clip on body prevents accidental horizontal page jitter.',
    ],
    deliverable: 'docs/RESPONSIVE_DESIGN.md',
    status: 'COMPLETE',
  },
  {
    code: '3.7',
    title: 'Dashboard Layout & User Experience',
    summary:
      'Upgrades the shared portal chrome with BrandWordmark, collapsible sidebar, skip link, breadcrumbs, theme switcher, and quiet branded footer.',
    keyPoints: [
      'Preserves live AjaStoreContext + Firestore cloud sync + role switcher + unread notification bell.',
      'Executive Reports & Reconciliation, stacked inventory chart, and both EMI planners remain fully operational.',
      'Consistent max-width container and calm card cadence across tabs.',
    ],
    deliverable: 'docs/DASHBOARD_DESIGN.md & DashboardPortal.tsx',
    status: 'COMPLETE',
  },
  {
    code: '3.8',
    title: 'Accessibility & Usability (WCAG 2.2 AA)',
    summary:
      'Embeds semantic landmarks, keyboard Escape handling, visible focus rings, screen-reader announcements, and reduced-motion rules.',
    keyPoints: [
      'Skip-to-main-content link, aria-current breadcrumbs, aria-expanded menus, role="dialog"/aria-modal overlays, role="alert" form errors.',
      'Deterministic contrast verification checks all dark & light primary/muted/semantic text pairings >= 4.5:1.',
      'Respects prefers-reduced-motion media query globally in src/index.css.',
    ],
    deliverable: 'docs/ACCESSIBILITY_STANDARDS.md',
    status: 'COMPLETE',
  },
  {
    code: '3.9',
    title: 'UI/UX Prototyping & Design Validation',
    summary:
      'Integrates an interactive Design System Showcase directly into the live portal alongside automated Chapter 3 verification tests.',
    keyPoints: [
      'Live preview of buttons, forms, validation errors, modal/confirm/drawer overlays, dropdown, tabs, tooltip, pagination, toast, skeleton, empty & error states.',
      'Includes theme switcher preview, live WCAG contrast ratios, breakpoint specs, and CSV/JSON/print export.',
      'Verified alongside Chapter 1 (10/10) and Chapter 2 (15/15) regression tests.',
    ],
    deliverable: 'docs/UI_UX_VALIDATION.md, DesignSystemTab.tsx & tests/chapter3.test.ts',
    status: 'COMPLETE',
  },
];

export const UX_PRINCIPLES: UxPrinciple[] = [
  {
    title: 'Financial Precision First',
    description: 'Every monetary, area, percentage, and plot count aligns vertically with JetBrains Mono tabular-nums.',
    application: 'Commission statements, TDS reconciliation, EMI amortization tables, KPI cards.',
  },
  {
    title: 'Calm Executive Hierarchy',
    description: 'Low-noise charcoal/ivory surfaces let gold accents and semantic status indicators signal only what matters.',
    application: 'Dashboard overview, ReportsTab, role-aware sidebar.',
  },
  {
    title: 'Zero-Surprise Interactions',
    description: 'Destructive or irreversible actions confirm clearly; every form validates inline with screen-reader alerts.',
    application: 'ConfirmDialog, FormInput aria-invalid/role="alert", ToastStack.',
  },
  {
    title: 'Progressive Disclosure',
    description: 'Show only authorized modules per role and reveal deep detail in drawers, tabs, and printable statements.',
    application: 'navigationConfig.ts, Drawer, Tabs, DocumentPrintModal.',
  },
];

export const COMPONENT_CATALOG: ComponentCatalogItem[] = [
  { name: 'Button', category: 'ACTION', variants: 'primary, secondary, outline, ghost, destructive, loading, disabled', accessibilityNote: 'Native button, aria-busy when loading, visible focus ring' },
  { name: 'IconButton', category: 'ACTION', variants: 'primary, secondary, outline, ghost, destructive · sm/md/lg', accessibilityNote: 'Mandatory aria-label & title tooltip' },
  { name: 'Input / DateField', category: 'FORM', variants: 'default, hint, error, required, disabled', accessibilityNote: 'Linked label/htmlFor, aria-invalid, role="alert" error' },
  { name: 'Textarea', category: 'FORM', variants: 'default, error, required, disabled', accessibilityNote: 'Linked label & accessible error announcement' },
  { name: 'Select', category: 'FORM', variants: 'default, error, disabled', accessibilityNote: 'Native keyboard navigation & ARIA error association' },
  { name: 'Checkbox / RadioGroup', category: 'FORM', variants: 'checked, unchecked, disabled', accessibilityNote: 'Fieldset/legend grouping for radio sets' },
  { name: 'SearchInput', category: 'FORM', variants: 'empty, populated with clear button', accessibilityNote: 'type="search" & accessible Clear search label' },
  { name: 'Card / StatCard', category: 'DATA', variants: 'default, accent, success, warning, error', accessibilityNote: 'Semantic heading hierarchy & tabular-nums KPIs' },
  { name: 'Badge / StatusDot', category: 'DATA', variants: 'neutral, accent, success, warning, error, info', accessibilityNote: 'Text label always paired with color indicator' },
  { name: 'DataTable', category: 'DATA', variants: 'responsive horizontal scroll wrapper', accessibilityNote: 'sr-only caption, scope="col" headers' },
  { name: 'ModalDialog / ConfirmDialog', category: 'OVERLAY', variants: 'standard, destructive confirm', accessibilityNote: 'role="dialog", aria-modal, Escape key close' },
  { name: 'Drawer', category: 'OVERLAY', variants: 'right slide-over sheet', accessibilityNote: 'role="dialog", aria-modal, Escape key close' },
  { name: 'Tabs / DropdownMenu', category: 'NAV', variants: 'active/inactive, keyboard menu', accessibilityNote: 'role="tablist"/aria-selected, aria-haspopup/menu' },
  { name: 'Breadcrumbs / Pagination', category: 'NAV', variants: 'current page, disabled edges', accessibilityNote: 'nav aria-label, aria-current="page"' },
  { name: 'Tooltip / FilterBar', category: 'NAV', variants: 'hover + focus-within tooltip', accessibilityNote: 'role="tooltip" reveals on keyboard focus too' },
  { name: 'Skeleton / EmptyState / ErrorState', category: 'FEEDBACK', variants: 'pulse skeleton, dashed empty, retry alert', accessibilityNote: 'aria-hidden skeleton, role="alert" error recovery' },
];

export const ACCESSIBILITY_CHECKLIST: AccessibilityCheckItem[] = [
  { id: 'A11Y-01', wcag: '2.4.1', requirement: 'Skip-to-main-content bypass link in portal', status: 'IMPLEMENTED', evidence: 'DashboardPortal.tsx <a href="#portal-main">' },
  { id: 'A11Y-02', wcag: '1.4.3', requirement: 'Text contrast >= 4.5:1 across dark and light tokens', status: 'IMPLEMENTED', evidence: 'Verified mathematically in tests/chapter3.test.ts' },
  { id: 'A11Y-03', wcag: '2.4.7', requirement: 'High-visibility keyboard focus outlines (:focus-visible)', status: 'IMPLEMENTED', evidence: 'src/index.css global 2px var(--aja-accent) outline' },
  { id: 'A11Y-04', wcag: '2.1.1', requirement: 'Escape-to-close on modals, drawers, and dropdown menus', status: 'IMPLEMENTED', evidence: 'src/components/ui/index.tsx' },
  { id: 'A11Y-05', wcag: '3.3.1', requirement: 'Inline form errors with aria-invalid & role="alert"', status: 'IMPLEMENTED', evidence: 'Input, Textarea, Select in ui/index.tsx' },
  { id: 'A11Y-06', wcag: '2.3.3', requirement: 'Reduced-motion preference respected globally', status: 'IMPLEMENTED', evidence: 'src/index.css @media (prefers-reduced-motion: reduce)' },
  { id: 'A11Y-07', wcag: '1.3.1', requirement: 'Semantic table captions, scope="col", breadcrumbs, landmarks', status: 'IMPLEMENTED', evidence: 'DataTable, Breadcrumbs, header/nav/main/footer' },
  { id: 'A11Y-08', wcag: '2.4.3', requirement: 'Focus trap / focus return inside nested dialogs', status: 'PARTIAL_FUTURE', evidence: 'Basic modal Escape close active; full focus trap scheduled with Playwright audit' },
];
