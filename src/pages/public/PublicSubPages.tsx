import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Calculator,
  Check,
  CheckCircle2,
  Compass,
  FileText,
  Handshake,
  Headphones,
  Landmark,
  Map as MapIcon,
  MapPin,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useAjaStore } from '../../context/AjaStoreContext';
import {
  COMPANY_PUBLIC_PROFILE,
  LEADERSHIP_SLOTS,
  LEGAL_NOTICES,
  PUBLIC_SERVICES,
  PURCHASE_PROCESS_STEPS,
  PublicServiceItem,
} from '../../data/chapter4PublicContent';
import {
  projectPlotForPublic,
  projectVentureForPublic,
} from '../../lib/publicProjection';
import { PublicPageId } from '../../lib/publicRoutes';
import { formatINR } from '../../lib/commissionEngine';
import { EmiCalculator } from '../../components/shared/EmiCalculator';
import {
  ContactEnquiryForm,
  EnquiryConfirmationData,
} from '../../components/public/forms/ContactEnquiryForm';
import { Badge, Breadcrumbs, Button, Card, EmptyState, Select } from '../../components/ui';

function ServiceIcon({ name }: { name: PublicServiceItem['iconName'] }) {
  const cls = 'h-5 w-5 text-[#C9A45C]';
  switch (name) {
    case 'Map':
      return <MapIcon className={cls} aria-hidden="true" />;
    case 'Landmark':
      return <Landmark className={cls} aria-hidden="true" />;
    case 'Building2':
      return <Building2 className={cls} aria-hidden="true" />;
    case 'Handshake':
      return <Handshake className={cls} aria-hidden="true" />;
    case 'Headphones':
      return <Headphones className={cls} aria-hidden="true" />;
    case 'FileText':
      return <FileText className={cls} aria-hidden="true" />;
    case 'Calculator':
      return <Calculator className={cls} aria-hidden="true" />;
  }
}

function PageHeader({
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

interface NavHandlers {
  onNavigate: (page: PublicPageId, plotId?: string) => void;
  onEnquireWithContext?: (opts: { category?: string; ventureId?: string; plotNumber?: string }) => void;
  onInspectVentureIn3D?: (ventureId: string) => void;
}

// ============================================================================
// About Us Page
// ============================================================================

export function AboutPage({ onNavigate }: NavHandlers) {
  return (
    <div>
      <PageHeader
        eyebrow="About AJA Real Estate"
        title="Transparent plotted estates guided by disciplined governance"
        subtitle={COMPANY_PUBLIC_PROFILE.businessPhilosophy}
        breadcrumbs={[
          { label: 'Home', onClick: () => onNavigate('HOME') },
          { label: 'About Us' },
        ]}
      />

      <div className="mx-auto max-w-[1280px] space-y-16 px-5 py-14 lg:px-8">
        <section className="grid grid-cols-1 gap-8 md:grid-cols-2">
          <Card className="space-y-3 border-white/10 bg-[#101318]">
            <p className="font-mono text-[10px] font-semibold tracking-wider text-[#C9A45C] uppercase">
              Our Vision
            </p>
            <h2 className="font-display text-2xl text-[#F4F1EA]">Clarity in Every Land Asset</h2>
            <p className="text-sm leading-relaxed text-[#A9A69E]">{COMPANY_PUBLIC_PROFILE.vision}</p>
          </Card>

          <Card className="space-y-3 border-white/10 bg-[#101318]">
            <p className="font-mono text-[10px] font-semibold tracking-wider text-[#C9A45C] uppercase">
              Our Mission
            </p>
            <h2 className="font-display text-2xl text-[#F4F1EA]">Structured Advisory &amp; 3D Discovery</h2>
            <p className="text-sm leading-relaxed text-[#A9A69E]">{COMPANY_PUBLIC_PROFILE.mission}</p>
          </Card>
        </section>

        <section>
          <p className="font-mono text-[10px] font-semibold tracking-wider text-[#C9A45C] uppercase">
            Core Values
          </p>
          <h2 className="mt-1.5 font-display text-3xl text-[#F4F1EA]">
            Principles behind every venture and enquiry
          </h2>
          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {COMPANY_PUBLIC_PROFILE.coreValues.map((val) => (
              <div key={val.title} className="rounded-lg border border-white/10 bg-[#101318] p-5">
                <h3 className="font-display text-xl text-[#F4F1EA]">{val.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-[#A9A69E]">{val.detail}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="grid grid-cols-1 gap-8 border-t border-white/10 pt-12 lg:grid-cols-3">
          <div className="space-y-2">
            <h3 className="font-display text-2xl text-[#F4F1EA]">Customer Commitment</h3>
            <p className="text-xs leading-relaxed text-[#A9A69E]">
              {COMPANY_PUBLIC_PROFILE.customerCommitment}
            </p>
          </div>
          <div className="space-y-2">
            <h3 className="font-display text-2xl text-[#F4F1EA]">Real Estate Approach</h3>
            <p className="text-xs leading-relaxed text-[#A9A69E]">
              {COMPANY_PUBLIC_PROFILE.realEstateApproach}
            </p>
          </div>
          <div className="space-y-2">
            <h3 className="font-display text-2xl text-[#F4F1EA]">Verified Milestones</h3>
            <p className="text-xs leading-relaxed text-[#A9A69E]">
              {COMPANY_PUBLIC_PROFILE.milestonesNote}
            </p>
          </div>
        </section>

        <section className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[#C9A45C]/30 bg-[#101318] p-6">
          <div>
            <h3 className="font-display text-2xl text-[#F4F1EA]">Explore Our Structure &amp; Services</h3>
            <p className="mt-1 text-xs text-[#A9A69E]">
              Review our corporate profile, governance structure, and active public services.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" onClick={() => onNavigate('COMPANY_PROFILE')}>
              Company Profile
            </Button>
            <Button variant="primary" onClick={() => onNavigate('LEADERSHIP')}>
              Leadership
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}

// ============================================================================
// Company Profile Page
// ============================================================================

export function CompanyProfilePage({ onNavigate }: NavHandlers) {
  const tiers = [
    { tier: '01', name: 'Chairman', role: 'Strategic governance, land policy, and compliance oversight (CC — non-commissionable honorary governance).' },
    { tier: '02', name: 'Senior Management', role: 'Regional venture execution, documentation readiness, and senior leadership review (Sr ED / ED / DED).' },
    { tier: '03', name: 'Managers', role: 'Operational guidance, site-visit scheduling, CRM follow-ups, and team mentorship (CGM / GM / DGM / SMM).' },
    { tier: '04', name: 'Field Advisors & Agents', role: 'Customer discovery, layout walkthroughs, and transparent buyer assistance (MM).' },
  ];

  return (
    <div>
      <PageHeader
        eyebrow="Corporate Profile"
        title="Organizational foundation and disclosure standards"
        subtitle="AJA Real Estate publishes only verified corporate records. Statutory registration identifiers, office addresses, and audited figures remain clearly labeled pending owner confirmation."
        breadcrumbs={[
          { label: 'Home', onClick: () => onNavigate('HOME') },
          { label: 'About', onClick: () => onNavigate('ABOUT') },
          { label: 'Company Profile' },
        ]}
      />

      <div className="mx-auto max-w-[1280px] space-y-14 px-5 py-14 lg:px-8">
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Card className="border-white/10 bg-[#101318] lg:col-span-2 space-y-4">
            <h2 className="font-display text-2xl text-[#F4F1EA]">Organizational Summary</h2>
            <dl className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
              <div className="rounded-md border border-white/8 bg-[#090B0E] p-4">
                <dt className="text-[#8C929C]">Operating Brand</dt>
                <dd className="mt-1 font-medium text-[#F4F1EA]">{COMPANY_PUBLIC_PROFILE.displayName}</dd>
              </div>
              <div className="rounded-md border border-white/8 bg-[#090B0E] p-4">
                <dt className="text-[#8C929C]">Primary Region</dt>
                <dd className="mt-1 font-medium text-[#F4F1EA]">{COMPANY_PUBLIC_PROFILE.regionLabel}</dd>
              </div>
              <div className="rounded-md border border-white/8 bg-[#090B0E] p-4">
                <dt className="text-[#8C929C]">Registered Office Address</dt>
                <dd className="mt-1 text-[#A9A69E]">{COMPANY_PUBLIC_PROFILE.officeAddressDisplay}</dd>
              </div>
              <div className="rounded-md border border-white/8 bg-[#090B0E] p-4">
                <dt className="text-[#8C929C]">Advisory Contact Desk</dt>
                <dd className="mt-1 text-[#A9A69E]">{COMPANY_PUBLIC_PROFILE.contactPhoneDisplay}</dd>
              </div>
            </dl>
          </Card>

          <Card className="border-[#C9A45C]/30 bg-[#101318] space-y-3">
            <div className="flex items-center gap-2 text-[#C9A45C]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              <h2 className="font-display text-xl text-[#F4F1EA]">Regulatory Status</h2>
            </div>
            <p className="text-xs leading-relaxed text-[#A9A69E]">
              {COMPANY_PUBLIC_PROFILE.registrationNote}
            </p>
            <Badge tone="warning">Pending Owner Verification (DEC-02)</Badge>
          </Card>
        </section>

        <section>
          <p className="font-mono text-[10px] font-semibold tracking-wider text-[#C9A45C] uppercase">
            Organizational Hierarchy
          </p>
          <h2 className="mt-1.5 font-display text-3xl text-[#F4F1EA]">
            Four-tier governance structure
          </h2>
          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
            {tiers.map((t) => (
              <div key={t.tier} className="rounded-lg border border-white/10 bg-[#101318] p-5">
                <span className="font-mono text-xs text-[#C9A45C]">{t.tier}</span>
                <h3 className="mt-1 font-display text-2xl text-[#F4F1EA]">{t.name}</h3>
                <p className="mt-2 text-xs leading-relaxed text-[#A9A69E]">{t.role}</p>
              </div>
            ))}
          </div>
        </section>

        <div className="flex flex-wrap gap-3">
          <Button variant="primary" onClick={() => onNavigate('VENTURES')}>
            Explore Ventures
          </Button>
          <Button variant="outline" onClick={() => onNavigate('CONTACT')}>
            Contact Advisory Desk
          </Button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// Leadership Page (Zero fabricated identities)
// ============================================================================

export function LeadershipPage({ onNavigate }: NavHandlers) {
  return (
    <div>
      <PageHeader
        eyebrow="Leadership & Governance"
        title="Executive oversight slots"
        subtitle="Real names, biographies, and approved photographs are intentionally withheld until verified directly by the business owner and HR/legal review."
        breadcrumbs={[
          { label: 'Home', onClick: () => onNavigate('HOME') },
          { label: 'About', onClick: () => onNavigate('ABOUT') },
          { label: 'Leadership' },
        ]}
      />

      <div className="mx-auto max-w-[1280px] space-y-10 px-5 py-14 lg:px-8">
        <div className="rounded-lg border border-[#C9A45C]/35 bg-[#C9A45C]/8 p-4 text-xs text-[#E5D3A8]">
          Disclosure Notice: No placeholder identities or stock executive portraits are displayed. Each governance role below is configured for verified profile insertion prior to public launch.
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {LEADERSHIP_SLOTS.map((slot) => (
            <article
              key={slot.slotId}
              className="flex flex-col justify-between rounded-lg border border-white/10 bg-[#101318] p-6"
            >
              <div>
                <div className="flex h-14 w-14 items-center justify-center rounded-lg border border-dashed border-[#C9A45C]/50 bg-[#090B0E] text-[#C9A45C]">
                  <UserCheck className="h-6 w-6" aria-hidden="true" />
                </div>
                <p className="mt-4 font-mono text-[10px] tracking-wider text-[#C9A45C] uppercase">
                  {slot.cadreLabel}
                </p>
                <h2 className="mt-1 font-display text-2xl text-[#F4F1EA]">{slot.roleTitle}</h2>
                <p className="mt-1 text-xs font-medium text-[#D6D2C9]">{slot.displayName}</p>
                <p className="mt-3 text-xs leading-relaxed text-[#A9A69E]">{slot.bioPlaceholder}</p>
              </div>
              <div className="mt-5 border-t border-white/8 pt-4">
                <p className="mb-2 font-mono text-[10px] tracking-wider text-[#8C929C] uppercase">
                  Focus Areas
                </p>
                <ul className="space-y-1.5 text-xs text-[#D6D2C9]">
                  {slot.focusAreas.map((area) => (
                    <li key={area} className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 shrink-0 text-[#C9A45C]" aria-hidden="true" />
                      <span>{area}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// Services & Business Information Page
// ============================================================================

export function ServicesPage({ onNavigate, onEnquireWithContext }: NavHandlers) {
  const offered = PUBLIC_SERVICES.filter((s) => s.availability === 'OFFERED');
  const planned = PUBLIC_SERVICES.filter((s) => s.availability === 'PLANNED');

  const handleEnquire = (svc: PublicServiceItem) => {
    onEnquireWithContext?.({ category: svc.enquiryCategory });
    onNavigate('CONTACT');
  };

  return (
    <div>
      <PageHeader
        eyebrow="Services & Capabilities"
        title="Current offerings and planned roadmap modules"
        subtitle="We clearly distinguish between services available today in this platform preview and capabilities scheduled for future releases."
        breadcrumbs={[
          { label: 'Home', onClick: () => onNavigate('HOME') },
          { label: 'Services' },
        ]}
      />

      <div className="mx-auto max-w-[1280px] space-y-16 px-5 py-14 lg:px-8">
        <section>
          <h2 className="font-display text-3xl text-[#F4F1EA]">Available Today</h2>
          <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {offered.map((svc) => (
              <article
                key={svc.id}
                className="flex flex-col justify-between rounded-lg border border-white/10 bg-[#101318] p-6 transition-colors hover:border-[#C9A45C]/40"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-md border border-[#C9A45C]/30 bg-[#090B0E]">
                      <ServiceIcon name={svc.iconName} />
                    </div>
                    <Badge tone="success">Offered</Badge>
                  </div>
                  <p className="mt-4 font-mono text-[10px] tracking-wider text-[#8C929C] uppercase">
                    {svc.category}
                  </p>
                  <h3 className="mt-1 font-display text-2xl text-[#F4F1EA]">{svc.title}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#A9A69E]">{svc.description}</p>
                  <ul className="mt-4 space-y-1.5 text-xs text-[#D6D2C9]">
                    {svc.benefits.map((b) => (
                      <li key={b} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C9A45C]" aria-hidden="true" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="mt-6 border-t border-white/8 pt-4">
                  <Button variant="outline" size="sm" onClick={() => handleEnquire(svc)}>
                    Enquire Now
                  </Button>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section>
          <h2 className="font-display text-3xl text-[#F4F1EA]">Planned Expansion</h2>
          <p className="mt-1.5 text-xs text-[#A9A69E]">
            Informational roadmap items — not yet open for live commercial transactions.
          </p>
          <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
            {planned.map((svc) => (
              <article key={svc.id} className="rounded-lg border border-dashed border-white/15 bg-[#0D1015] p-6">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-md border border-white/15 bg-[#090B0E]">
                    <ServiceIcon name={svc.iconName} />
                  </div>
                  <Badge tone="neutral">Planned</Badge>
                </div>
                <h3 className="mt-4 font-display text-2xl text-[#F4F1EA]">{svc.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-[#A9A69E]">{svc.description}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="border-t border-white/10 pt-12">
          <h2 className="font-display text-3xl text-[#F4F1EA]">How Buying Works</h2>
          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {PURCHASE_PROCESS_STEPS.map((s) => (
              <div key={s.step} className="rounded-lg border border-white/10 bg-[#101318] p-5">
                <span className="font-mono text-xs font-semibold text-[#C9A45C]">{s.step}</span>
                <h3 className="mt-2 font-display text-xl text-[#F4F1EA]">{s.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-[#A9A69E]">{s.description}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

// ============================================================================
// Public Ventures Page (STRICTLY uses projectVentureForPublic — zero commission exposure)
// ============================================================================

export function VenturesPage({ onNavigate, onInspectVentureIn3D }: NavHandlers) {
  const { ventures, plots } = useAjaStore();
  const publicVentures = useMemo(
    () => ventures.map((v) => projectVentureForPublic(v, plots)),
    [ventures, plots]
  );

  return (
    <div>
      <PageHeader
        eyebrow="Plotted Ventures"
        title="Public-safe venture portfolio overview"
        subtitle="Showing approved venture specifications, acreage, district locations, and availability summaries. Internal commission pools and agent records are excluded from public views."
        breadcrumbs={[
          { label: 'Home', onClick: () => onNavigate('HOME') },
          { label: 'Ventures' },
        ]}
      />

      <div className="mx-auto max-w-[1280px] space-y-8 px-5 py-14 lg:px-8">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {publicVentures.map((v) => (
            <article
              key={v.id}
              className="flex flex-col justify-between rounded-lg border border-white/10 bg-[#101318] p-7 transition-colors hover:border-[#C9A45C]/40"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#A9A69E]">
                  <span className="font-mono text-[#C9A45C]">{v.ventureCode} · {v.reraNumber}</span>
                  <Badge tone={v.status === 'ACTIVE' ? 'success' : v.status === 'PRE_LAUNCH' ? 'warning' : 'neutral'}>
                    {v.status.replace('_', ' ')}
                  </Badge>
                </div>
                <h2 className="mt-3 font-display text-3xl text-[#F4F1EA]">{v.name}</h2>
                <p className="mt-1.5 flex items-center gap-1.5 text-xs text-[#A9A69E]">
                  <MapPin className="h-3.5 w-3.5 text-[#C9A45C]" aria-hidden="true" />
                  {v.location} ({v.district}, {v.state})
                </p>
                <p className="mt-4 text-sm leading-relaxed text-[#A9A69E]">{v.description}</p>
                <ul className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {v.highlights.map((h) => (
                    <li key={h} className="flex items-start gap-2 text-xs text-[#D6D2C9]">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C9A45C]" aria-hidden="true" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-6 border-t border-white/10 pt-5">
                <div className="grid grid-cols-3 gap-3 text-xs tabular-nums">
                  <div>
                    <span className="text-[#8C929C]">Land Area</span>
                    <p className="mt-0.5 font-mono text-sm text-[#F4F1EA]">{v.totalAcres} ac</p>
                  </div>
                  <div>
                    <span className="text-[#8C929C]">Available</span>
                    <p className="mt-0.5 font-mono text-sm text-[#44B688]">
                      {v.availablePlotCount} / {v.totalPlots}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#8C929C]">Base Rate</span>
                    <p className="mt-0.5 font-mono text-sm text-[#C9A45C]">
                      {formatINR(v.pricePerSqYd)}/yd²
                    </p>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap gap-3">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => onNavigate('PROPERTIES')}
                    rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                  >
                    Browse Plots
                  </Button>
                  {onInspectVentureIn3D && (
                    <Button variant="outline" size="sm" onClick={() => onInspectVentureIn3D(v.id)}>
                      View 3D Layout
                    </Button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>

        <p className="text-xs text-[#8C929C]">
          Illustrative demonstration venture dataset — verify official RERA approvals, pricing, and legal title documentation prior to reservation.
        </p>
      </div>
    </div>
  );
}

// ============================================================================
// Public Property Listings Page (STRICTLY uses projectPlotForPublic)
// ============================================================================

export function PropertiesPage({ onNavigate }: NavHandlers) {
  const { ventures, plots } = useAjaStore();
  const [ventureFilter, setVentureFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('AVAILABLE');
  const [facingFilter, setFacingFilter] = useState<string>('ALL');
  const [cornerOnly, setCornerOnly] = useState(false);

  const ventureMap = useMemo(
    () => new Map(ventures.map((v) => [v.id, v])),
    [ventures]
  );

  const filteredPlots = useMemo(() => {
    return plots
      .filter((p) => (ventureFilter === 'ALL' ? true : p.ventureId === ventureFilter))
      .filter((p) => (statusFilter === 'ALL' ? true : p.status === statusFilter))
      .filter((p) => (facingFilter === 'ALL' ? true : p.facing === facingFilter))
      .filter((p) => (cornerOnly ? p.isCorner : true))
      .map((p) => {
        const v = ventureMap.get(p.ventureId) ?? ventures[0];
        return projectPlotForPublic(p, v);
      });
  }, [plots, ventureFilter, statusFilter, facingFilter, cornerOnly, ventureMap, ventures]);

  return (
    <div>
      <PageHeader
        eyebrow="Property Listings"
        title="Filter public-safe plot inventory"
        subtitle="Inspect dimensions, orientation, corner designation, and illustrative agreement estimates. Customer PII, booking IDs, and internal commission columns are stripped."
        breadcrumbs={[
          { label: 'Home', onClick: () => onNavigate('HOME') },
          { label: 'Ventures', onClick: () => onNavigate('VENTURES') },
          { label: 'Property Listings' },
        ]}
      />

      <div className="mx-auto max-w-[1280px] space-y-6 px-5 py-12 lg:px-8">
        <div className="grid grid-cols-1 gap-3 rounded-lg border border-white/10 bg-[#101318] p-4 sm:grid-cols-2 lg:grid-cols-4">
          <Select
            label="Venture"
            value={ventureFilter}
            onChange={(e) => setVentureFilter(e.target.value)}
            options={[
              { value: 'ALL', label: 'All Ventures' },
              ...ventures.map((v) => ({ value: v.id, label: v.name })),
            ]}
          />
          <Select
            label="Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: 'ALL', label: 'All Statuses' },
              { value: 'AVAILABLE', label: 'Available' },
              { value: 'RESERVED', label: 'Reserved' },
              { value: 'SOLD', label: 'Sold' },
            ]}
          />
          <Select
            label="Facing"
            value={facingFilter}
            onChange={(e) => setFacingFilter(e.target.value)}
            options={[
              { value: 'ALL', label: 'Any Facing' },
              { value: 'East', label: 'East' },
              { value: 'West', label: 'West' },
              { value: 'North', label: 'North' },
              { value: 'South', label: 'South' },
              { value: 'North-East', label: 'North-East' },
              { value: 'Corner', label: 'Corner' },
            ]}
          />
          <div className="flex items-end pb-2">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#F4F1EA]">
              <input
                type="checkbox"
                checked={cornerOnly}
                onChange={(e) => setCornerOnly(e.target.checked)}
                className="h-4 w-4 rounded accent-[#C9A45C]"
              />
              Corner Plots Only
            </label>
          </div>
        </div>

        <p className="font-mono text-xs text-[#8C929C] tabular-nums">
          Showing {filteredPlots.length} matching plot{filteredPlots.length === 1 ? '' : 's'}
        </p>

        {filteredPlots.length === 0 ? (
          <EmptyState
            title="No plots match your filters"
            description="Adjust the venture, status, or facing filter to view available plots."
            action={
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setVentureFilter('ALL');
                  setStatusFilter('ALL');
                  setFacingFilter('ALL');
                  setCornerOnly(false);
                }}
              >
                Reset Filters
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredPlots.slice(0, 24).map((p) => (
              <article
                key={p.id}
                className="flex flex-col justify-between rounded-lg border border-white/10 bg-[#101318] p-5 transition-colors hover:border-[#C9A45C]/40"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-semibold text-[#C9A45C]">
                      {p.plotNumber}
                    </span>
                    <Badge
                      tone={
                        p.status === 'AVAILABLE'
                          ? 'success'
                          : p.status === 'RESERVED'
                          ? 'warning'
                          : 'error'
                      }
                    >
                      {p.status}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-[#A9A69E]">{p.ventureName}</p>
                  <div className="mt-4 grid grid-cols-2 gap-3 text-xs tabular-nums">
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
                      <span className="text-[#8C929C]">Est. Total</span>
                      <p className="font-mono text-[#C9A45C]">{formatINR(p.totalPrice)}</p>
                    </div>
                  </div>
                </div>

                <div className="mt-5 border-t border-white/8 pt-3.5">
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={() => onNavigate('PROPERTY_DETAIL', p.id)}
                  >
                    View Plot Details
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// Public Property Detail Page (STRICTLY uses projectPlotForPublic)
// ============================================================================

export function PropertyDetailPage({
  plotId,
  onNavigate,
  onEnquireWithContext,
  onInspectVentureIn3D,
}: NavHandlers & { plotId?: string }) {
  const { ventures, plots } = useAjaStore();
  const rawPlot = plots.find((p) => p.id === plotId);
  const rawVenture = rawPlot ? ventures.find((v) => v.id === rawPlot.ventureId) : undefined;

  if (!rawPlot || !rawVenture) {
    return (
      <div className="mx-auto max-w-[900px] px-5 py-20 lg:px-8">
        <EmptyState
          title="Plot not found"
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

  const plot = projectPlotForPublic(rawPlot, rawVenture);

  return (
    <div>
      <PageHeader
        eyebrow={`${plot.ventureCode} · Plot Specification`}
        title={`Plot ${plot.plotNumber} — ${plot.ventureName}`}
        subtitle="Public-safe plot specification sheet. Illustrative estimate shown for planning; verify final sale price and title papers with the advisory desk."
        breadcrumbs={[
          { label: 'Home', onClick: () => onNavigate('HOME') },
          { label: 'Properties', onClick: () => onNavigate('PROPERTIES') },
          { label: plot.plotNumber },
        ]}
      />

      <div className="mx-auto max-w-[1280px] space-y-8 px-5 py-12 lg:px-8">
        <button
          type="button"
          onClick={() => onNavigate('PROPERTIES')}
          className="inline-flex items-center gap-1.5 text-xs text-[#A9A69E] hover:text-[#C9A45C]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Property Listings
        </button>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
          <Card className="border-white/10 bg-[#101318] lg:col-span-2 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <p className="font-mono text-xs text-[#C9A45C]">{plot.ventureCode}</p>
                <h2 className="font-display text-3xl text-[#F4F1EA]">Plot {plot.plotNumber}</h2>
              </div>
              <Badge
                tone={
                  plot.status === 'AVAILABLE'
                    ? 'success'
                    : plot.status === 'RESERVED'
                    ? 'warning'
                    : 'error'
                }
              >
                {plot.status}
              </Badge>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs sm:grid-cols-3 tabular-nums">
              <div className="rounded-md border border-white/8 bg-[#090B0E] p-4">
                <p className="text-[#8C929C]">Plot Area</p>
                <p className="mt-1 font-mono text-lg text-[#F4F1EA]">{plot.areaSqYd} sq yd</p>
              </div>
              <div className="rounded-md border border-white/8 bg-[#090B0E] p-4">
                <p className="text-[#8C929C]">Dimensions</p>
                <p className="mt-1 font-mono text-lg text-[#F4F1EA]">
                  {plot.widthFt}×{plot.lengthFt} ft
                </p>
              </div>
              <div className="rounded-md border border-white/8 bg-[#090B0E] p-4">
                <p className="text-[#8C929C]">Orientation</p>
                <p className="mt-1 flex items-center gap-1.5 text-base text-[#F4F1EA]">
                  <Compass className="h-4 w-4 text-[#C9A45C]" aria-hidden="true" />
                  {plot.facing}
                </p>
              </div>
              <div className="rounded-md border border-white/8 bg-[#090B0E] p-4">
                <p className="text-[#8C929C]">Corner Access</p>
                <p className="mt-1 text-base text-[#F4F1EA]">{plot.isCorner ? 'Yes (Corner)' : 'Standard'}</p>
              </div>
              <div className="rounded-md border border-white/8 bg-[#090B0E] p-4">
                <p className="text-[#8C929C]">Rate per sq yd</p>
                <p className="mt-1 font-mono text-lg text-[#F4F1EA]">{formatINR(plot.pricePerSqYd)}</p>
              </div>
              <div className="rounded-md border border-[#C9A45C]/30 bg-[#090B0E] p-4">
                <p className="text-[#8C929C]">Illustrative Total</p>
                <p className="mt-1 font-mono text-lg font-semibold text-[#C9A45C]">
                  {formatINR(plot.totalPrice)}
                </p>
              </div>
            </div>

            <div className="rounded-md border border-white/8 bg-[#090B0E] p-4 text-xs leading-relaxed text-[#A9A69E]">
              Data privacy note: Public specification sheets exclude internal commission pools, booking IDs, buyer details, and assigned associate records.
            </div>
          </Card>

          <Card className="border-white/10 bg-[#101318] space-y-4">
            <h3 className="font-display text-2xl text-[#F4F1EA]">Next Steps</h3>
            <p className="text-xs leading-relaxed text-[#A9A69E]">
              Estimate monthly installments for this plot or submit a site-visit enquiry with reference to Plot {plot.plotNumber}.
            </p>
            <div className="space-y-2.5 pt-2">
              <Button
                variant="primary"
                className="w-full"
                onClick={() => {
                  onEnquireWithContext?.({
                    category: 'Plot Purchase Enquiry',
                    ventureId: plot.ventureId,
                    plotNumber: plot.plotNumber,
                  });
                  onNavigate('CONTACT');
                }}
              >
                Enquire About {plot.plotNumber}
              </Button>
              <Button
                variant="outline"
                className="w-full"
                onClick={() => onNavigate('EMI')}
              >
                Open EMI Planner
              </Button>
              {onInspectVentureIn3D && (
                <Button
                  variant="ghost"
                  className="w-full"
                  onClick={() => onInspectVentureIn3D(plot.ventureId)}
                >
                  Inspect Venture in 3D
                </Button>
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// EMI Planner Page
// ============================================================================

export function EmiPlannerPage({ onNavigate }: NavHandlers) {
  return (
    <div>
      <PageHeader
        eyebrow="Financing Estimator"
        title="Plot Financing & EMI Planner"
        subtitle="Estimate illustrative down payment equity, monthly installments, and annualized amortization schedules before committing to a plot."
        breadcrumbs={[
          { label: 'Home', onClick: () => onNavigate('HOME') },
          { label: 'EMI Planner' },
        ]}
      />
      <div className="mx-auto max-w-[1280px] px-5 py-12 lg:px-8">
        <EmiCalculator />
      </div>
    </div>
  );
}

// ============================================================================
// Contact & Enquiry Page
// ============================================================================

export function ContactPage({
  onNavigate,
  defaultCategory,
  defaultVentureId,
  defaultPlotNumber,
  onEnquirySubmitted,
}: NavHandlers & {
  defaultCategory?: string;
  defaultVentureId?: string;
  defaultPlotNumber?: string;
  onEnquirySubmitted: (data: EnquiryConfirmationData) => void;
}) {
  return (
    <div>
      <PageHeader
        eyebrow="Contact & Advisory Desk"
        title="Schedule a site visit or send an enquiry"
        subtitle="All submissions are validated locally against strict rules, protected from accidental double-submission, and routed into the CRM Leads queue."
        breadcrumbs={[
          { label: 'Home', onClick: () => onNavigate('HOME') },
          { label: 'Contact' },
        ]}
      />

      <div className="mx-auto grid max-w-[1280px] grid-cols-1 gap-10 px-5 py-14 lg:grid-cols-12 lg:px-8">
        <div className="space-y-6 lg:col-span-5">
          <Card className="border-white/10 bg-[#101318] space-y-4 text-xs text-[#A9A69E]">
            <h2 className="font-display text-2xl text-[#F4F1EA]">Advisory Desk Information</h2>
            <div>
              <p className="font-mono text-[10px] tracking-wider text-[#C9A45C] uppercase">
                Corporate Office
              </p>
              <p className="mt-1">{COMPANY_PUBLIC_PROFILE.officeAddressDisplay}</p>
            </div>
            <div>
              <p className="font-mono text-[10px] tracking-wider text-[#C9A45C] uppercase">Phone</p>
              <p className="mt-1">{COMPANY_PUBLIC_PROFILE.contactPhoneDisplay}</p>
            </div>
            <div>
              <p className="font-mono text-[10px] tracking-wider text-[#C9A45C] uppercase">Email</p>
              <p className="mt-1">{COMPANY_PUBLIC_PROFILE.contactEmailDisplay}</p>
            </div>
          </Card>

          <Card className="border-white/10 bg-[#0D1015] space-y-2 text-xs text-[#8C929C]">
            <p className="font-medium text-[#D6D2C9]">Security &amp; Firestore Boundary</p>
            <p className="leading-relaxed">
              Firestore security rules require authenticated ownership for direct writes. Unauthenticated website submissions remain safely in the local CRM queue until a rate-limited server endpoint (`/api/v1/leads`) with App Check is deployed.
            </p>
          </Card>
        </div>

        <div className="lg:col-span-7">
          <ContactEnquiryForm
            defaultCategory={defaultCategory}
            defaultVentureId={defaultVentureId}
            defaultPlotNumber={defaultPlotNumber}
            onSuccess={(conf) => {
              onEnquirySubmitted(conf);
              onNavigate('CONFIRMATION');
            }}
          />
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// Enquiry Confirmation Page
// ============================================================================

export function ConfirmationPage({
  confirmation,
  onNavigate,
}: NavHandlers & { confirmation: EnquiryConfirmationData | null }) {
  return (
    <div className="mx-auto max-w-[760px] px-5 py-16 lg:px-8">
      <Card className="border-[#1E7E5A]/50 bg-[#101318] p-8 space-y-6">
        <div className="flex items-center gap-3 text-[#44B688]">
          <CheckCircle2 className="h-7 w-7 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-mono text-[10px] font-semibold tracking-wider uppercase">
              Enquiry Confirmation
            </p>
            <h1 className="font-display text-3xl text-[#F4F1EA]">
              {confirmation ? 'Your enquiry has been recorded' : 'Ready to submit an enquiry'}
            </h1>
          </div>
        </div>

        {confirmation ? (
          <dl className="grid grid-cols-1 gap-4 rounded-lg border border-white/10 bg-[#090B0E] p-5 text-xs sm:grid-cols-2">
            <div>
              <dt className="text-[#8C929C]">Reference ID</dt>
              <dd className="mt-1 font-mono text-sm font-semibold text-[#C9A45C]">
                {confirmation.leadId}
              </dd>
            </div>
            <div>
              <dt className="text-[#8C929C]">Submitted By</dt>
              <dd className="mt-1 text-[#F4F1EA]">{confirmation.customerName}</dd>
            </div>
            <div>
              <dt className="text-[#8C929C]">Category</dt>
              <dd className="mt-1 text-[#F4F1EA]">{confirmation.category}</dd>
            </div>
            <div>
              <dt className="text-[#8C929C]">Venture</dt>
              <dd className="mt-1 text-[#F4F1EA]">
                {confirmation.ventureName}
                {confirmation.plotNumber ? ` (${confirmation.plotNumber})` : ''}
              </dd>
            </div>
            <div>
              <dt className="text-[#8C929C]">Timestamp (UTC)</dt>
              <dd className="mt-1 font-mono text-[#A9A69E]">{confirmation.submittedAt}</dd>
            </div>
            <div>
              <dt className="text-[#8C929C]">Storage Mode</dt>
              <dd className="mt-1 text-[#A9A69E]">
                {confirmation.storageMode === 'SIGNED_IN_SYNC_READY'
                  ? 'CRM Queue (Sync-Ready Session)'
                  : 'Local CRM Demo Queue'}
              </dd>
            </div>
          </dl>
        ) : (
          <p className="text-xs leading-relaxed text-[#A9A69E]">
            No recent enquiry submission was found in this browser session. Submit a new enquiry to receive a tracking reference ID.
          </p>
        )}

        <div className="flex flex-wrap gap-3">
          <Button variant="primary" onClick={() => onNavigate('HOME')}>
            Return Home
          </Button>
          <Button variant="outline" onClick={() => onNavigate('VENTURES')}>
            Explore Ventures
          </Button>
          <Button variant="ghost" onClick={() => onNavigate('CONTACT')}>
            Submit Another Enquiry
          </Button>
        </div>
      </Card>
    </div>
  );
}

// ============================================================================
// Legal Pages (Privacy Policy & Terms — marked draft pending legal review)
// ============================================================================

export function LegalPage({
  type,
  onNavigate,
}: NavHandlers & { type: 'PRIVACY' | 'TERMS' }) {
  const isPrivacy = type === 'PRIVACY';
  return (
    <div>
      <PageHeader
        eyebrow="Legal & Disclosure Notice"
        title={isPrivacy ? 'Privacy Policy (Draft Template)' : 'Terms & Conditions (Draft Template)'}
        subtitle={isPrivacy ? LEGAL_NOTICES.privacySummary : LEGAL_NOTICES.termsSummary}
        breadcrumbs={[
          { label: 'Home', onClick: () => onNavigate('HOME') },
          { label: isPrivacy ? 'Privacy Policy' : 'Terms & Conditions' },
        ]}
      />

      <div className="mx-auto max-w-[900px] space-y-6 px-5 py-12 text-xs leading-relaxed text-[#A9A69E] lg:px-8">
        <div className="rounded-lg border border-[#C9A45C]/35 bg-[#C9A45C]/8 p-4 text-[#E5D3A8]">
          This page is a structured compliance draft prepared for review by qualified Indian legal counsel before live commercial launch.
        </div>

        {isPrivacy ? (
          <>
            <section className="space-y-2">
              <h2 className="font-display text-2xl text-[#F4F1EA]">1. Information Collected</h2>
              <p>
                When you submit an enquiry form with explicit consent, the platform records your name, mobile number, email address, enquiry category, preferred venture, and message so an advisor can respond.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="font-display text-2xl text-[#F4F1EA]">2. Purpose &amp; Consent</h2>
              <p>
                Enquiry information is used strictly to address property questions, coordinate requested site visits, or review advisor applications. Consent is captured via an explicit opt-in checkbox prior to submission.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="font-display text-2xl text-[#F4F1EA]">3. Security &amp; Access Boundaries</h2>
              <p>
                Authenticated operational data is protected by Firebase Authentication and strict Firestore security rules. Unauthenticated public forms never expose member PII, internal commission structures, or audit logs.
              </p>
            </section>
          </>
        ) : (
          <>
            <section className="space-y-2">
              <h2 className="font-display text-2xl text-[#F4F1EA]">1. Illustrative Content Notice</h2>
              <p>
                Venture listings, plot dimensions, pricing, and EMI calculations displayed in this demonstration environment are illustrative estimates for workflow evaluation and do not constitute a binding offer, legal advice, or guaranteed return.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="font-display text-2xl text-[#F4F1EA]">2. Verification Before Booking</h2>
              <p>
                Buyers must independently verify official RERA project registration, title deeds, layout approvals, and statutory charges before executing any agreement or transferring funds.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="font-display text-2xl text-[#F4F1EA]">3. Platform Governance</h2>
              <p>
                AJA Real Estate reserves the right to update layout availability, specifications, and documentation templates as verified records are finalized.
              </p>
            </section>
          </>
        )}

        <Button variant="outline" size="sm" onClick={() => onNavigate('HOME')}>
          Return to Homepage
        </Button>
      </div>
    </div>
  );
}

// ============================================================================
// 404 Not Found Page
// ============================================================================

export function NotFoundPage({ onNavigate }: NavHandlers) {
  return (
    <div className="mx-auto flex max-w-[640px] flex-col items-center px-5 py-24 text-center">
      <p className="font-mono text-xs font-semibold tracking-widest text-[#C9A45C] uppercase">
        404 — Route Not Found
      </p>
      <h1 className="mt-3 font-display text-5xl text-[#F4F1EA]">We could not find that page</h1>
      <p className="mt-3 text-sm text-[#A9A69E]">
        The requested link may have moved or is unavailable. Return to the homepage or explore plotted ventures.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button variant="primary" onClick={() => onNavigate('HOME')}>
          Return Home
        </Button>
        <Button variant="outline" onClick={() => onNavigate('VENTURES')}>
          Explore Ventures
        </Button>
      </div>
    </div>
  );
}
