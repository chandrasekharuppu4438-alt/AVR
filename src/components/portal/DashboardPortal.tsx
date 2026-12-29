import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  Calculator,
  ClipboardList,
  Cloud,
  Compass,
  Eye,
  FileCheck2,
  GitBranch,
  HardHat,
  LayoutDashboard,
  Layers,
  Lock,
  LogIn,
  Menu,
  Moon,
  Network,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Percent,
  Plus,
  Receipt,
  Rocket,
  Scale,
  Settings,
  ShieldCheck,
  Sun,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useAjaStore } from '../../context/AjaStoreContext';
import { useFirebaseAuth } from '../../context/FirebaseAuthContext';
import { useTheme } from '../../context/ThemeContext';
import { CommissionRateColumn, Plot, PortalTab, UserRole } from '../../types/aja';
import { OverviewTab } from './tabs/OverviewTab';
import { InventoryTab } from './tabs/OperationsTabs';
import { BookingSalesHubTab } from './booking/BookingSalesHubTab';
import { CrmHubTab } from './crm/CrmHubTab';
import { FinancialHubTab } from './finance/FinancialHubTab';
import { AgentNetworkHubTab } from './hierarchy/AgentNetworkHubTab';
import { PropertyOperationsHubTab } from './operations/PropertyOperationsHubTab';
import { ComplianceBiHubTab } from './governance/ComplianceBiHubTab';
import { SecurityLaunchHubTab } from './readiness/SecurityLaunchHubTab';
import { SettingsAuditTab } from './tabs/FinanceHierarchyTabs';
import { NotificationsTab } from './tabs/NotificationsTab';
import { ReportsTab } from './tabs/ReportsTab';
import { DiscoveryAnalyticsTab } from './tabs/DiscoveryAnalyticsTab';
import { RequirementsTab } from './tabs/RequirementsTab';
import { ArchitectureTab } from './tabs/ArchitectureTab';
import { DesignSystemTab } from './tabs/DesignSystemTab';
import { EmiCalculator } from '../shared/EmiCalculator';
import { Masterplan3D } from '../three/Masterplan3D';
import { PlotBookingModal } from '../shared/PlotBookingModal';
import { BrandWordmark } from '../shared/BrandWordmark';
import { AuthModal } from './AuthModal';
import { Breadcrumbs, IconButton } from '../ui';
import {
  getAuthorizedNavForRole,
  getNavLabelForRole,
  isTabAllowedForRole,
} from '../../lib/navigationConfig';
import { BRAND_IDENTITY } from '../../lib/designTokens';
import { COMMISSION_RATE_COLUMNS, formatINR } from '../../lib/commissionEngine';

interface DashboardPortalProps {
  initialTab?: PortalTab;
  onExitToPublic: () => void;
}

const TAB_ICONS: Record<PortalTab, React.ComponentType<{ className?: string }>> = {
  overview: LayoutDashboard,
  masterplan: Compass,
  ventures: Building2,
  inventory: Layers,
  'project-operations': HardHat,
  members: UserCheck,
  crm: Users,
  bookings: ClipboardList,
  payments: Receipt,
  commissions: Percent,
  wallets: Wallet,
  hierarchy: GitBranch,
  promotions: TrendingUp,
  targets: Award,
  reports: BarChart3,
  'discovery-analytics': TrendingUp,
  emi: Calculator,
  notifications: Bell,
  'compliance-bi': Scale,
  'security-launch': Rocket,
  settings: Settings,
  audit: ShieldCheck,
  requirements: FileCheck2,
  architecture: Network,
  'design-system': Palette,
  blueprint: BookOpen,
};

const ROLE_OPTIONS: { value: UserRole; label: string }[] = [
  { value: 'CHAIRMAN', label: 'Chairman (CC)' },
  { value: 'SENIOR_MANAGEMENT', label: 'Senior Mgmt (Sr ED)' },
  { value: 'MANAGER', label: 'Manager (GM)' },
  { value: 'AGENT', label: 'Agent (MM)' },
  { value: 'CUSTOMER', label: 'Customer' },
];

export function DashboardPortal({ initialTab = 'overview', onExitToPublic }: DashboardPortalProps) {
  const { activeRole, setActiveRole, ventures, plots, notifications, createVenture } = useAjaStore();
  const {
    user,
    trustedRole,
    effectiveRole,
    canPreviewSubordinateRoles,
    isReadOnlyPreview,
    previewRole,
    setChairmanPreviewRole,
  } = useFirebaseAuth();
  const { theme, toggleTheme } = useTheme();
  const [tab, setTab] = useState<PortalTab>(initialTab);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const displayedRole: UserRole = user ? effectiveRole : activeRole;

  useEffect(() => {
    if (!isTabAllowedForRole(tab, displayedRole)) {
      setTab('overview');
    }
  }, [tab, displayedRole]);

  const authorizedNav = useMemo(() => getAuthorizedNavForRole(displayedRole), [displayedRole]);
  const groupedNav = useMemo(() => {
    const groups: ('Core' | 'Operations' | 'Finance & Network' | 'Governance & Specs')[] = [
      'Core',
      'Operations',
      'Finance & Network',
      'Governance & Specs',
    ];
    return groups
      .map((g) => ({ group: g, items: authorizedNav.filter((item) => item.group === g) }))
      .filter((entry) => entry.items.length > 0);
  }, [authorizedNav]);

  const activeNavItem = useMemo(
    () => authorizedNav.find((n) => n.id === tab) ?? authorizedNav[0],
    [authorizedNav, tab]
  );

  // For in-portal 3D Masterplan tab
  const [ventureId, setVentureId] = useState(ventures[0].id);
  const [selectedPlotId, setSelectedPlotId] = useState<string | null>(null);
  const [bookingModal, setBookingModal] = useState<Plot | null>(null);

  // New Venture Form
  const [showNewVenture, setShowNewVenture] = useState(false);
  const [nvName, setNvName] = useState('');
  const [nvLocation, setNvLocation] = useState('');
  const [nvDistrict, setNvDistrict] = useState('Krishna');
  const [nvRera, setNvRera] = useState('');
  const [nvAcres, setNvAcres] = useState(18);
  const [nvPrice, setNvPrice] = useState(18500);
  const [nvRateCol, setNvRateCol] = useState<CommissionRateColumn>(1800);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const handleCreateVenture = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nvName.trim() || !nvLocation.trim()) return;
    const created = createVenture({
      name: nvName,
      location: nvLocation,
      district: nvDistrict,
      reraNumber: nvRera,
      totalAcres: nvAcres,
      pricePerSqYd: nvPrice,
      defaultRateColumn: nvRateCol,
    });
    setVentureId(created.id);
    setNvName('');
    setNvLocation('');
    setNvRera('');
    setShowNewVenture(false);
  };

  const activeVenture = useMemo(
    () => ventures.find((v) => v.id === ventureId) ?? ventures[0],
    [ventures, ventureId]
  );
  const venturePlots = useMemo(
    () => plots.filter((p) => p.ventureId === activeVenture.id),
    [plots, activeVenture.id]
  );
  const selectedPlot = useMemo(
    () => venturePlots.find((p) => p.id === selectedPlotId) ?? venturePlots.find((p) => p.status === 'AVAILABLE') ?? venturePlots[0],
    [venturePlots, selectedPlotId]
  );

  const handleNav = (id: PortalTab) => {
    setTab(id);
    setMobileNavOpen(false);
  };

  return (
    <div className="flex min-h-screen bg-[var(--aja-bg)] text-[var(--aja-text)] transition-colors">
      <a
        href="#portal-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:rounded-md focus:bg-[var(--aja-accent)] focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-[var(--aja-accent-fg)]"
      >
        Skip to main content
      </a>

      {/* Desktop Sidebar (Collapsible & Permission-Aware) */}
      <aside
        aria-label="Portal sidebar navigation"
        className={`hidden shrink-0 flex-col border-r border-[var(--aja-border)] bg-[var(--aja-surface)] transition-all lg:flex ${
          sidebarCollapsed ? 'w-[72px]' : 'w-[252px]'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-[var(--aja-border)] px-4">
          <button
            type="button"
            onClick={onExitToPublic}
            className="min-w-0 truncate text-left"
            title="Return to public website"
          >
            <BrandWordmark compact={sidebarCollapsed} size="sm" />
          </button>
          {!sidebarCollapsed && (
            <IconButton
              label="Collapse sidebar"
              variant="ghost"
              size="sm"
              onClick={() => setSidebarCollapsed(true)}
            >
              <PanelLeftClose className="h-4 w-4" />
            </IconButton>
          )}
        </div>

        <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-4">
          {sidebarCollapsed && (
            <div className="flex justify-center pb-1">
              <IconButton
                label="Expand sidebar"
                variant="ghost"
                size="sm"
                onClick={() => setSidebarCollapsed(false)}
              >
                <PanelLeftOpen className="h-4 w-4" />
              </IconButton>
            </div>
          )}
          {groupedNav.map(({ group, items }) => (
            <div key={group} className="space-y-0.5">
              {!sidebarCollapsed && (
                <p className="px-3 pb-1 font-mono text-[10px] font-medium tracking-wider text-[var(--aja-text-subtle)] uppercase">
                  {group}
                </p>
              )}
              {items.map((item) => {
                const Icon = TAB_ICONS[item.id];
                const label = getNavLabelForRole(item, activeRole);
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNav(item.id)}
                    title={sidebarCollapsed ? label : undefined}
                    aria-current={active ? 'page' : undefined}
                    className={`flex w-full items-center rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                      sidebarCollapsed ? 'justify-center' : 'gap-3'
                    } ${
                      active
                        ? 'bg-[var(--aja-accent)]/15 text-[var(--aja-accent)]'
                        : 'text-[var(--aja-text-muted)] hover:bg-[var(--aja-surface-elevated)] hover:text-[var(--aja-text)]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {!sidebarCollapsed && <span className="truncate">{label}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="border-t border-[var(--aja-border)] p-3">
          <button
            type="button"
            onClick={onExitToPublic}
            className="flex w-full items-center justify-center gap-2 rounded-md border border-[var(--aja-border-strong)] py-2 text-xs font-medium text-[var(--aja-text-muted)] transition-colors hover:border-[var(--aja-accent)] hover:text-[var(--aja-text)]"
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
            {!sidebarCollapsed && <span>Public Website</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/70" onClick={() => setMobileNavOpen(false)} aria-hidden="true" />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation drawer"
            className="relative flex w-68 max-w-[82vw] flex-col border-r border-[var(--aja-border)] bg-[var(--aja-surface)]"
          >
            <div className="flex h-16 items-center justify-between border-b border-[var(--aja-border)] px-5">
              <BrandWordmark size="sm" />
              <IconButton label="Close menu" variant="ghost" onClick={() => setMobileNavOpen(false)}>
                <X className="h-5 w-5" />
              </IconButton>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-4">
              {groupedNav.map(({ group, items }) => (
                <div key={group} className="space-y-0.5">
                  <p className="px-3 pb-1 font-mono text-[10px] tracking-wider text-[var(--aja-text-subtle)] uppercase">
                    {group}
                  </p>
                  {items.map((item) => {
                    const Icon = TAB_ICONS[item.id];
                    const label = getNavLabelForRole(item, activeRole);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNav(item.id)}
                        className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-xs font-medium whitespace-nowrap ${
                          tab === item.id
                            ? 'bg-[var(--aja-accent)]/15 text-[var(--aja-accent)]'
                            : 'text-[var(--aja-text-muted)] hover:bg-[var(--aja-surface-elevated)]'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[var(--aja-border)] bg-[var(--aja-bg)]/95 px-4 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="rounded border border-[var(--aja-border-strong)] p-1.5 text-[var(--aja-text)] lg:hidden"
              aria-label="Open navigation menu"
              aria-expanded={mobileNavOpen}
            >
              <Menu className="h-4 w-4" />
            </button>
            <Breadcrumbs
              items={[
                { label: 'Portal', onClick: () => setTab('overview') },
                { label: activeNavItem?.group ?? 'Core' },
                { label: activeNavItem ? getNavLabelForRole(activeNavItem, activeRole) : 'Overview' },
              ]}
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <IconButton
              label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              variant="outline"
              size="sm"
              onClick={toggleTheme}
            >
              {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </IconButton>

            {user ? (
              <button
                type="button"
                onClick={() => setTab(isTabAllowedForRole('settings', displayedRole) ? 'settings' : 'overview')}
                className="hidden items-center gap-1.5 rounded-md border border-[#1E7E5A]/50 bg-[var(--aja-surface)] px-3 py-1.5 text-xs font-medium text-[var(--aja-success)] hover:border-[var(--aja-accent)] sm:inline-flex whitespace-nowrap"
                title="Open Cloud Sync & Authentication Settings"
              >
                <Cloud className="h-3.5 w-3.5" />
                Cloud Connected
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="hidden items-center gap-1.5 rounded-md border border-[var(--aja-accent)]/50 bg-[var(--aja-surface)] px-3 py-1.5 text-xs font-medium text-[var(--aja-accent)] hover:bg-[var(--aja-accent)] hover:text-[var(--aja-accent-fg)] sm:inline-flex whitespace-nowrap"
              >
                <LogIn className="h-3.5 w-3.5" />
                Sign In
              </button>
            )}
            <button
              type="button"
              onClick={() => setTab('notifications')}
              className="relative rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-surface)] p-2 text-[var(--aja-text-muted)] transition-colors hover:border-[var(--aja-accent)] hover:text-[var(--aja-text)]"
              aria-label={`Open notifications (${unreadCount} unread)`}
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--aja-accent)] px-1 font-mono text-[10px] font-bold text-[var(--aja-accent-fg)] tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>
            {user ? (
              canPreviewSubordinateRoles ? (
                <div className="flex items-center gap-1.5">
                  <label htmlFor="chairman-preview-switcher" className="hidden text-xs text-[#C9A45C] md:inline">
                    Preview:
                  </label>
                  <select
                    id="chairman-preview-switcher"
                    value={previewRole ?? 'CHAIRMAN'}
                    onChange={(e) => {
                      const next = e.target.value as UserRole;
                      setChairmanPreviewRole(next === 'CHAIRMAN' ? null : next);
                      if (!isTabAllowedForRole(tab, next)) {
                        setTab('overview');
                      }
                    }}
                    className="rounded-md border border-[#C9A45C]/50 bg-[var(--aja-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--aja-text)] focus:border-[var(--aja-accent)] focus:outline-none"
                  >
                    <option value="CHAIRMAN">Chairman (Verified)</option>
                    <option value="SENIOR_MANAGEMENT">Read-Only: Senior Mgmt</option>
                    <option value="MANAGER">Read-Only: Manager</option>
                    <option value="AGENT">Read-Only: Agent</option>
                    <option value="CUSTOMER">Read-Only: Customer</option>
                  </select>
                </div>
              ) : (
                <span
                  title="Role enforced by trusted Firestore authorization; cannot be changed in browser"
                  className="inline-flex items-center gap-1.5 rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-surface)] px-2.5 py-1.5 font-mono text-xs font-medium text-[var(--aja-text)]"
                >
                  <Lock className="h-3 w-3 text-[#C9A45C]" />
                  {trustedRole ?? 'CUSTOMER'}
                </span>
              )
            ) : (
              <>
                <span className="hidden rounded border border-[#C9A45C]/35 bg-[#C9A45C]/10 px-2 py-0.5 font-mono text-[10px] text-[#C9A45C] xl:inline">
                  DEMO
                </span>
                <label htmlFor="role-switcher" className="hidden text-xs text-[var(--aja-text-muted)] md:inline">
                  Role:
                </label>
                <select
                  id="role-switcher"
                  value={activeRole}
                  onChange={(e) => {
                    const nextRole = e.target.value as UserRole;
                    setActiveRole(nextRole);
                    if (!isTabAllowedForRole(tab, nextRole)) {
                      setTab('overview');
                    }
                  }}
                  className="rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--aja-text)] focus:border-[var(--aja-accent)] focus:outline-none"
                >
                  {ROLE_OPTIONS.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>
        </header>

        {isReadOnlyPreview && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 border-b border-[#C9A45C]/40 bg-[#C9A45C]/12 px-4 py-2 text-xs text-[#F4F1EA] lg:px-8"
          >
            <span className="inline-flex items-center gap-2">
              <Eye className="h-3.5 w-3.5 text-[#C9A45C]" />
              <strong>Chairman Read-Only Subordinate Preview:</strong> Viewing dashboard as{' '}
              <span className="font-mono text-[#C9A45C]">{previewRole}</span>. Cloud writes are paused
              and no database privileges are modified.
            </span>
            <button
              type="button"
              onClick={() => setChairmanPreviewRole(null)}
              className="rounded border border-[#C9A45C] px-2.5 py-0.5 text-[11px] font-medium text-[#C9A45C] hover:bg-[#C9A45C] hover:text-[#090B0E]"
            >
              Return to Chairman View
            </button>
          </div>
        )}

        <main id="portal-main" className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-8 sm:px-6 lg:px-8">
          {tab === 'overview' && <OverviewTab onNavigate={setTab} />}

          {tab === 'masterplan' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="font-display text-3xl font-medium text-[#F4F1EA]">
                    Interactive 3D Masterplan
                  </h1>
                  <p className="mt-1 text-sm text-[#A9A69E]">
                    Click any estate plot to inspect live status or create a reservation booking.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1 rounded-md border border-white/10 bg-[#101318] p-1">
                  {ventures.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        setVentureId(v.id);
                        setSelectedPlotId(null);
                      }}
                      className={`rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                        v.id === activeVenture.id
                          ? 'bg-[#C9A45C] text-[#090B0E]'
                          : 'text-[#A9A69E] hover:text-[#F4F1EA]'
                      }`}
                    >
                      {v.name.split(' ')[0]}
                    </button>
                  ))}
                </div>
              </div>

              <Masterplan3D
                plots={venturePlots}
                selectedPlotId={selectedPlot?.id ?? null}
                onSelectPlot={(p) => setSelectedPlotId(p.id)}
                ventureName={activeVenture.name}
                heightClass="h-[520px]"
              />

              {selectedPlot && (
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-white/10 bg-[#101318] p-5">
                  <div className="flex flex-wrap items-center gap-6 text-xs tabular-nums">
                    <div>
                      <span className="text-[#A9A69E]">Plot</span>
                      <p className="font-mono text-sm font-semibold text-[#F4F1EA]">{selectedPlot.plotNumber}</p>
                    </div>
                    <div>
                      <span className="text-[#A9A69E]">Status</span>
                      <p className="font-mono text-sm text-[#C9A45C]">{selectedPlot.status}</p>
                    </div>
                    <div>
                      <span className="text-[#A9A69E]">Area</span>
                      <p className="font-mono text-sm text-[#F4F1EA]">{selectedPlot.areaSqYd} sq yd</p>
                    </div>
                    <div>
                      <span className="text-[#A9A69E]">Agreement Value</span>
                      <p className="font-mono text-sm font-semibold text-[#F4F1EA]">
                        {formatINR(selectedPlot.totalPrice)}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={selectedPlot.status !== 'AVAILABLE'}
                    onClick={() => setBookingModal(selectedPlot)}
                    className="rounded-md bg-[#C9A45C] px-4 py-2 text-xs font-semibold text-[#090B0E] hover:bg-[#D8B772] disabled:opacity-40 whitespace-nowrap"
                  >
                    {selectedPlot.status === 'AVAILABLE' ? 'Reserve & Book Plot' : 'Already Allocated'}
                  </button>
                </div>
              )}
            </div>
          )}

          {tab === 'ventures' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="font-display text-3xl font-medium text-[#F4F1EA]">Registered Ventures</h1>
                  <p className="mt-1 text-sm text-[#A9A69E]">
                    Project compliance metadata, RERA references, and default commission rate columns.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowNewVenture((v) => !v)}
                  className="inline-flex items-center gap-2 rounded-md bg-[#C9A45C] px-4 py-2 text-xs font-semibold text-[#090B0E] hover:bg-[#D8B772]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {showNewVenture ? 'Close Form' : 'Register Venture'}
                </button>
              </div>

              {showNewVenture && (
                <form
                  onSubmit={handleCreateVenture}
                  className="grid grid-cols-1 gap-4 rounded-lg border border-[#C9A45C]/30 bg-[#101318] p-5 sm:grid-cols-2 lg:grid-cols-4"
                >
                  <div>
                    <label className="mb-1 block text-xs text-[#A9A69E]">Venture Name *</label>
                    <input
                      type="text"
                      required
                      value={nvName}
                      onChange={(e) => setNvName(e.target.value)}
                      placeholder="e.g. Rajahmundry Crown Estates"
                      className="w-full rounded-md border border-white/12 bg-[#090B0E] px-3 py-2 text-xs text-[#F4F1EA] focus:border-[#C9A45C] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[#A9A69E]">Location *</label>
                    <input
                      type="text"
                      required
                      value={nvLocation}
                      onChange={(e) => setNvLocation(e.target.value)}
                      placeholder="Diwancheruvu, AP"
                      className="w-full rounded-md border border-white/12 bg-[#090B0E] px-3 py-2 text-xs text-[#F4F1EA] focus:border-[#C9A45C] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[#A9A69E]">District</label>
                    <input
                      type="text"
                      value={nvDistrict}
                      onChange={(e) => setNvDistrict(e.target.value)}
                      className="w-full rounded-md border border-white/12 bg-[#090B0E] px-3 py-2 text-xs text-[#F4F1EA] focus:border-[#C9A45C] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[#A9A69E]">RERA Number</label>
                    <input
                      type="text"
                      value={nvRera}
                      onChange={(e) => setNvRera(e.target.value)}
                      placeholder="P0626009876"
                      className="w-full rounded-md border border-white/12 bg-[#090B0E] px-3 py-2 font-mono text-xs text-[#F4F1EA] focus:border-[#C9A45C] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[#A9A69E]">Acres</label>
                    <input
                      type="number"
                      min={2}
                      value={nvAcres}
                      onChange={(e) => setNvAcres(Number(e.target.value))}
                      className="w-full rounded-md border border-white/12 bg-[#090B0E] px-3 py-2 font-mono text-xs text-[#F4F1EA] tabular-nums focus:border-[#C9A45C] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[#A9A69E]">Base Price / sq yd (₹)</label>
                    <input
                      type="number"
                      min={5000}
                      step={500}
                      value={nvPrice}
                      onChange={(e) => setNvPrice(Number(e.target.value))}
                      className="w-full rounded-md border border-white/12 bg-[#090B0E] px-3 py-2 font-mono text-xs text-[#F4F1EA] tabular-nums focus:border-[#C9A45C] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[#A9A69E]">Rate Column</label>
                    <select
                      value={nvRateCol}
                      onChange={(e) => setNvRateCol(Number(e.target.value) as CommissionRateColumn)}
                      className="w-full rounded-md border border-white/12 bg-[#090B0E] px-3 py-2 font-mono text-xs text-[#F4F1EA] focus:border-[#C9A45C] focus:outline-none"
                    >
                      {COMMISSION_RATE_COLUMNS.map((col) => (
                        <option key={col} value={col}>
                          ₹{col} / sq yd pool
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-end">
                    <button
                      type="submit"
                      className="w-full rounded-md bg-[#C9A45C] py-2 text-xs font-semibold text-[#090B0E] hover:bg-[#D8B772]"
                    >
                      Launch 36-Plot Venture
                    </button>
                  </div>
                </form>
              )}

              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {ventures.map((v) => {
                  const vp = plots.filter((p) => p.ventureId === v.id);
                  const av = vp.filter((p) => p.status === 'AVAILABLE').length;
                  return (
                    <div key={v.id} className="rounded-lg border border-white/10 bg-[#101318] p-6">
                      <p className="font-mono text-xs text-[#C9A45C]">
                        {v.ventureCode} · RERA {v.reraNumber}
                      </p>
                      <h2 className="mt-2 font-display text-2xl text-[#F4F1EA]">{v.name}</h2>
                      <p className="mt-1 text-xs text-[#A9A69E]">{v.location}</p>
                      <div className="mt-4 grid grid-cols-3 gap-3 border-t border-white/8 pt-4 text-xs tabular-nums">
                        <div>
                          <span className="text-[#6D737D]">Acres</span>
                          <p className="font-mono text-[#F4F1EA]">{v.totalAcres}</p>
                        </div>
                        <div>
                          <span className="text-[#6D737D]">Available</span>
                          <p className="font-mono text-[#44B688]">
                            {av} / {vp.length}
                          </p>
                        </div>
                        <div>
                          <span className="text-[#6D737D]">Rate Col.</span>
                          <p className="font-mono text-[#C9A45C]">₹{v.defaultRateColumn}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setVentureId(v.id);
                          setTab('masterplan');
                        }}
                        className="mt-5 w-full rounded-md border border-[#C9A45C]/50 py-2 text-xs font-medium text-[#C9A45C] hover:bg-[#C9A45C] hover:text-[#090B0E]"
                      >
                        Open 3D Layout
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'inventory' && <InventoryTab />}
          {tab === 'project-operations' && <PropertyOperationsHubTab />}
          {tab === 'members' && <AgentNetworkHubTab initialView="members" />}
          {tab === 'crm' && <CrmHubTab />}
          {tab === 'bookings' && <BookingSalesHubTab initialView="overview" />}
          {tab === 'payments' && <BookingSalesHubTab initialView="payments" />}
          {tab === 'commissions' && <FinancialHubTab initialView="commissions" />}
          {tab === 'wallets' && <FinancialHubTab initialView="wallets" />}
          {tab === 'hierarchy' && <AgentNetworkHubTab initialView="hierarchy" />}
          {tab === 'promotions' && <AgentNetworkHubTab initialView="promotions" />}
          {tab === 'targets' && <AgentNetworkHubTab initialView="targets" />}
          {tab === 'reports' && <ReportsTab />}
          {tab === 'discovery-analytics' && <DiscoveryAnalyticsTab />}
          {tab === 'emi' && <EmiCalculator />}
          {tab === 'notifications' && <NotificationsTab />}
          {tab === 'compliance-bi' && <ComplianceBiHubTab />}
          {tab === 'security-launch' && <SecurityLaunchHubTab />}
          {tab === 'settings' && <SettingsAuditTab mode="settings" />}
          {tab === 'audit' && <SettingsAuditTab mode="audit" />}
          {tab === 'requirements' && <RequirementsTab />}
          {tab === 'architecture' && <ArchitectureTab />}
          {tab === 'design-system' && <DesignSystemTab />}
          {tab === 'blueprint' && <SettingsAuditTab mode="blueprint" />}
        </main>

        <footer className="border-t border-[var(--aja-border)] bg-[var(--aja-surface)] px-5 py-4 text-[11px] text-[var(--aja-text-subtle)] lg:px-8">
          <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-2">
            <span>{BRAND_IDENTITY.documentFooter}</span>
            <span className="font-mono">UI System Ch.3 · WCAG 2.2 AA Target</span>
          </div>
        </footer>
      </div>

      {bookingModal && (
        <PlotBookingModal
          plot={bookingModal}
          venture={activeVenture}
          initialMode="BOOKING"
          onClose={() => setBookingModal(null)}
        />
      )}

      <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
    </div>
  );
}
