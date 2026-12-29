import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import { useAjaStore } from '../../context/AjaStoreContext';
import { Masterplan3D } from '../three/Masterplan3D';
import { DifferentialSimulator } from '../commission/DifferentialSimulator';
import { PlotBookingModal } from '../shared/PlotBookingModal';
import { EmiCalculator } from '../shared/EmiCalculator';
import { PublicLayout } from './layout/PublicLayout';
import {
  ContactEnquiryForm,
  EnquiryConfirmationData,
} from './forms/ContactEnquiryForm';
import {
  AboutPage,
  CompanyProfilePage,
  ConfirmationPage,
  ContactPage,
  EmiPlannerPage,
  LeadershipPage,
  LegalPage,
  NotFoundPage,
  ServicesPage,
} from '../../pages/public/PublicSubPages';
import {
  DiscoveryComparePage,
  DiscoveryPropertiesPage,
  DiscoveryPropertyDetailPage,
  DiscoveryVenturesPage,
} from '../../pages/public/DiscoveryPages';
import { ComparisonTray } from './discovery/PropertyComparisonDrawer';
import {
  decodeComparisonIds,
  encodeComparisonIds,
  loadSavedComparisonIds,
  saveComparisonIds,
  toggleComparison,
} from '../../lib/propertyComparison';
import { recordDiscoveryEvent } from '../../lib/discoveryAnalytics';
import {
  BUSINESS_ADVANTAGES,
  COMPANY_PUBLIC_PROFILE,
  PUBLIC_SERVICES,
  PURCHASE_PROCESS_STEPS,
  WHY_CHOOSE_AJA,
} from '../../data/chapter4PublicContent';
import {
  PUBLIC_ROUTE_PATHS,
  PublicPageId,
  PublicRouteMatch,
  parsePublicHash,
} from '../../lib/publicRoutes';
import { applyPublicPageSeo } from '../../lib/publicSeo';
import {
  projectPlotForPublic,
  projectPropertyForPublic,
  projectVentureForPublic,
} from '../../lib/publicProjection';
import { getPublicReleaseCapabilities } from '../../lib/publicReleaseConfig';
import {
  CADRE_ORDER_ASC,
  COMMISSION_RATE_COLUMNS,
  DEFAULT_CADRE_CONFIG,
  formatINR,
  formatINRCompact,
} from '../../lib/commissionEngine';
import { Badge, Button } from '../ui';
import { Plot, PortalTab } from '../../types/aja';
import { Property } from '../../types/discovery';

interface PublicWebsiteProps {
  onOpenPortal: (initialTab?: PortalTab) => void;
}

/**
 * Purely geometric architectural vector concept visual for the Hero section.
 * Explicitly labeled as an illustrative concept — never presented as a real site photo.
 */
function HeroArchitecturalConcept() {
  return (
    <figure className="overflow-hidden rounded-xl border border-white/10 bg-[#0D1015]">
      <svg
        viewBox="0 0 640 380"
        className="h-auto w-full"
        role="img"
        aria-label="Illustrative geometric plotted masterplan concept"
      >
        <defs>
          <linearGradient id="aja-grid-bg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#12161D" />
            <stop offset="100%" stopColor="#090B0E" />
          </linearGradient>
          <linearGradient id="aja-gold-line" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#C9A45C" stopOpacity="0.15" />
            <stop offset="50%" stopColor="#C9A45C" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#C9A45C" stopOpacity="0.15" />
          </linearGradient>
        </defs>
        <rect width="640" height="380" fill="url(#aja-grid-bg)" />

        {/* Subtle perspective grid lines */}
        {[60, 120, 180, 240, 300, 360].map((y) => (
          <line key={y} x1="0" y1={y} x2="640" y2={y} stroke="#ffffff" strokeOpacity="0.04" />
        ))}
        {[80, 160, 240, 320, 400, 480, 560].map((x) => (
          <line key={x} x1={x} y1="0" x2={x} y2="380" stroke="#ffffff" strokeOpacity="0.04" />
        ))}

        {/* Isometric plotted blocks */}
        <g transform="translate(320, 195)">
          {/* Central arterial avenue */}
          <polygon points="-240,20 0,-110 240,20 0,150" fill="#141820" stroke="#C9A45C" strokeOpacity="0.35" strokeWidth="1.2" />
          <polygon points="-200,20 0,-88 200,20 0,128" fill="none" stroke="url(#aja-gold-line)" strokeWidth="1" />

          {/* Corner highlight plot */}
          <polygon points="-140,8 -65,-30 -10,-2 -85,36" fill="#C9A45C" fillOpacity="0.22" stroke="#C9A45C" strokeWidth="1.5" />
          {/* Standard available plot grid */}
          <polygon points="-50,-38 15,-72 70,-44 5,-10" fill="#1E7E5A" fillOpacity="0.2" stroke="#44B688" strokeOpacity="0.7" strokeWidth="1" />
          <polygon points="22,-7 87,-41 142,-13 77,21" fill="#1E7E5A" fillOpacity="0.16" stroke="#44B688" strokeOpacity="0.6" strokeWidth="1" />
          <polygon points="-70,44 -5,10 50,38 -15,72" fill="#1B222D" stroke="#ffffff" strokeOpacity="0.2" strokeWidth="1" />
          <polygon points="8,76 73,42 128,70 63,104" fill="#C9A45C" fillOpacity="0.12" stroke="#C9A45C" strokeOpacity="0.55" strokeWidth="1" />

          {/* Minimal elevation markers */}
          <line x1="-85" y1="36" x2="-85" y2="-10" stroke="#C9A45C" strokeOpacity="0.7" strokeDasharray="3 3" />
          <circle cx="-85" cy="-12" r="3.5" fill="#C9A45C" />
          <line x1="77" y1="21" x2="77" y2="-22" stroke="#44B688" strokeOpacity="0.7" strokeDasharray="3 3" />
          <circle cx="77" cy="-24" r="3.5" fill="#44B688" />
        </g>

        {/* Corner framing marks */}
        <path d="M24 44 V24 H44" fill="none" stroke="#C9A45C" strokeOpacity="0.6" strokeWidth="1.5" />
        <path d="M616 44 V24 H596" fill="none" stroke="#C9A45C" strokeOpacity="0.6" strokeWidth="1.5" />
        <path d="M24 336 V356 H44" fill="none" stroke="#C9A45C" strokeOpacity="0.6" strokeWidth="1.5" />
        <path d="M616 336 V356 H596" fill="none" stroke="#C9A45C" strokeOpacity="0.6" strokeWidth="1.5" />

        <text x="42" y="346" fill="#8C929C" fontFamily="JetBrains Mono, monospace" fontSize="10" letterSpacing="1.2">
          SPATIAL LAYOUT PREVIEW · 100% INTERACTIVE 3D BELOW
        </text>
      </svg>
      <figcaption className="border-t border-white/8 px-4 py-2 text-[11px] text-[#8C929C]">
        Illustrative masterplan concept — not an actual project photograph.
      </figcaption>
    </figure>
  );
}

export function PublicWebsite({ onOpenPortal }: PublicWebsiteProps) {
  const { ventures, plots, cadrePercentages } = useAjaStore();

  const [route, setRoute] = useState<PublicRouteMatch>(() =>
    typeof window !== 'undefined' ? parsePublicHash(window.location.hash) : { page: 'HOME' }
  );
  const [selectedVentureId, setSelectedVentureId] = useState(ventures[0].id);
  const [selectedPlotId, setSelectedPlotId] = useState<string | null>(null);
  const [modalState, setModalState] = useState<{ plot: Plot; mode: 'ENQUIRY' | 'BOOKING' } | null>(null);
  const [pendingScrollTarget, setPendingScrollTarget] = useState<string | null>(null);

  // Chapter 5.7 Comparison State (non-PII plot IDs only)
  const [compareIds, setCompareIds] = useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      const parsed = parsePublicHash(window.location.hash);
      if (parsed.page === 'COMPARE' && parsed.search) {
        const params = new URLSearchParams(parsed.search);
        const fromUrl = decodeComparisonIds(params.get('ids'));
        if (fromUrl.length > 0) return fromUrl;
      }
    }
    return loadSavedComparisonIds();
  });
  const [compareWarning, setCompareWarning] = useState<string | null>(null);

  const [enquiryContext, setEnquiryContext] = useState<{
    category?: string;
    ventureId?: string;
    plotNumber?: string;
  }>({});
  const [lastConfirmation, setLastConfirmation] = useState<EnquiryConfirmationData | null>(null);

  useEffect(() => {
    saveComparisonIds(compareIds);
  }, [compareIds]);

  const handleToggleCompare = useCallback((id: string) => {
    setCompareIds((prev) => {
      const { next, limitReached } = toggleComparison(prev, id);
      if (limitReached) {
        setCompareWarning('Comparison limit reached: you can compare up to 4 plots at a time.');
        window.setTimeout(() => setCompareWarning(null), 3500);
        return prev;
      }
      if (!prev.includes(id) && next.includes(id)) {
        recordDiscoveryEvent('COMPARISON_ADDED', { propertyId: id, sourcePage: 'DISCOVERY' });
      }
      setCompareWarning(null);
      return next;
    });
  }, []);

  const handleRemoveCompare = useCallback((id: string) => {
    setCompareIds((prev) => prev.filter((item) => item !== id));
  }, []);

  const handleClearCompare = useCallback(() => {
    setCompareIds([]);
  }, []);

  // Sync hash changes (browser back/forward or manual hash edits)
  useEffect(() => {
    const onHashChange = () => {
      const next = parsePublicHash(window.location.hash);
      setRoute(next);
      if (next.page === 'COMPARE' && next.search) {
        const fromUrl = decodeComparisonIds(new URLSearchParams(next.search).get('ids'));
        if (fromUrl.length > 0) setCompareIds(fromUrl);
      }
      const raw = window.location.hash;
      if (raw === '#masterplan' || raw === '#commission' || raw === '#hierarchy') {
        setPendingScrollTarget(raw.slice(1));
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Update <head> SEO metadata on route change
  useEffect(() => {
    if (route.page === 'PROPERTY_DETAIL' && route.plotId) {
      const rawPlot = plots.find((p) => p.id === route.plotId);
      const rawVenture = rawPlot ? ventures.find((v) => v.id === rawPlot.ventureId) : undefined;
      if (rawPlot && rawVenture) {
        applyPublicPageSeo('PROPERTY_DETAIL', {
          title: `Plot ${rawPlot.plotNumber} (${rawVenture.name}) — AJA Real Estate`,
          description: `Review ${rawPlot.areaSqYd} sq yd ${rawPlot.facing}-facing plot details in ${rawVenture.name}, ${rawVenture.location}. Public-safe specification preview.`,
          breadcrumbLabel: rawPlot.plotNumber,
        });
        return;
      }
    }
    applyPublicPageSeo(route.page);
  }, [route, plots, ventures]);

  // Smooth scroll to home section anchors when navigating from sub-pages
  useEffect(() => {
    if (route.page !== 'HOME' || !pendingScrollTarget) return;
    const timer = window.setTimeout(() => {
      document.getElementById(pendingScrollTarget)?.scrollIntoView({ behavior: 'smooth' });
      setPendingScrollTarget(null);
    }, 60);
    return () => window.clearTimeout(timer);
  }, [route.page, pendingScrollTarget]);

  const navigate = useCallback(
    (page: PublicPageId, plotId?: string, search?: string) => {
      let targetHash = '#/';
      if (page === 'PROPERTY_DETAIL' && plotId) {
        targetHash = `#/properties/${encodeURIComponent(plotId)}`;
      } else if (page === 'NOT_FOUND') {
        targetHash = '#/404';
      } else if (page === 'COMPARE' && compareIds.length > 0 && !search) {
        targetHash = `#/compare?ids=${encodeComparisonIds(compareIds)}`;
      } else if (page !== 'PROPERTY_DETAIL') {
        targetHash = PUBLIC_ROUTE_PATHS[page];
      }

      if (search) {
        targetHash = `${targetHash}?${search}`;
      }

      if (typeof window !== 'undefined' && window.location.hash !== targetHash) {
        window.location.hash = targetHash;
      }
      setRoute({ page, plotId, search });
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [compareIds]
  );

  const handleInspectVentureIn3D = useCallback((ventureId: string) => {
    setSelectedVentureId(ventureId);
    setSelectedPlotId(null);
    setPendingScrollTarget('masterplan');
    if (typeof window !== 'undefined' && window.location.hash !== '#/') {
      window.location.hash = '#/';
    }
    setRoute({ page: 'HOME' });
  }, []);

  const activeVenture = useMemo(
    () => ventures.find((v) => v.id === selectedVentureId) ?? ventures[0],
    [ventures, selectedVentureId]
  );

  const activeVenturePlots = useMemo(
    () => plots.filter((p) => p.ventureId === activeVenture.id),
    [plots, activeVenture.id]
  );

  const selectedPlot = useMemo(
    () =>
      activeVenturePlots.find((p) => p.id === selectedPlotId) ??
      activeVenturePlots.find((p) => p.status === 'AVAILABLE') ??
      activeVenturePlots[0],
    [activeVenturePlots, selectedPlotId]
  );

  const selectedPlotPublic = useMemo(
    () => (selectedPlot ? projectPlotForPublic(selectedPlot, activeVenture) : null),
    [selectedPlot, activeVenture]
  );

  const publicVentures = useMemo(
    () => ventures.map((v) => projectVentureForPublic(v, plots)),
    [ventures, plots]
  );

  const comparedProperties: Property[] = useMemo(() => {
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

  const stats = useMemo(() => {
    const totalPlots = plots.length;
    const availablePlots = plots.filter((p) => p.status === 'AVAILABLE').length;
    const totalAcres = ventures.reduce((s, v) => s + v.totalAcres, 0);
    const portfolioValue = plots.reduce((s, p) => s + p.totalPrice, 0);
    return { totalPlots, availablePlots, totalAcres, portfolioValue };
  }, [plots, ventures]);

  const handleEnquirySuccess = useCallback(
    (conf: EnquiryConfirmationData) => {
      setLastConfirmation(conf);
      navigate('CONFIRMATION');
    },
    [navigate]
  );

  const renderPage = () => {
    switch (route.page) {
      case 'ABOUT':
        return <AboutPage onNavigate={navigate} />;
      case 'COMPANY_PROFILE':
        return <CompanyProfilePage onNavigate={navigate} />;
      case 'LEADERSHIP':
        return <LeadershipPage onNavigate={navigate} />;
      case 'SERVICES':
        return (
          <ServicesPage
            onNavigate={navigate}
            onEnquireWithContext={(ctx) => setEnquiryContext(ctx)}
          />
        );
      case 'VENTURES':
        return (
          <DiscoveryVenturesPage
            onNavigate={navigate}
            onInspectVentureIn3D={handleInspectVentureIn3D}
            onEnquireWithContext={(ctx) => setEnquiryContext(ctx)}
          />
        );
      case 'PROPERTIES':
        return (
          <DiscoveryPropertiesPage
            searchParamsRaw={route.search}
            compareIds={compareIds}
            compareWarning={compareWarning}
            onToggleCompare={handleToggleCompare}
            onNavigate={navigate}
          />
        );
      case 'PROPERTY_DETAIL':
        return (
          <DiscoveryPropertyDetailPage
            plotId={route.plotId}
            compareIds={compareIds}
            onToggleCompare={handleToggleCompare}
            onNavigate={navigate}
            onInspectVentureIn3D={handleInspectVentureIn3D}
            onEnquirySubmitted={handleEnquirySuccess}
          />
        );
      case 'COMPARE':
        return (
          <DiscoveryComparePage
            compareIds={compareIds}
            onRemove={handleRemoveCompare}
            onClear={handleClearCompare}
            onNavigate={navigate}
          />
        );
      case 'EMI':
        return <EmiPlannerPage onNavigate={navigate} />;
      case 'CONTACT':
        return (
          <ContactPage
            onNavigate={navigate}
            defaultCategory={enquiryContext.category}
            defaultVentureId={enquiryContext.ventureId}
            defaultPlotNumber={enquiryContext.plotNumber}
            onEnquirySubmitted={handleEnquirySuccess}
          />
        );
      case 'CONFIRMATION':
        return (
          <ConfirmationPage
            confirmation={lastConfirmation}
            onNavigate={navigate}
          />
        );
      case 'PRIVACY':
        return <LegalPage type="PRIVACY" onNavigate={navigate} />;
      case 'TERMS':
        return <LegalPage type="TERMS" onNavigate={navigate} />;
      case 'NOT_FOUND':
        return <NotFoundPage onNavigate={navigate} />;
      case 'HOME':
      default:
        return (
          <>
            {/* 01. Hero Section */}
            <section className="mx-auto max-w-[1280px] px-5 pt-12 pb-12 lg:px-8 lg:pt-16">
              <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
                <div className="lg:col-span-7">
                  <p className="font-mono text-[11px] font-semibold tracking-wider text-[#C9A45C] uppercase">
                    {COMPANY_PUBLIC_PROFILE.regionLabel} · Interactive 3D Masterplan Platform
                  </p>
                  <h1
                    className="mt-4 font-display font-medium leading-[1.06] tracking-tight text-[#F4F1EA] [text-wrap:balance]"
                    style={{ fontSize: 'clamp(2.4rem, 4.5vw, 4.1rem)' }}
                  >
                    Architectural plotted estates built for transparent ownership and planning.
                  </h1>
                  <p className="mt-5 max-w-xl text-sm leading-relaxed text-[#A9A69E]">
                    Inspect corner plots in interactive 3D, estimate monthly installments upfront, and submit structured enquiries backed by disciplined inventory governance.
                  </p>
                  <div className="mt-7 flex flex-wrap items-center gap-4">
                    <Button
                      variant="primary"
                      size="lg"
                      onClick={() =>
                        document.getElementById('masterplan')?.scrollIntoView({ behavior: 'smooth' })
                      }
                      rightIcon={<ArrowRight className="h-4 w-4" />}
                    >
                      Explore 3D Masterplan
                    </Button>
                    <Button
                      variant="outline"
                      size="lg"
                      onClick={() => navigate('VENTURES')}
                    >
                      Browse Ventures
                    </Button>
                    <button
                      type="button"
                      onClick={() => onOpenPortal('overview')}
                      className="inline-flex items-center gap-1.5 border-b border-white/25 pb-0.5 text-xs font-medium text-[#F4F1EA] transition-colors hover:border-[#C9A45C] hover:text-[#C9A45C] whitespace-nowrap"
                    >
                      Member Portal
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-5">
                  <HeroArchitecturalConcept />
                </div>
              </div>

              {/* 4-Column Metric Strip */}
              <div className="mt-12 grid grid-cols-2 gap-6 border-t border-b border-white/10 py-6 lg:grid-cols-4">
                <div>
                  <p className="text-xs text-[#A9A69E]">Demo Land Area</p>
                  <p className="mt-1.5 font-display text-3xl text-[#F4F1EA] tabular-nums">
                    {stats.totalAcres} Acres
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#A9A69E]">Available Plots</p>
                  <p className="mt-1.5 font-display text-3xl text-[#F4F1EA] tabular-nums">
                    {stats.availablePlots} / {stats.totalPlots}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#A9A69E]">Illustrative Inventory Value</p>
                  <p className="mt-1.5 font-display text-3xl text-[#F4F1EA] tabular-nums">
                    {formatINRCompact(stats.portfolioValue)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#A9A69E]">Commission Cap</p>
                  <p className="mt-1.5 font-display text-3xl text-[#C9A45C] tabular-nums">
                    100% · CC ₹0
                  </p>
                </div>
              </div>
            </section>

            {/* 02. Company Introduction */}
            <section className="border-t border-white/8 bg-[#0D1015] py-16">
              <div className="mx-auto grid max-w-[1280px] grid-cols-1 gap-8 px-5 lg:grid-cols-12 lg:px-8">
                <div className="lg:col-span-5">
                  <p className="text-xs font-medium text-[#C9A45C]">Company Introduction</p>
                  <h2 className="mt-1.5 font-display text-3xl font-medium text-[#F4F1EA] sm:text-4xl">
                    Real estate clarity before reservation
                  </h2>
                </div>
                <div className="space-y-4 text-sm leading-relaxed text-[#A9A69E] lg:col-span-7">
                  <p>{COMPANY_PUBLIC_PROFILE.vision}</p>
                  <p>{COMPANY_PUBLIC_PROFILE.businessPhilosophy}</p>
                  <div className="flex flex-wrap gap-3 pt-1">
                    <Button variant="outline" size="sm" onClick={() => navigate('ABOUT')}>
                      About AJA Real Estate
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => navigate('COMPANY_PROFILE')}>
                      Company Profile &amp; Governance
                    </Button>
                  </div>
                </div>
              </div>
            </section>

            {/* 03. Why Choose AJA */}
            <section className="mx-auto max-w-[1280px] px-5 py-16 lg:px-8">
              <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-[#C9A45C]">Why Choose AJA</p>
                  <h2 className="mt-1.5 font-display text-3xl font-medium text-[#F4F1EA] sm:text-4xl">
                    Built around transparency and verification
                  </h2>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {WHY_CHOOSE_AJA.map((item) => (
                  <div key={item.title} className="rounded-lg border border-white/10 bg-[#101318] p-5">
                    <ShieldCheck className="h-5 w-5 text-[#C9A45C]" aria-hidden="true" />
                    <h3 className="mt-3 font-display text-xl text-[#F4F1EA]">{item.title}</h3>
                    <p className="mt-2 text-xs leading-relaxed text-[#A9A69E]">{item.detail}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* 04. Property Highlights + Live Interactive 3D Masterplan */}
            <section id="masterplan" className="mx-auto max-w-[1280px] px-5 py-12 lg:px-8">
              <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-[#C9A45C]">01. Interactive 3D Masterplan</p>
                  <h2 className="mt-1.5 font-display text-3xl font-medium text-[#F4F1EA] sm:text-4xl">
                    Walk the layout before you reserve
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-1 rounded-lg border border-white/10 bg-[#101318] p-1">
                  {ventures.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        setSelectedVentureId(v.id);
                        setSelectedPlotId(null);
                      }}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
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
                plots={activeVenturePlots}
                selectedPlotId={selectedPlot?.id ?? null}
                onSelectPlot={(plot) => setSelectedPlotId(plot.id)}
                ventureName={activeVenture.name}
              />

              {/* Public-safe Plot Inspector Strip (no internal commissionRateColumn) */}
              {selectedPlot && selectedPlotPublic && (
                <div className="mt-4 flex flex-col justify-between gap-5 rounded-lg border border-white/10 bg-[#101318] p-5 lg:flex-row lg:items-center">
                  <div className="grid flex-1 grid-cols-2 gap-4 sm:grid-cols-5">
                    <div>
                      <p className="text-xs text-[#A9A69E]">Selected Plot</p>
                      <p className="mt-1 font-mono text-base font-semibold text-[#F4F1EA]">
                        {selectedPlotPublic.plotNumber}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#A9A69E]">Status</p>
                      <p
                        className={`mt-1 font-mono text-xs font-semibold ${
                          selectedPlotPublic.status === 'AVAILABLE'
                            ? 'text-[#44B688]'
                            : selectedPlotPublic.status === 'RESERVED'
                            ? 'text-[#E5B354]'
                            : selectedPlotPublic.status === 'SOLD'
                            ? 'text-[#E06C6C]'
                            : 'text-[#A9A69E]'
                        }`}
                      >
                        {selectedPlotPublic.status}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#A9A69E]">Area &amp; Dimensions</p>
                      <p className="mt-1 font-mono text-sm text-[#F4F1EA] tabular-nums">
                        {selectedPlotPublic.areaSqYd} sq yd ({selectedPlotPublic.widthFt}×{selectedPlotPublic.lengthFt})
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#A9A69E]">Orientation</p>
                      <p className="mt-1 text-sm text-[#F4F1EA]">
                        {selectedPlotPublic.facing}
                        {selectedPlotPublic.isCorner ? ' · Corner' : ''}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#A9A69E]">Illustrative Value</p>
                      <p className="mt-1 font-mono text-base font-semibold text-[#C9A45C] tabular-nums">
                        {formatINR(selectedPlotPublic.totalPrice)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => navigate('PROPERTY_DETAIL', selectedPlotPublic.id)}
                    >
                      Plot Sheet
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setModalState({ plot: selectedPlot, mode: 'ENQUIRY' })}
                    >
                      Enquire
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={selectedPlot.status !== 'AVAILABLE'}
                      onClick={() => setModalState({ plot: selectedPlot, mode: 'BOOKING' })}
                    >
                      {selectedPlot.status === 'AVAILABLE' ? 'Reserve Plot' : 'Unavailable'}
                    </Button>
                  </div>
                </div>
              )}
            </section>

            {/* 05. Featured Ventures (strictly projected — no internal rate column) */}
            <section id="ventures" className="mx-auto max-w-[1280px] px-5 py-20 lg:px-8">
              <div className="mb-10 flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-6">
                <div>
                  <p className="text-xs font-medium text-[#C9A45C]">02. Signature Ventures</p>
                  <h2 className="mt-1.5 font-display text-3xl font-medium text-[#F4F1EA] sm:text-4xl">
                    Plotted corridors across Andhra Pradesh
                  </h2>
                </div>
                <Button variant="outline" size="sm" onClick={() => navigate('PROPERTIES')}>
                  Filter All Plots
                </Button>
              </div>

              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                {publicVentures.map((venture, idx) => {
                  const isFlagship = idx === 0;
                  return (
                    <article
                      key={venture.id}
                      className={`flex flex-col justify-between rounded-lg border border-white/10 bg-[#101318] p-7 transition-colors hover:border-[#C9A45C]/40 ${
                        isFlagship ? 'md:col-span-2 lg:flex-row lg:items-end lg:gap-10' : ''
                      }`}
                    >
                      <div className={isFlagship ? 'lg:max-w-2xl' : ''}>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#A9A69E] tabular-nums">
                          <span className="font-mono text-[#C9A45C]">{venture.ventureCode}</span>
                          <span aria-hidden="true">·</span>
                          <span>RERA {venture.reraNumber}</span>
                          <span aria-hidden="true">·</span>
                          <span>{venture.status.replace('_', ' ')}</span>
                        </div>
                        <h3 className="mt-3 font-display text-2xl font-medium text-[#F4F1EA] sm:text-3xl">
                          {venture.name}
                        </h3>
                        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-[#A9A69E]">
                          <MapPin className="h-3.5 w-3.5 text-[#C9A45C]" />
                          {venture.location} ({venture.district})
                        </p>
                        <p className="mt-4 text-sm leading-relaxed text-[#A9A69E]">
                          {venture.description}
                        </p>
                        <ul className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {venture.highlights.map((h) => (
                            <li key={h} className="flex items-start gap-2 text-xs text-[#D6D2C9]">
                              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C9A45C]" />
                              <span>{h}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div
                        className={`mt-7 border-t border-white/10 pt-5 ${
                          isFlagship ? 'lg:mt-0 lg:min-w-[280px] lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8' : ''
                        }`}
                      >
                        <div className="grid grid-cols-3 gap-3 text-xs">
                          <div>
                            <span className="text-[#A9A69E]">Area</span>
                            <p className="mt-0.5 font-mono text-sm text-[#F4F1EA] tabular-nums">
                              {venture.totalAcres} ac
                            </p>
                          </div>
                          <div>
                            <span className="text-[#A9A69E]">Open</span>
                            <p className="mt-0.5 font-mono text-sm text-[#44B688] tabular-nums">
                              {venture.availablePlotCount}/{venture.totalPlots}
                            </p>
                          </div>
                          <div>
                            <span className="text-[#A9A69E]">Base/yd²</span>
                            <p className="mt-0.5 font-mono text-sm text-[#C9A45C] tabular-nums">
                              {formatINR(venture.pricePerSqYd)}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleInspectVentureIn3D(venture.id)}
                          className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-md border border-[#C9A45C]/60 px-4 py-2.5 text-xs font-medium text-[#C9A45C] transition-colors hover:bg-[#C9A45C] hover:text-[#090B0E] whitespace-nowrap"
                        >
                          Inspect Layout in 3D
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>

            {/* 06. Our Services Preview */}
            <section className="border-t border-white/10 bg-[#0D1015] py-16">
              <div className="mx-auto max-w-[1280px] px-5 lg:px-8">
                <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className="text-xs font-medium text-[#C9A45C]">Our Services</p>
                    <h2 className="mt-1.5 font-display text-3xl font-medium text-[#F4F1EA] sm:text-4xl">
                      End-to-end discovery &amp; advisory support
                    </h2>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => navigate('SERVICES')}>
                    View All Services
                  </Button>
                </div>

                <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                  {PUBLIC_SERVICES.slice(0, 3).map((svc) => (
                    <div key={svc.id} className="rounded-lg border border-white/10 bg-[#101318] p-6">
                      <Badge tone="success">Offered</Badge>
                      <h3 className="mt-3 font-display text-2xl text-[#F4F1EA]">{svc.title}</h3>
                      <p className="mt-2 text-xs leading-relaxed text-[#A9A69E]">{svc.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* 07. Business Advantages & 08. Purchase Process */}
            <section className="mx-auto max-w-[1280px] space-y-16 px-5 py-16 lg:px-8">
              <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                {BUSINESS_ADVANTAGES.map((adv) => (
                  <div key={adv.title} className="border-l border-[#C9A45C]/50 pl-5">
                    <h3 className="font-display text-2xl text-[#F4F1EA]">{adv.title}</h3>
                    <p className="mt-2 text-xs leading-relaxed text-[#A9A69E]">{adv.detail}</p>
                  </div>
                ))}
              </div>

              <div className="border-t border-white/10 pt-14">
                <p className="text-xs font-medium text-[#C9A45C]">Purchase Process</p>
                <h2 className="mt-1.5 font-display text-3xl font-medium text-[#F4F1EA] sm:text-4xl">
                  Four structured steps from discovery to booking
                </h2>
                <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                  {PURCHASE_PROCESS_STEPS.map((s) => (
                    <div key={s.step} className="rounded-lg border border-white/10 bg-[#101318] p-5">
                      <span className="font-mono text-xs font-semibold text-[#C9A45C]">{s.step}</span>
                      <h3 className="mt-2 font-display text-xl text-[#F4F1EA]">{s.title}</h3>
                      <p className="mt-2 text-xs leading-relaxed text-[#A9A69E]">{s.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* 09. Interactive Differential Commission Simulator (Preserved) */}
            <section id="commission" className="border-t border-b border-white/10 bg-[#0D1015] py-20">
              <div className="mx-auto max-w-[1280px] px-5 lg:px-8">
                <div className="mb-10 max-w-3xl">
                  <p className="text-xs font-medium text-[#C9A45C]">03. Differential Commission Engine</p>
                  <h2 className="mt-1.5 font-display text-3xl font-medium text-[#F4F1EA] sm:text-4xl">
                    Transparent 100% pool allocation with zero Chairman Club payout
                  </h2>
                  <p className="mt-3 text-sm leading-relaxed text-[#A9A69E]">
                    Every direct Marketing Manager earns their 50% cumulative entitlement on verified customer collections. Higher cadres receive strictly the incremental gap above the rank below—missing cadres roll upward automatically, duplicate ranks receive zero, and Chairman Club (CC) is locked at ₹0.
                  </p>
                </div>

                {getPublicReleaseCapabilities().allowDifferentialSimulator ? (
                  <DifferentialSimulator />
                ) : (
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-6 text-sm text-[#A9A69E]">
                    Interactive commission simulation is disabled in restricted informational public mode pending regulatory &amp; policy review (DEC-01 / DEC-02).
                  </div>
                )}
              </div>
            </section>

            {/* Cadre & Promotion Matrix (Preserved) */}
            <section id="hierarchy" className="mx-auto max-w-[1280px] px-5 py-20 lg:px-8">
              <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
                <div className="max-w-2xl">
                  <p className="text-xs font-medium text-[#C9A45C]">04. Cadre &amp; Promotion Architecture</p>
                  <h2 className="mt-1.5 font-display text-3xl font-medium text-[#F4F1EA] sm:text-4xl">
                    Five configurable rate columns across nine designations
                  </h2>
                </div>
                <Button variant="outline" size="sm" onClick={() => onOpenPortal('overview')}>
                  Inspect Live Org Tree
                </Button>
              </div>

              <div className="overflow-x-auto rounded-lg border border-white/10">
                <table className="w-full min-w-[780px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-white/10 bg-[#101318] text-xs font-medium text-[#A9A69E]">
                      <th className="px-4 py-3.5">Cadre</th>
                      <th className="px-4 py-3.5">Title</th>
                      <th className="px-4 py-3.5 text-right">Cumulative %</th>
                      {COMMISSION_RATE_COLUMNS.map((r) => (
                        <th key={r} className="px-4 py-3.5 text-right font-mono tabular-nums">
                          ₹{r.toLocaleString('en-IN')}
                        </th>
                      ))}
                      <th className="px-4 py-3.5">Promotion Requirement</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/6 bg-[#090B0E]">
                    {CADRE_ORDER_ASC.map((rank) => {
                      const cfg = DEFAULT_CADRE_CONFIG[rank];
                      const pct = rank === 'CC' ? 0 : cadrePercentages[rank];
                      return (
                        <tr key={rank} className={rank === 'CC' ? 'bg-[#12151B]' : 'hover:bg-white/[0.02]'}>
                          <td className="px-4 py-3 font-mono text-xs font-semibold text-[#C9A45C]">
                            {rank === 'SRED' ? 'Sr ED' : rank}
                          </td>
                          <td className="px-4 py-3 text-[#F4F1EA]">{cfg.title}</td>
                          <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-[#F4F1EA] tabular-nums">
                            {pct}%
                          </td>
                          {COMMISSION_RATE_COLUMNS.map((r) => (
                            <td
                              key={r}
                              className="px-4 py-3 text-right font-mono text-xs text-[#A9A69E] tabular-nums"
                            >
                              ₹{Math.round((r * pct) / 100).toLocaleString('en-IN')}
                            </td>
                          ))}
                          <td className="px-4 py-3 text-xs text-[#A9A69E]">{cfg.promotionTarget}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <p className="mt-4 text-xs leading-relaxed text-[#A9A69E]">
                Compliance notice: Values per square yard represent cumulative entitlements, not additive payouts to every upline. Commissions apply exclusively to verified genuine plot sales—never joining fees or recruitment alone. Confirm RERA project/agent registration and direct-selling compliance with qualified Indian legal counsel prior to live financial disbursement.
              </p>
            </section>

            {/* 10. Plot Financing & EMI Planner (Preserved) */}
            <section id="financing" className="mx-auto max-w-[1280px] px-5 py-16 lg:px-8">
              <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
                <div className="max-w-2xl">
                  <p className="text-xs font-medium text-[#C9A45C]">05. Plot Financing &amp; EMI Planner</p>
                  <h2 className="mt-1.5 font-display text-3xl font-medium text-[#F4F1EA] sm:text-4xl">
                    Estimate monthly installments before booking
                  </h2>
                  <p className="mt-3 text-sm leading-relaxed text-[#A9A69E]">
                    Preview down payment equity, estimated monthly EMI, and annualized amortization schedules for any plot size.
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={() => navigate('EMI')}>
                  Open Full EMI Planner
                </Button>
              </div>
              <EmiCalculator compact />
            </section>

            {/* 11. Customer Enquiry Form & 12. Contact Information */}
            <section id="contact" className="border-t border-white/10 bg-[#0D1015] py-20">
              <div className="mx-auto grid max-w-[1280px] grid-cols-1 gap-12 px-5 lg:grid-cols-12 lg:px-8">
                <div className="lg:col-span-5">
                  <p className="text-xs font-medium text-[#C9A45C]">06. Advisory &amp; Enquiry Desk</p>
                  <h2 className="mt-1.5 font-display text-3xl font-medium text-[#F4F1EA] sm:text-4xl">
                    Schedule a site visit or send an enquiry
                  </h2>
                  <p className="mt-4 text-sm leading-relaxed text-[#A9A69E]">
                    Validated enquiries route directly into our centralized CRM Leads queue with duplicate-submission protection and consent capture.
                  </p>

                  <div className="mt-8 space-y-4 border-t border-white/10 pt-6 text-xs text-[#A9A69E]">
                    <div>
                      <p className="font-mono text-[10px] tracking-wider text-[#C9A45C] uppercase">
                        Corporate Office
                      </p>
                      <p className="mt-1 text-[#D6D2C9]">{COMPANY_PUBLIC_PROFILE.officeAddressDisplay}</p>
                    </div>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <p className="font-mono text-[10px] tracking-wider text-[#C9A45C] uppercase">
                          Advisory Desk
                        </p>
                        <p className="mt-1 text-[#D6D2C9]">{COMPANY_PUBLIC_PROFILE.contactPhoneDisplay}</p>
                      </div>
                      <div>
                        <p className="font-mono text-[10px] tracking-wider text-[#C9A45C] uppercase">
                          Email
                        </p>
                        <p className="mt-1 text-[#D6D2C9]">{COMPANY_PUBLIC_PROFILE.contactEmailDisplay}</p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-7">
                  <ContactEnquiryForm onSuccess={handleEnquirySuccess} />
                </div>
              </div>
            </section>
          </>
        );
    }
  };

  return (
    <PublicLayout
      activePage={route.page}
      onNavigate={navigate}
      onOpenPortal={onOpenPortal}
    >
      {renderPage()}

      {route.page !== 'COMPARE' && (
        <ComparisonTray
          selectedProperties={comparedProperties}
          onRemove={handleRemoveCompare}
          onClear={handleClearCompare}
          onOpenCompare={() => navigate('COMPARE')}
        />
      )}

      {modalState && getPublicReleaseCapabilities().allowPlotBookingModal && (
        <PlotBookingModal
          plot={modalState.plot}
          venture={activeVenture}
          initialMode={modalState.mode}
          onClose={() => setModalState(null)}
        />
      )}
    </PublicLayout>
  );
}
