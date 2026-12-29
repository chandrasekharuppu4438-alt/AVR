import { PortalTab, UserRole } from '../types/aja';

export interface PublicNavLink {
  label: string;
  href: string;
}

export interface PortalNavDefinition {
  id: PortalTab;
  label: string;
  group: 'Core' | 'Operations' | 'Finance & Network' | 'Governance & Specs';
  allowedRoles: UserRole[];
  roleLabelOverrides?: Partial<Record<UserRole, string>>;
}

export const PUBLIC_NAV_LINKS: PublicNavLink[] = [
  { label: '3D Masterplan', href: '#masterplan' },
  { label: 'Ventures', href: '#ventures' },
  { label: 'Commission', href: '#commission' },
  { label: 'EMI Planner', href: '#financing' },
  { label: 'Contact', href: '#contact' },
];

export const PORTAL_NAV_DEFINITIONS: PortalNavDefinition[] = [
  // Core
  {
    id: 'overview',
    label: 'Overview',
    group: 'Core',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT', 'MANAGER', 'AGENT', 'CUSTOMER'],
    roleLabelOverrides: {
      CHAIRMAN: 'Executive Overview',
      AGENT: 'My Dashboard',
      CUSTOMER: 'My Profile & Home',
    },
  },
  {
    id: 'masterplan',
    label: '3D Masterplan',
    group: 'Core',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT', 'MANAGER', 'AGENT', 'CUSTOMER'],
  },
  {
    id: 'ventures',
    label: 'Ventures',
    group: 'Core',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT', 'MANAGER', 'AGENT', 'CUSTOMER'],
    roleLabelOverrides: {
      AGENT: 'Properties',
      CUSTOMER: 'My Properties',
    },
  },
  {
    id: 'inventory',
    label: 'Plot Inventory',
    group: 'Core',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT', 'MANAGER', 'AGENT', 'CUSTOMER'],
  },
  // Operations
  {
    id: 'project-operations',
    label: 'Project Operations',
    group: 'Operations',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT', 'MANAGER', 'AGENT'],
    roleLabelOverrides: { AGENT: 'Site Operations' },
  },
  {
    id: 'members',
    label: 'Members & KYC',
    group: 'Operations',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT', 'MANAGER'],
  },
  {
    id: 'crm',
    label: 'CRM & Customers',
    group: 'Operations',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT', 'MANAGER', 'AGENT', 'CUSTOMER'],
    roleLabelOverrides: { AGENT: 'My Leads', CUSTOMER: 'My Requests & Visits' },
  },
  {
    id: 'bookings',
    label: 'Bookings',
    group: 'Operations',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT', 'MANAGER', 'AGENT', 'CUSTOMER'],
    roleLabelOverrides: { CUSTOMER: 'My Bookings' },
  },
  {
    id: 'payments',
    label: 'Payments',
    group: 'Operations',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT', 'MANAGER', 'AGENT', 'CUSTOMER'],
    roleLabelOverrides: { CUSTOMER: 'Payment History' },
  },
  // Finance & Network
  {
    id: 'commissions',
    label: 'Commissions',
    group: 'Finance & Network',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT', 'MANAGER', 'AGENT'],
    roleLabelOverrides: { AGENT: 'My Commission' },
  },
  {
    id: 'wallets',
    label: 'Wallets & Payouts',
    group: 'Finance & Network',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT', 'MANAGER', 'AGENT'],
  },
  {
    id: 'hierarchy',
    label: 'Hierarchy Tree',
    group: 'Finance & Network',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT', 'MANAGER', 'AGENT'],
    roleLabelOverrides: { AGENT: 'My Team' },
  },
  {
    id: 'promotions',
    label: 'Promotions',
    group: 'Finance & Network',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT', 'MANAGER', 'AGENT'],
  },
  {
    id: 'targets',
    label: 'Targets & Rewards',
    group: 'Finance & Network',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT', 'MANAGER', 'AGENT'],
    roleLabelOverrides: { AGENT: 'My Performance' },
  },
  {
    id: 'reports',
    label: 'Executive Reports',
    group: 'Finance & Network',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT', 'MANAGER'],
  },
  {
    id: 'discovery-analytics',
    label: 'Discovery Analytics',
    group: 'Finance & Network',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT', 'MANAGER'],
  },
  {
    id: 'emi',
    label: 'EMI Planner',
    group: 'Finance & Network',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT', 'MANAGER', 'AGENT', 'CUSTOMER'],
  },
  {
    id: 'notifications',
    label: 'Notifications',
    group: 'Finance & Network',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT', 'MANAGER', 'AGENT', 'CUSTOMER'],
  },
  // Governance & Specs
  {
    id: 'compliance-bi',
    label: 'Compliance & BI',
    group: 'Governance & Specs',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT', 'MANAGER'],
  },
  {
    id: 'security-launch',
    label: 'Security & Launch',
    group: 'Governance & Specs',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT'],
  },
  {
    id: 'settings',
    label: 'Cadre Settings',
    group: 'Governance & Specs',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT'],
  },
  {
    id: 'audit',
    label: 'Audit Logs',
    group: 'Governance & Specs',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT'],
  },
  {
    id: 'requirements',
    label: 'SRS & Ch.1 Scope',
    group: 'Governance & Specs',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT', 'MANAGER'],
  },
  {
    id: 'architecture',
    label: 'Ch.2 Architecture',
    group: 'Governance & Specs',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT', 'MANAGER'],
  },
  {
    id: 'design-system',
    label: 'Ch.3 Design System',
    group: 'Governance & Specs',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT', 'MANAGER'],
  },
  {
    id: 'blueprint',
    label: '30-Ch Blueprint',
    group: 'Governance & Specs',
    allowedRoles: ['CHAIRMAN', 'SENIOR_MANAGEMENT', 'MANAGER'],
  },
];

export function getAuthorizedNavForRole(role: UserRole): PortalNavDefinition[] {
  return PORTAL_NAV_DEFINITIONS.filter((item) => item.allowedRoles.includes(role));
}

export function getNavLabelForRole(item: PortalNavDefinition, role: UserRole): string {
  return item.roleLabelOverrides?.[role] ?? item.label;
}

export function isTabAllowedForRole(tab: PortalTab, role: UserRole): boolean {
  const def = PORTAL_NAV_DEFINITIONS.find((item) => item.id === tab);
  return def ? def.allowedRoles.includes(role) : false;
}
