export type CadreRank =
  | 'MM'
  | 'SMM'
  | 'DGM'
  | 'GM'
  | 'CGM'
  | 'DED'
  | 'ED'
  | 'SRED'
  | 'CC';

export type UserRole =
  | 'CHAIRMAN'
  | 'SENIOR_MANAGEMENT'
  | 'MANAGER'
  | 'AGENT'
  | 'CUSTOMER';

export type PlotStatus = 'AVAILABLE' | 'RESERVED' | 'SOLD' | 'BLOCKED';

export type CommissionRateColumn = 2000 | 1800 | 1500 | 1200 | 1000;

export interface CadreConfig {
  rank: CadreRank;
  title: string;
  cumulativePercent: number;
  promotionTarget: string;
  isCommissionEligible: boolean;
  level: number;
}

export interface Venture {
  id: string;
  ventureCode: string;
  name: string;
  location: string;
  district: string;
  state: string;
  reraNumber: string;
  developer: string;
  totalAcres: number;
  totalPlots: number;
  defaultRateColumn: CommissionRateColumn;
  pricePerSqYd: number;
  launchDate: string;
  status: 'ACTIVE' | 'PRE_LAUNCH' | 'COMPLETED';
  tagline: string;
  description: string;
  highlights: string[];
  accentTint: string;
}

export interface Plot {
  id: string;
  plotNumber: string;
  ventureId: string;
  row: number;
  col: number;
  widthFt: number;
  lengthFt: number;
  areaSqYd: number;
  facing: 'East' | 'West' | 'North' | 'South' | 'North-East' | 'Corner';
  pricePerSqYd: number;
  commissionRateColumn: CommissionRateColumn;
  totalPrice: number;
  status: PlotStatus;
  isCorner: boolean;
  reservedByMemberId?: string;
  customerName?: string;
  bookingId?: string;
}

export interface Member {
  id: string;
  memberId: string;
  name: string;
  email: string;
  mobile: string;
  role: UserRole;
  rank: CadreRank;
  parentMemberId: string | null;
  sponsorId: string | null;
  kycStatus: 'VERIFIED' | 'PENDING' | 'REJECTED';
  accountStatus: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
  joiningDate: string;
  city: string;
  directPlotsSold: number;
  teamSalesValue: number;
  personalSalesValue: number;
  bankMasked: string;
  walletAvailable: number;
  walletPending: number;
  walletReserved: number;
}

export interface Lead {
  id: string;
  leadId: string;
  customerName: string;
  mobile: string;
  email: string;
  ventureId: string;
  plotNumber?: string;
  budget: number;
  source: 'WEBSITE' | '3D_MASTERPLAN' | 'REFERRAL' | 'AGENT_APPLICATION';
  status: 'NEW' | 'CONTACTED' | 'SITE_VISIT' | 'CONVERTED' | 'LOST';
  assignedAgentId: string;
  notes: string;
  createdAt: string;
  nextFollowUp?: string;
}

export interface Booking {
  id: string;
  bookingId: string;
  ventureId: string;
  plotId: string;
  plotNumber: string;
  customerName: string;
  customerMobile: string;
  agentMemberId: string;
  sponsorChainIds: string[];
  areaSqYd: number;
  rateColumn: CommissionRateColumn;
  agreementAmount: number;
  advanceAmount: number;
  collectedAmount: number;
  status: 'CONFIRMED' | 'PENDING_APPROVAL' | 'CANCELLED';
  bookedAt: string;
}

export interface Payment {
  id: string;
  paymentId: string;
  bookingId: string;
  customerName: string;
  amount: number;
  method: 'BANK_TRANSFER' | 'UPI' | 'CHEQUE' | 'CASH';
  reference: string;
  status: 'PENDING' | 'VERIFIED' | 'REJECTED';
  paidAt: string;
  verifiedBy?: string;
}

export interface CommissionPayoutItem {
  memberId: string;
  memberName: string;
  rank: CadreRank;
  cumulativePercent: number;
  differentialPercent: number;
  perSqYdAmount: number;
  amount: number;
  status: 'ELIGIBLE' | 'SKIPPED_CC' | 'SKIPPED_SAME_OR_LOWER';
  note: string;
}

export interface CommissionCalculationResult {
  poolTotal: number;
  eligiblePool: number;
  collectedRatio: number;
  allocatedPercent: number;
  allocatedAmount: number;
  retainedByCompanyPercent: number;
  retainedByCompanyAmount: number;
  items: CommissionPayoutItem[];
  reconciled: boolean;
}

export interface CommissionEntry {
  id: string;
  commissionId: string;
  bookingId: string;
  paymentId: string;
  recipientMemberId: string;
  recipientName: string;
  rank: CadreRank;
  differentialPercent: number;
  eligiblePoolAmount: number;
  commissionAmount: number;
  status: 'PENDING' | 'APPROVED' | 'REVERSED';
  createdAt: string;
  approvedAt?: string;
}

export interface WalletTransaction {
  id: string;
  transactionId: string;
  memberId: string;
  type: 'COMMISSION_CREDIT' | 'PAYOUT_DEBIT' | 'REVERSAL' | 'RESERVE';
  amount: number;
  referenceId: string;
  balanceAfter: number;
  description: string;
  createdAt: string;
}

export interface PayoutRequest {
  id: string;
  payoutId: string;
  memberId: string;
  memberName: string;
  rank: CadreRank;
  amount: number;
  tdsAmount: number;
  netPayable: number;
  bankMasked: string;
  status: 'REQUESTED' | 'APPROVED' | 'PAID' | 'REJECTED';
  utrReference?: string;
  requestedAt: string;
  processedAt?: string;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: string;
  action: string;
  entityRef: string;
  details: string;
}

export interface ChapterBlueprint {
  chapter: number;
  phase: string;
  title: string;
  objective: string;
  deliverable: string;
  submodules: string[];
  priority: 'Critical' | 'High' | 'Medium';
  status: 'COMPLETE' | 'IN_PROGRESS' | 'PLANNED';
}

export interface SalesTarget {
  id: string;
  memberId: string;
  period: 'MONTHLY' | 'QUARTERLY' | 'ANNUAL';
  label: string;
  targetPlots: number;
  achievedPlots: number;
  targetValue: number;
  achievedValue: number;
}

export interface RewardEntry {
  id: string;
  rewardId: string;
  memberId: string;
  memberName: string;
  rank: CadreRank;
  title: string;
  tier: 'BRONZE' | 'SILVER' | 'GOLD' | 'CHAIRMAN_HONOUR';
  bonusAmount: number;
  periodLabel: string;
  status: 'ELIGIBLE' | 'APPROVED' | 'AWARDED';
  awardedAt?: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  category: 'BOOKING' | 'PAYMENT' | 'COMMISSION' | 'PAYOUT' | 'KYC' | 'PROMOTION' | 'SYSTEM';
  timestamp: string;
  read: boolean;
  refId?: string;
}

export interface CommChannelPrefs {
  emailEnabled: boolean;
  smsEnabled: boolean;
  whatsappConsent: boolean;
  autoReceiptEnabled: boolean;
}

export type AppView = 'PUBLIC' | 'PORTAL';
export type PortalTab =
  | 'overview'
  | 'masterplan'
  | 'ventures'
  | 'inventory'
  | 'project-operations'
  | 'members'
  | 'crm'
  | 'bookings'
  | 'payments'
  | 'commissions'
  | 'wallets'
  | 'hierarchy'
  | 'promotions'
  | 'targets'
  | 'reports'
  | 'discovery-analytics'
  | 'emi'
  | 'requirements'
  | 'architecture'
  | 'design-system'
  | 'notifications'
  | 'compliance-bi'
  | 'security-launch'
  | 'settings'
  | 'audit'
  | 'blueprint';
