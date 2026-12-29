import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileJson,
  Moon,
  Palette,
  Printer,
  ShieldCheck,
  Smartphone,
  Sun,
} from 'lucide-react';
import {
  ACCESSIBILITY_CHECKLIST,
  CHAPTER_3_META,
  CHAPTER_3_SUBMODULES,
  COMPONENT_CATALOG,
  UX_PRINCIPLES,
} from '../../../data/chapter3UiUx';
import {
  BRAND_IDENTITY,
  COLOR_TOKENS,
  CONTRAST_AUDIT_PAIRS,
  RESPONSIVE_BREAKPOINTS,
  SPACING_AND_RADIUS_TOKENS,
  TYPOGRAPHY_SCALE,
  getContrastRatio,
} from '../../../lib/designTokens';
import { PORTAL_NAV_DEFINITIONS, getNavLabelForRole } from '../../../lib/navigationConfig';
import { useTheme } from '../../../context/ThemeContext';
import { BrandWordmark } from '../../shared/BrandWordmark';
import {
  Badge,
  Breadcrumbs,
  Button,
  Card,
  Checkbox,
  ConfirmDialog,
  DataTable,
  DateField,
  Drawer,
  DropdownMenu,
  EmptyState,
  ErrorState,
  FilterBar,
  IconButton,
  Input,
  ModalDialog,
  Pagination,
  RadioGroup,
  SearchInput,
  Select,
  Skeleton,
  StatCard,
  StatusDot,
  Tabs,
  Textarea,
  Tooltip,
} from '../../ui';
import { exportToCsv, exportToJson } from '../../../lib/exportUtils';

export function DesignSystemTab() {
  const { theme, toggleTheme } = useTheme();
  const [notice, setNotice] = useState<{ title: string; detail?: string; tone: 'success' | 'info' | 'warning' } | null>(null);

  const showNotice = (title: string, detail?: string, tone: 'success' | 'info' | 'warning' = 'info') => {
    setNotice({ title, detail, tone });
  };

  // Interactive Component Showcase state
  const [previewTab, setPreviewTab] = useState<'buttons' | 'forms' | 'overlays' | 'states'>('buttons');
  const [sampleName, setSampleName] = useState('');
  const [sampleDate, setSampleDate] = useState('2026-12-28');
  const [sampleNotes, setSampleNotes] = useState('');
  const [sampleRate, setSampleRate] = useState('2000');
  const [sampleRadio, setSampleRadio] = useState('BUYER');
  const [sampleConsent, setSampleConsent] = useState(true);
  const [sampleSearch, setSampleSearch] = useState('');
  const [samplePage, setSamplePage] = useState(1);
  const [formSubmitted, setFormSubmitted] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const contrastResults = useMemo(
    () =>
      CONTRAST_AUDIT_PAIRS.map((pair) => {
        const ratio = getContrastRatio(pair.foreground, pair.background);
        return { ...pair, ratio, pass: ratio >= pair.minRatio };
      }),
    []
  );

  const sampleError = formSubmitted && sampleName.trim().length < 2 ? 'Enter at least 2 characters.' : undefined;

  const handleExportCsv = () => {
    exportToCsv(
      'aja-chapter3-design-tokens.csv',
      ['Token', 'CSS Var', 'Category', 'Dark', 'Light', 'Usage'],
      COLOR_TOKENS.map((t) => [t.name, t.cssVar, t.category, t.dark, t.light, t.usage])
    );
  };

  const handleExportJson = () => {
    exportToJson('aja-chapter3-design-system.json', {
      meta: CHAPTER_3_META,
      brand: BRAND_IDENTITY,
      colorTokens: COLOR_TOKENS,
      typographyScale: TYPOGRAPHY_SCALE,
      spacingAndRadius: SPACING_AND_RADIUS_TOKENS,
      breakpoints: RESPONSIVE_BREAKPOINTS,
      contrastAudit: contrastResults,
      componentCatalog: COMPONENT_CATALOG,
      accessibilityChecklist: ACCESSIBILITY_CHECKLIST,
      submodules: CHAPTER_3_SUBMODULES,
    });
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs text-[var(--aja-accent)]">
            Chapter 03 · {CHAPTER_3_META.phase}
          </p>
          <h1 className="mt-1 font-display text-3xl font-medium text-[var(--aja-text)]">
            {CHAPTER_3_META.title}
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-[var(--aja-text-muted)]">
            {CHAPTER_3_META.summaryNote}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={toggleTheme}
            leftIcon={theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          >
            {theme === 'dark' ? 'Preview Light' : 'Preview Dark'}
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportCsv} leftIcon={<Download className="h-3.5 w-3.5" />}>
            Tokens CSV
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportJson} leftIcon={<FileJson className="h-3.5 w-3.5" />}>
            System JSON
          </Button>
          <Button variant="primary" size="sm" onClick={() => window.print()} leftIcon={<Printer className="h-3.5 w-3.5" />}>
            Print Guide
          </Button>
        </div>
      </div>

      {/* 3.1 Brand Identity Showcase */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-7 space-y-4">
          <div className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-[var(--aja-accent)]" aria-hidden="true" />
            <h2 className="font-display text-2xl text-[var(--aja-text)]">Brand Identity (3.1)</h2>
          </div>
          <p className="text-xs leading-relaxed text-[var(--aja-text-muted)]">
            {BRAND_IDENTITY.positioning}
          </p>
          <div className="flex flex-wrap items-center gap-6 rounded-lg border border-[var(--aja-border)] bg-[var(--aja-bg)] p-5">
            <BrandWordmark size="lg" subtitle="Regulated Plotted Ventures" />
            <div className="flex items-center gap-3 border-l border-[var(--aja-border)] pl-6">
              <BrandWordmark compact />
              <span className="text-[11px] text-[var(--aja-text-muted)]">Compact Monogram</span>
            </div>
          </div>
          <p className="text-[11px] text-[var(--aja-text-subtle)]">
            {BRAND_IDENTITY.logoAssetNote}
          </p>
        </Card>

        <Card className="lg:col-span-5 space-y-3">
          <h2 className="font-display text-2xl text-[var(--aja-text)]">UX Principles (3.2)</h2>
          {UX_PRINCIPLES.map((p) => (
            <div key={p.title} className="rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] p-3">
              <p className="text-xs font-semibold text-[var(--aja-text)]">{p.title}</p>
              <p className="mt-0.5 text-[11px] text-[var(--aja-text-muted)]">{p.description}</p>
            </div>
          ))}
        </Card>
      </div>

      {/* Submodules 3.1 – 3.9 Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {CHAPTER_3_SUBMODULES.map((sub) => (
          <Card key={sub.code} className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs font-semibold text-[var(--aja-accent)]">
                Submodule {sub.code}
              </span>
              <Badge tone="success">{sub.status}</Badge>
            </div>
            <h2 className="font-display text-xl text-[var(--aja-text)]">{sub.title}</h2>
            <p className="text-xs leading-relaxed text-[var(--aja-text-muted)]">{sub.summary}</p>
            <ul className="space-y-1 border-t border-[var(--aja-border)] pt-2.5 text-[11px] text-[var(--aja-text-muted)]">
              {sub.keyPoints.map((pt) => (
                <li key={pt} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[var(--aja-accent)]" />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>

      {/* 3.4 & 3.9 Interactive Component Library Playground */}
      <Card className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl text-[var(--aja-text)]">
              Interactive Component Library Playground (3.4 &amp; 3.9)
            </h2>
            <p className="mt-0.5 text-xs text-[var(--aja-text-muted)]">
              Live components rendered from <span className="font-mono">src/components/ui/index.tsx</span> — inherits active {theme} theme.
            </p>
          </div>
          <Tabs
            items={[
              { id: 'buttons', label: 'Buttons & Badges' },
              { id: 'forms', label: 'Forms & Validation' },
              { id: 'overlays', label: 'Dialogs & Nav' },
              { id: 'states', label: 'Loading / Empty / Error' },
            ]}
            activeId={previewTab}
            onChange={setPreviewTab}
            label="Component preview sections"
          />
        </div>

        {previewTab === 'buttons' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2.5">
              <Button variant="primary" onClick={() => showNotice('Primary action confirmed', 'Triggered from DesignSystemTab.', 'info')}>
                Primary
              </Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="outline">Outline</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="destructive">Destructive</Button>
              <Button variant="primary" loading>Loading</Button>
              <Button variant="primary" disabled>Disabled</Button>
              <Tooltip text="Keyboard-accessible tooltip">
                <IconButton label="Palette info" variant="outline">
                  <Palette className="h-3.5 w-3.5" />
                </IconButton>
              </Tooltip>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <StatCard label="Sample Pool Rate" value="₹2,000" subtext="Per sq yd column" tone="accent" />
              <StatCard label="Available Plots" value="62" subtext="Verified layout" tone="success" />
              <StatCard label="CC Commission" value="0%" subtext="Policy locked" tone="warning" />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Badge tone="neutral">Neutral</Badge>
              <Badge tone="accent">Gold Accent</Badge>
              <Badge tone="success">Verified</Badge>
              <Badge tone="warning">Pending</Badge>
              <Badge tone="error">Rejected</Badge>
              <Badge tone="info">Advisory</Badge>
              <StatusDot tone="success" label="Available" />
              <StatusDot tone="warning" label="Reserved" />
              <StatusDot tone="error" label="Sold" />
            </div>
          </div>
        )}

        {previewTab === 'forms' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setFormSubmitted(true);
              if (sampleName.trim().length >= 2) {
                showNotice('Sample form validated', 'All accessible form controls passed.', 'success');
              }
            }}
            className="grid grid-cols-1 gap-4 md:grid-cols-2"
          >
            <Input
              label="Full Name"
              required
              value={sampleName}
              onChange={(e) => setSampleName(e.target.value)}
              placeholder="Enter customer or advisor name"
              hint="Validation displays an accessible role='alert' message on error."
              error={sampleError}
            />
            <DateField
              label="Preferred Site Visit Date"
              value={sampleDate}
              onChange={(e) => setSampleDate(e.target.value)}
            />
            <Select
              label="Commission Rate Column"
              value={sampleRate}
              onChange={(e) => setSampleRate(e.target.value)}
              options={[
                { value: '2000', label: '₹2,000 / sq yd' },
                { value: '1800', label: '₹1,800 / sq yd' },
                { value: '1500', label: '₹1,500 / sq yd' },
                { value: '1200', label: '₹1,200 / sq yd' },
                { value: '1000', label: '₹1,000 / sq yd' },
              ]}
            />
            <RadioGroup
              legend="Enquiry Type"
              name="sampleEnquiry"
              value={sampleRadio}
              onChange={setSampleRadio}
              options={[
                { value: 'BUYER', label: 'Plot Buyer' },
                { value: 'AGENT', label: 'Advisor Application' },
              ]}
            />
            <div className="md:col-span-2">
              <Textarea
                label="Notes"
                value={sampleNotes}
                onChange={(e) => setSampleNotes(e.target.value)}
                placeholder="Plot facing preference, corner requirement, or follow-up notes..."
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 md:col-span-2">
              <Checkbox
                label="I confirm contact consent for site-visit scheduling"
                checked={sampleConsent}
                onChange={(e) => setSampleConsent(e.target.checked)}
              />
              <Button type="submit" variant="primary">Validate Form</Button>
            </div>
          </form>
        )}

        {previewTab === 'overlays' && (
          <div className="space-y-4">
            <FilterBar>
              <SearchInput
                value={sampleSearch}
                onChange={(e) => setSampleSearch(e.target.value)}
                onClear={() => setSampleSearch('')}
                placeholder="Search component..."
                className="w-56"
              />
              <DropdownMenu
                label="Quick Actions"
                items={[
                  { label: 'Export Tokens CSV', onSelect: handleExportCsv },
                  { label: 'Toggle Theme', onSelect: toggleTheme },
                  { label: 'Trigger Notice', onSelect: () => showNotice('Dropdown action executed', 'Menu closed cleanly.', 'info') },
                ]}
              />
              <Pagination page={samplePage} totalPages={5} onPageChange={setSamplePage} />
            </FilterBar>
            <Breadcrumbs
              items={[
                { label: 'Member Portal' },
                { label: 'Governance & Specs' },
                { label: 'Ch.3 Design System' },
              ]}
            />
            <div className="flex flex-wrap gap-2.5">
              <Button variant="outline" onClick={() => setModalOpen(true)}>Open Modal Dialog</Button>
              <Button variant="destructive" onClick={() => setConfirmOpen(true)}>Open Confirm Dialog</Button>
              <Button variant="secondary" onClick={() => setDrawerOpen(true)}>Open Side Drawer</Button>
            </div>
          </div>
        )}

        {previewTab === 'states' && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Card className="space-y-3">
              <p className="text-xs font-semibold text-[var(--aja-text)]">Loading Skeleton</p>
              <Skeleton className="h-5 w-1/2" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-5/6" />
              <Skeleton className="h-8 w-28" />
            </Card>
            <EmptyState
              title="No matching plots"
              description="Adjust facing, status, or budget filters to view available inventory."
              action={<Button variant="outline" size="sm">Reset Filters</Button>}
            />
            <ErrorState
              title="Sync Temporarily Unavailable"
              message="Network interruption prevented loading remote audit logs. Local state remains safe."
              onRetry={() => showNotice('Retry triggered', 'Workspace remains synced locally.', 'info')}
            />
          </div>
        )}
      </Card>

      {/* 3.3 Color Tokens & Live WCAG 2.2 AA Contrast Audit */}
      <DataTable
        caption="AJA Real Estate color tokens and WCAG 2.2 contrast ratios"
        headers={[
          { label: 'Token' },
          { label: 'CSS Variable' },
          { label: 'Dark Hex' },
          { label: 'Light Hex' },
          { label: 'Usage' },
        ]}
      >
        {COLOR_TOKENS.map((t) => (
          <tr key={t.cssVar}>
            <td className="px-4 py-2.5 font-medium text-[var(--aja-text)]">{t.name}</td>
            <td className="px-4 py-2.5 font-mono text-[11px] text-[var(--aja-accent)]">{t.cssVar}</td>
            <td className="px-4 py-2.5 font-mono text-[11px]">
              <span className="inline-flex items-center gap-2">
                <span className="h-3.5 w-3.5 rounded border border-white/20" style={{ backgroundColor: t.dark }} />
                {t.dark}
              </span>
            </td>
            <td className="px-4 py-2.5 font-mono text-[11px]">
              <span className="inline-flex items-center gap-2">
                <span className="h-3.5 w-3.5 rounded border border-black/20" style={{ backgroundColor: t.light }} />
                {t.light}
              </span>
            </td>
            <td className="px-4 py-2.5 text-[var(--aja-text-muted)]">{t.usage}</td>
          </tr>
        ))}
      </DataTable>

      <DataTable
        caption="WCAG 2.2 AA contrast audit pairs"
        headers={[
          { label: 'Theme' },
          { label: 'Pair' },
          { label: 'Colors' },
          { label: 'Ratio', align: 'right' },
          { label: 'Result', align: 'right' },
        ]}
      >
        {contrastResults.map((r) => (
          <tr key={r.id}>
            <td className="px-4 py-2.5 font-mono text-[10px] text-[var(--aja-accent)]">{r.theme}</td>
            <td className="px-4 py-2.5 text-[var(--aja-text)]">{r.label}</td>
            <td className="px-4 py-2.5 font-mono text-[11px] text-[var(--aja-text-muted)]">
              {r.foreground} on {r.background}
            </td>
            <td className="px-4 py-2.5 text-right font-mono font-semibold text-[var(--aja-text)]">
              {r.ratio}:1
            </td>
            <td className="px-4 py-2.5 text-right">
              <Badge tone={r.pass ? 'success' : 'error'}>{r.pass ? 'AA PASS' : 'FAIL'}</Badge>
            </td>
          </tr>
        ))}
      </DataTable>

      {/* Typography & Responsive Breakpoints */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <DataTable
            caption="Typography scale"
            minWidthClass="min-w-[540px]"
            headers={[{ label: 'Role' }, { label: 'Font' }, { label: 'Desktop / Mobile' }, { label: 'Weight' }]}
          >
            {TYPOGRAPHY_SCALE.map((ty) => (
              <tr key={ty.role}>
                <td className="px-4 py-2.5 font-medium text-[var(--aja-text)]">{ty.role}</td>
                <td className="px-4 py-2.5 text-[var(--aja-text-muted)]">{ty.family}</td>
                <td className="px-4 py-2.5 font-mono text-[11px] text-[var(--aja-accent)]">
                  {ty.sizeDesktop} / {ty.sizeMobile}
                </td>
                <td className="px-4 py-2.5 font-mono text-[11px] text-[var(--aja-text-muted)]">{ty.weight}</td>
              </tr>
            ))}
          </DataTable>
        </div>

        <Card className="lg:col-span-5 space-y-3">
          <div className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-[var(--aja-accent)]" aria-hidden="true" />
            <h2 className="font-display text-2xl text-[var(--aja-text)]">Responsive Breakpoints (3.6)</h2>
          </div>
          {RESPONSIVE_BREAKPOINTS.map((bp) => (
            <div key={bp.name} className="rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] p-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[var(--aja-text)]">{bp.name}</span>
                <span className="font-mono text-[10px] text-[var(--aja-accent)]">{bp.testViewport}</span>
              </div>
              <p className="mt-1 text-[11px] text-[var(--aja-text-muted)]">{bp.layoutRule}</p>
            </div>
          ))}
        </Card>
      </div>

      {/* 3.5 Permission-Aware Nav Matrix & 3.8 Accessibility Checklist */}
      <DataTable
        caption="Permission-aware navigation matrix by role"
        headers={[
          { label: 'Module' },
          { label: 'Group' },
          { label: 'Chairman' },
          { label: 'Sr Mgmt' },
          { label: 'Manager' },
          { label: 'Agent' },
          { label: 'Customer' },
        ]}
      >
        {PORTAL_NAV_DEFINITIONS.map((nav) => (
          <tr key={nav.id}>
            <td className="px-4 py-2 font-medium text-[var(--aja-text)]">{getNavLabelForRole(nav, 'CHAIRMAN')}</td>
            <td className="px-4 py-2 text-[var(--aja-text-muted)]">{nav.group}</td>
            {(['CHAIRMAN', 'SENIOR_MANAGEMENT', 'MANAGER', 'AGENT', 'CUSTOMER'] as const).map((r) => (
              <td key={r} className="px-4 py-2 font-mono text-[10px]">
                {nav.allowedRoles.includes(r) ? (
                  <span className="text-[var(--aja-success)]">YES</span>
                ) : (
                  <span className="text-[var(--aja-text-subtle)]">—</span>
                )}
              </td>
            ))}
          </tr>
        ))}
      </DataTable>

      <Card className="space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[var(--aja-accent)]" aria-hidden="true" />
          <h2 className="font-display text-2xl text-[var(--aja-text)]">
            Accessibility Standards — WCAG 2.2 AA (3.8)
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {ACCESSIBILITY_CHECKLIST.map((item) => (
            <div key={item.id} className="flex items-start gap-2.5 rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] p-3">
              <CheckCircle2
                className={`mt-0.5 h-4 w-4 shrink-0 ${
                  item.status === 'IMPLEMENTED' ? 'text-[var(--aja-success)]' : 'text-[var(--aja-warning)]'
                }`}
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="text-xs font-medium text-[var(--aja-text)]">
                  <span className="mr-1.5 font-mono text-[var(--aja-accent)]">{item.wcag}</span>
                  {item.requirement}
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--aja-text-muted)]">
                  {item.status === 'IMPLEMENTED' ? 'Implemented' : 'Partial / Future'} · {item.evidence}
                </p>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Live Overlay Previews */}
      <ModalDialog
        open={modalOpen}
        title="Accessible Modal Preview"
        description="Press Escape or click outside to close."
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Close</Button>
            <Button variant="primary" onClick={() => { setModalOpen(false); showNotice('Modal confirmed', undefined, 'success'); }}>
              Save Changes
            </Button>
          </>
        }
      >
        <p className="text-xs leading-relaxed text-[var(--aja-text-muted)]">
          Dialogs expose semantic <span className="font-mono">role="dialog"</span>, <span className="font-mono">aria-modal</span>, and linked title attributes.
        </p>
      </ModalDialog>

      <ConfirmDialog
        open={confirmOpen}
        title="Confirm Reversible Action"
        message="Example confirmation dialog used before sensitive operational updates. No production data is altered here."
        confirmLabel="Yes, Confirm"
        destructive
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => { setConfirmOpen(false); showNotice('Action confirmed', 'No production data modified.', 'warning'); }}
      />

      <Drawer open={drawerOpen} title="Plot Inspector Drawer" onClose={() => setDrawerOpen(false)}>
        <div className="space-y-4">
          <p className="text-xs text-[var(--aja-text-muted)]">
            Slide-over drawers keep context visible during plot reservations, lead follow-ups, and KYC reviews.
          </p>
          <StatCard label="Sample Agreement" value="₹36,60,000" subtext="183 sq yd · ₹2,000 pool" tone="accent" />
          <Button variant="outline" className="w-full" onClick={() => setDrawerOpen(false)}>
            Close Drawer
          </Button>
        </div>
      </Drawer>

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-5 z-50 flex max-w-sm items-start gap-3 rounded-lg border border-[var(--aja-accent)]/50 bg-[var(--aja-surface-elevated)] px-4 py-3 shadow-xl"
        >
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[var(--aja-text)]">{notice.title}</p>
            {notice.detail && (
              <p className="mt-0.5 text-[11px] text-[var(--aja-text-muted)]">{notice.detail}</p>
            )}
          </div>
          <Button variant="ghost" size="sm" onClick={() => setNotice(null)}>
            Dismiss
          </Button>
        </div>
      )}
    </div>
  );
}
