export interface Chapter4Submodule {
  code: string;
  title: string;
  status: 'COMPLETE';
  deliverable: string;
}

export interface ConfigurableLeadershipProfile {
  slotId: string;
  roleTitle: string;
  cadreLabel: string;
  displayName: string;
  isVerified: boolean;
  bioPlaceholder: string;
  focusAreas: string[];
}

export interface PublicServiceItem {
  id: string;
  title: string;
  category: string;
  availability: 'OFFERED' | 'PLANNED';
  iconName: 'Map' | 'Landmark' | 'Building2' | 'Handshake' | 'Headphones' | 'FileText' | 'Calculator';
  description: string;
  benefits: string[];
  enquiryCategory: string;
}

export interface ProcessStepItem {
  step: string;
  title: string;
  description: string;
}

export const CHAPTER_4_SUBMODULES: Chapter4Submodule[] = [
  { code: '4.1', title: 'Public Website Architecture', status: 'COMPLETE', deliverable: 'docs/PUBLIC_WEBSITE_ARCHITECTURE.md' },
  { code: '4.2', title: 'Homepage Development', status: 'COMPLETE', deliverable: 'docs/HOMEPAGE_IMPLEMENTATION.md' },
  { code: '4.3', title: 'About Us Page', status: 'COMPLETE', deliverable: 'docs/ABOUT_COMPANY_PROFILE.md' },
  { code: '4.4', title: 'Company Profile & Leadership', status: 'COMPLETE', deliverable: 'docs/LEADERSHIP_PRESENTATION.md' },
  { code: '4.5', title: 'Services & Business Information', status: 'COMPLETE', deliverable: 'docs/SERVICES_INFORMATION_ARCHITECTURE.md' },
  { code: '4.6', title: 'Contact & Enquiry Management', status: 'COMPLETE', deliverable: 'docs/CONTACT_ENQUIRY_WORKFLOW.md' },
  { code: '4.7', title: 'Website Navigation & Footer', status: 'COMPLETE', deliverable: 'docs/PUBLIC_NAVIGATION.md' },
  { code: '4.8', title: 'SEO & Search Engine Optimization', status: 'COMPLETE', deliverable: 'docs/SEO_IMPLEMENTATION.md' },
  { code: '4.9', title: 'Public Website Performance & Testing', status: 'COMPLETE', deliverable: 'docs/PUBLIC_WEBSITE_PERFORMANCE.md' },
];

/**
 * Configurable corporate identity fields.
 * Unknown legal registration numbers, street addresses, or phone lines are
 * intentionally marked as pending confirmation — never fabricated.
 */
export const COMPANY_PUBLIC_PROFILE = {
  legalName: 'AJA Real Estate',
  displayName: 'AJA Real Estate',
  regionLabel: 'Andhra Pradesh, India',
  officeAddressStatus: 'PENDING_VERIFICATION' as const,
  officeAddressDisplay: 'Corporate Office Address — Pending owner confirmation prior to live launch.',
  contactPhoneDisplay: 'Advisory Desk Phone — Pending verification',
  contactEmailDisplay: 'Official Public Email — Pending configuration',
  registrationNote:
    'CIN / GSTIN / corporate RERA brokerage registration numbers will be published here once confirmed by legal counsel (DEC-02).',
  socialLinks: [] as { label: string; href: string }[], // Empty until verified social profiles exist.
  vision:
    'To establish a transparent, technology-led plotted real estate platform where every land asset, plot status, and stakeholder interaction is verifiable and responsibly documented.',
  mission:
    'To deliver clear 3D layout visibility, structured enquiry and booking workflows, and disciplined advisory governance across Andhra Pradesh growth corridors.',
  coreValues: [
    { title: 'Transparency', detail: 'Clear plot inventory visibility, documented pricing tiers, and explicit regulatory disclosures.' },
    { title: 'Accountability', detail: 'Every enquiry, booking, and verified payment carries timestamped audit traceability.' },
    { title: 'Customer Focus', detail: 'Guided site-visit scheduling, upfront EMI estimation, and respectful consent-based communication.' },
    { title: 'Governance', detail: 'Strict separation between sales advisory, deterministic finance rules, and legal compliance review.' },
  ],
  businessPhilosophy:
    'Long-term trust in real estate is built through accurate information, disciplined documentation, and realistic expectations — never exaggerated return promises or informal inventory handling.',
  customerCommitment:
    'Prospective buyers receive honest availability status, clear EMI illustrations clearly marked as estimates, and consent-based follow-up without unsolicited spam.',
  realEstateApproach:
    'We pair spatial 3D masterplan visualization with structured digital records so buyers and advisors evaluate plot orientation, corner access, and dimensions before reserving.',
  milestonesNote:
    'Verified corporate milestones (incorporation date, completed acreage, registered customer counts) will be published here only after supporting documentary confirmation.',
};

/**
 * Configurable leadership slots.
 * No fabricated names, biographies, or photographs are invented.
 */
export const LEADERSHIP_SLOTS: ConfigurableLeadershipProfile[] = [
  {
    slotId: 'chair',
    roleTitle: 'Chairman',
    cadreLabel: 'Chairman Club (CC — Honorary / Governance)',
    displayName: 'To Be Announced (Verified Profile Pending)',
    isVerified: false,
    bioPlaceholder:
      'Official biography, credentials, and approved executive photograph pending business owner confirmation.',
    focusAreas: ['Strategic Vision', 'Governance & Compliance Oversight', 'Land Acquisition Policy'],
  },
  {
    slotId: 'srmgmt-1',
    roleTitle: 'Senior Executive Leadership',
    cadreLabel: 'Senior Management (Sr ED / ED / DED)',
    displayName: 'To Be Announced (Verified Profile Pending)',
    isVerified: false,
    bioPlaceholder:
      'Senior leadership profiles and approved biographies will be published after HR/legal sign-off.',
    focusAreas: ['Venture Operations', 'Sales Enablement', 'Customer Delivery Standards'],
  },
  {
    slotId: 'srmgmt-2',
    roleTitle: 'Operations & Compliance Management',
    cadreLabel: 'Management Desk',
    displayName: 'To Be Announced (Verified Profile Pending)',
    isVerified: false,
    bioPlaceholder:
      'Designated RERA documentation officer and compliance contact details pending DEC-02 confirmation.',
    focusAreas: ['RERA Documentation', 'Audit & Reconciliation', 'Buyer Support'],
  },
];

export const PUBLIC_SERVICES: PublicServiceItem[] = [
  {
    id: 'residential-plots',
    title: 'Residential Open Plots',
    category: 'Property Offerings',
    availability: 'OFFERED',
    iconName: 'Map',
    description: 'Browse plotted venture layouts with interactive 3D orientation, area dimensions, and corner-plot indicators.',
    benefits: ['Live availability indicators', 'Plot facing & dimension review', 'Structured reservation workflow'],
    enquiryCategory: 'Plot Purchase Enquiry',
  },
  {
    id: 'venture-showcase',
    title: 'Venture Layout Showcase',
    category: 'Development Information',
    availability: 'OFFERED',
    iconName: 'Building2',
    description: 'Review venture overview details, location districts, acreage summaries, and RERA reference metadata.',
    benefits: ['Centralized venture catalogue', 'Consistent specification sheets', 'Direct site-visit scheduling'],
    enquiryCategory: 'Site Visit Request',
  },
  {
    id: 'property-sales-assist',
    title: 'Property Sales Assistance',
    category: 'Advisory',
    availability: 'OFFERED',
    iconName: 'Handshake',
    description: 'Connect with our advisory desk for guided plot comparisons, availability checks, and booking documentation steps.',
    benefits: ['Single enquiry reference ID', 'Structured follow-up tracking', 'Zero-pressure consultation'],
    enquiryCategory: 'Plot Purchase Enquiry',
  },
  {
    id: 'emi-planning',
    title: 'Financing & EMI Planning Info',
    category: 'Planning Tools',
    availability: 'OFFERED',
    iconName: 'Calculator',
    description: 'Estimate illustrative monthly installments, down-payment equity, and annualized amortization before reserving.',
    benefits: ['Interactive principal/interest split', 'Printable schedule preview', 'No login required'],
    enquiryCategory: 'EMI / Financing Information',
  },
  {
    id: 'enquiry-assistance',
    title: 'Customer Enquiry & Support',
    category: 'Support',
    availability: 'OFFERED',
    iconName: 'Headphones',
    description: 'Submit enquiries, site-visit preferences, or advisor onboarding interest with consent-based follow-up.',
    benefits: ['Immediate confirmation reference', 'Duplicate-submission protection', 'Privacy-first data handling'],
    enquiryCategory: 'General Support',
  },
  {
    id: 'land-opportunities',
    title: 'Land & Bulk Parcel Advisory',
    category: 'Future Expansion',
    availability: 'PLANNED',
    iconName: 'Landmark',
    description: 'Planned advisory track for larger land parcels and joint-development opportunities (subject to legal onboarding).',
    benefits: ['Structured feasibility intake', 'Compliance-first vetting', 'Scheduled for future rollout'],
    enquiryCategory: 'Land / Partnership Enquiry',
  },
  {
    id: 'digital-docs-vault',
    title: 'Online Document & Registry Vault',
    category: 'Future Expansion',
    availability: 'PLANNED',
    iconName: 'FileText',
    description: 'Planned cloud-backed document portal for verified buyers to download receipts, allotment letters, and layout copies.',
    benefits: ['Signed URL protection', 'Versioned document history', 'Scheduled for Ch. 3+ Cloud Storage rollout'],
    enquiryCategory: 'General Support',
  },
];

export const WHY_CHOOSE_AJA = [
  { title: 'Interactive 3D Plot Clarity', detail: 'Inspect individual plot placement, roads, and corner exposure before requesting a site visit.' },
  { title: 'Verified Inventory Discipline', detail: 'Clear separation between available, reserved, sold, and blocked plots reduces double-booking risk.' },
  { title: 'Upfront EMI Estimation', detail: 'Public calculator helps families plan down payments and installments transparently prior to booking.' },
  { title: 'Structured Governance', detail: 'Documented workflows, audit trails, and explicit legal review gates protect buyer and advisor trust.' },
];

export const BUSINESS_ADVANTAGES = [
  { title: 'Unified Platform Experience', detail: 'Public discovery, enquiries, EMI planning, and role-based operations share one consistent design language.' },
  { title: 'Privacy-First Data Boundaries', detail: 'Public visitors see only approved venture and plot specs — never internal commissions, member PII, or audit logs.' },
  { title: 'Deterministic Financial Rules', detail: 'Calculations follow transparent, auditable rules without opaque AI payout decisions.' },
];

export const PURCHASE_PROCESS_STEPS: ProcessStepItem[] = [
  { step: '01', title: 'Explore Ventures', description: 'Browse venture locations, plot sizes, and live 3D orientation without signing in.' },
  { step: '02', title: 'Plan Your Budget', description: 'Use the interactive EMI planner to estimate comfortable down payment and tenure ranges.' },
  { step: '03', title: 'Submit Enquiry & Visit', description: 'Request a guided site visit or advisory call and receive a unique enquiry reference ID.' },
  { step: '04', title: 'Verify & Reserve', description: 'Review official project documents with legal counsel before completing formal booking and verified remittance.' },
];

export const ENQUIRY_CATEGORIES = [
  'Plot Purchase Enquiry',
  'Site Visit Request',
  'EMI / Financing Information',
  'Advisor / Agent Application',
  'Land / Partnership Enquiry',
  'General Support',
] as const;

export const LEGAL_NOTICES = {
  privacySummary:
    'Template Notice — Pending Indian legal counsel review (DPDP Act 2023 alignment) before live commercial deployment.',
  termsSummary:
    'Template Notice — Demonstration dataset displayed for workflow review. Prices, plot counts, and EMI calculations are illustrative estimates and do not constitute an offer or guarantee of appreciation or regulatory approval.',
};
