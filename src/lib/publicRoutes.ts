export type PublicPageId =
  | 'HOME'
  | 'ABOUT'
  | 'COMPANY_PROFILE'
  | 'LEADERSHIP'
  | 'SERVICES'
  | 'VENTURES'
  | 'PROPERTIES'
  | 'PROPERTY_DETAIL'
  | 'COMPARE'
  | 'EMI'
  | 'CONTACT'
  | 'CONFIRMATION'
  | 'PRIVACY'
  | 'TERMS'
  | 'NOT_FOUND';

export interface PublicRouteMatch {
  page: PublicPageId;
  plotId?: string;
  search?: string;
}

export interface RouteSeoMeta {
  title: string;
  description: string;
  path: string;
  breadcrumbLabel: string;
}

export const PUBLIC_ROUTE_PATHS: Record<Exclude<PublicPageId, 'PROPERTY_DETAIL' | 'NOT_FOUND'>, string> = {
  HOME: '#/',
  ABOUT: '#/about',
  COMPANY_PROFILE: '#/company-profile',
  LEADERSHIP: '#/leadership',
  SERVICES: '#/services',
  VENTURES: '#/ventures',
  PROPERTIES: '#/properties',
  COMPARE: '#/compare',
  EMI: '#/emi-planner',
  CONTACT: '#/contact',
  CONFIRMATION: '#/enquiry-confirmation',
  PRIVACY: '#/privacy-policy',
  TERMS: '#/terms',
};

export function parsePublicHash(hashRaw: string): PublicRouteMatch {
  const fullHash = (hashRaw || '').trim();
  const qIdx = fullHash.indexOf('?');
  const hash = qIdx >= 0 ? fullHash.slice(0, qIdx) : fullHash;
  const search = qIdx >= 0 ? fullHash.slice(qIdx + 1) : undefined;
  const withSearch = (match: PublicRouteMatch): PublicRouteMatch =>
    search !== undefined ? { ...match, search } : match;

  if (!hash || hash === '#' || hash === '#/' || hash === '#top' || hash === '#masterplan' || hash === '#commission' || hash === '#hierarchy') {
    return withSearch({ page: 'HOME' });
  }
  // Preserve legacy #financing anchor compatibility
  if (hash === '#financing' || hash === '#/emi-planner') {
    return withSearch({ page: 'EMI' });
  }
  if (hash === '#ventures' || hash === '#/ventures') return withSearch({ page: 'VENTURES' });
  if (hash === '#contact' || hash === '#/contact') return withSearch({ page: 'CONTACT' });
  if (hash === '#/about') return withSearch({ page: 'ABOUT' });
  if (hash === '#/company-profile') return withSearch({ page: 'COMPANY_PROFILE' });
  if (hash === '#/leadership') return withSearch({ page: 'LEADERSHIP' });
  if (hash === '#/services') return withSearch({ page: 'SERVICES' });
  if (hash === '#/properties') return withSearch({ page: 'PROPERTIES' });
  if (hash === '#/compare') return withSearch({ page: 'COMPARE' });
  if (hash === '#/enquiry-confirmation') return withSearch({ page: 'CONFIRMATION' });
  if (hash === '#/privacy-policy') return withSearch({ page: 'PRIVACY' });
  if (hash === '#/terms') return withSearch({ page: 'TERMS' });

  const propMatch = hash.match(/^#\/properties\/([a-zA-Z0-9_-]+)$/);
  if (propMatch) {
    return withSearch({ page: 'PROPERTY_DETAIL', plotId: propMatch[1] });
  }

  return withSearch({ page: 'NOT_FOUND' });
}

export const PUBLIC_SEO_MAP: Record<PublicPageId, RouteSeoMeta> = {
  HOME: {
    title: 'AJA Real Estate — Plotted Ventures & 3D Masterplan',
    description: 'Explore plotted real estate ventures in interactive 3D, estimate monthly EMI payments, and submit verified buyer enquiries with AJA Real Estate.',
    path: '/',
    breadcrumbLabel: 'Home',
  },
  ABOUT: {
    title: 'About Us — AJA Real Estate',
    description: 'Learn about AJA Real Estate’s vision, mission, core values, customer commitment, and transparent approach to plotted developments.',
    path: '/#/about',
    breadcrumbLabel: 'About Us',
  },
  COMPANY_PROFILE: {
    title: 'Company Profile — AJA Real Estate',
    description: 'Overview of AJA Real Estate’s organizational structure, management philosophy, and regulatory compliance commitment.',
    path: '/#/company-profile',
    breadcrumbLabel: 'Company Profile',
  },
  LEADERSHIP: {
    title: 'Leadership — AJA Real Estate',
    description: 'Meet the governance and management structure guiding AJA Real Estate operations across Andhra Pradesh.',
    path: '/#/leadership',
    breadcrumbLabel: 'Leadership',
  },
  SERVICES: {
    title: 'Our Services — AJA Real Estate',
    description: 'Review active and planned real estate services including residential open plots, 3D venture showcases, EMI planning, and buyer support.',
    path: '/#/services',
    breadcrumbLabel: 'Services',
  },
  VENTURES: {
    title: 'Featured Ventures — AJA Real Estate',
    description: 'Browse registered real estate ventures, layout highlights, district locations, and available plot summaries from AJA Real Estate.',
    path: '/#/ventures',
    breadcrumbLabel: 'Ventures',
  },
  PROPERTIES: {
    title: 'Property Listings — AJA Real Estate',
    description: 'Filter residential plot listings by venture, facing, status, and dimensions using live public-safe inventory projections.',
    path: '/#/properties',
    breadcrumbLabel: 'Properties',
  },
  PROPERTY_DETAIL: {
    title: 'Plot Details — AJA Real Estate',
    description: 'Inspect plot dimensions, orientation, corner indicator, and illustrative estimate before scheduling a guided site visit.',
    path: '/#/properties',
    breadcrumbLabel: 'Plot Details',
  },
  COMPARE: {
    title: 'Compare Properties — AJA Real Estate',
    description: 'Compare up to four residential plots side by side using public-safe dimensions, pricing, location, and availability details.',
    path: '/#/compare',
    breadcrumbLabel: 'Compare Properties',
  },
  EMI: {
    title: 'Plot Financing & EMI Planner — AJA Real Estate',
    description: 'Calculate illustrative down payment equity, monthly EMI, and annualized amortization schedules before booking a plot.',
    path: '/#/emi-planner',
    breadcrumbLabel: 'EMI Planner',
  },
  CONTACT: {
    title: 'Contact Us & Enquiry — AJA Real Estate',
    description: 'Schedule a site visit, request plot information, or apply to connect with the AJA Real Estate advisory desk.',
    path: '/#/contact',
    breadcrumbLabel: 'Contact Us',
  },
  CONFIRMATION: {
    title: 'Enquiry Confirmed — AJA Real Estate',
    description: 'Your AJA Real Estate enquiry reference has been recorded with next steps for our advisory team.',
    path: '/#/enquiry-confirmation',
    breadcrumbLabel: 'Enquiry Confirmation',
  },
  PRIVACY: {
    title: 'Privacy Policy — AJA Real Estate',
    description: 'Review AJA Real Estate’s data collection, consent, retention, and privacy principles (draft pending legal review).',
    path: '/#/privacy-policy',
    breadcrumbLabel: 'Privacy Policy',
  },
  TERMS: {
    title: 'Terms & Conditions — AJA Real Estate',
    description: 'Read usage terms, illustrative data notices, and regulatory disclosures for AJA Real Estate’s platform.',
    path: '/#/terms',
    breadcrumbLabel: 'Terms & Conditions',
  },
  NOT_FOUND: {
    title: 'Page Not Found — AJA Real Estate',
    description: 'The requested page could not be found. Return to the AJA Real Estate homepage or explore plotted ventures.',
    path: '/#/404',
    breadcrumbLabel: 'Not Found',
  },
};
