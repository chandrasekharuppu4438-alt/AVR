import {
  AuditLog,
  Booking,
  CommissionEntry,
  Lead,
  Member,
  Payment,
  Plot,
  UserRole,
  Venture,
} from '../../types/aja';
import {
  ExecutiveBiSnapshot,
  GovernanceAuditSummary,
  LegalComplianceRecord,
  VentureBiMetricRow,
} from '../../types/governance';
import { sanitizeCsvCell } from '../hierarchy/networkPerformanceService';

/**
 * Deterministic cross-domain Executive BI synthesis from live workspace records.
 * Zero fabricated projections or mock KPI multipliers.
 */
export function buildExecutiveBiSnapshot(params: {
  role: UserRole;
  ventures: Venture[];
  plots: Plot[];
  leads: Lead[];
  bookings: Booking[];
  payments: Payment[];
  commissions: CommissionEntry[];
  members: Member[];
  legalRecords: LegalComplianceRecord[];
}): ExecutiveBiSnapshot {
  const { ventures, plots, leads, bookings, payments, commissions, members, legalRecords } = params;

  const activeBookings = bookings.filter((b) => b.status !== 'CANCELLED');
  const verifiedPayments = payments.filter((p) => p.status === 'VERIFIED');
  const verifiedByBooking = new Map<string, number>();
  for (const p of verifiedPayments) {
    verifiedByBooking.set(p.bookingId, (verifiedByBooking.get(p.bookingId) ?? 0) + p.amount);
  }

  const ventureRows: VentureBiMetricRow[] = ventures.map((v) => {
    const vPlots = plots.filter((p) => p.ventureId === v.id);
    const availablePlots = vPlots.filter((p) => p.status === 'AVAILABLE').length;
    const reservedPlots = vPlots.filter((p) => p.status === 'RESERVED').length;
    const soldPlots = vPlots.filter((p) => p.status === 'SOLD').length;
    const sellThroughPercent =
      vPlots.length > 0 ? Math.round(((soldPlots + reservedPlots) / vPlots.length) * 100) : 0;

    const vBookings = activeBookings.filter((b) => b.ventureId === v.id);
    const vBookingIds = new Set(vBookings.map((b) => b.bookingId));
    const agreementValueInr = vBookings.reduce((s, b) => s + b.agreementAmount, 0);
    const verifiedCollectedInr = vBookings.reduce(
      (s, b) => s + Math.max(b.collectedAmount, verifiedByBooking.get(b.bookingId) ?? 0),
      0
    );
    const collectionEfficiencyPercent =
      agreementValueInr > 0 ? Math.min(100, Math.round((verifiedCollectedInr / agreementValueInr) * 100)) : 0;

    const commissionLiabilityInr = commissions
      .filter((c) => vBookingIds.has(c.bookingId) && c.status !== 'REVERSED' && c.rank !== 'CC')
      .reduce((s, c) => s + c.commissionAmount, 0);

    return {
      ventureId: v.id,
      ventureCode: v.ventureCode,
      ventureName: v.name,
      district: v.district,
      reraNumber: v.reraNumber,
      totalPlots: vPlots.length,
      availablePlots,
      reservedPlots,
      soldPlots,
      sellThroughPercent,
      bookingsCount: vBookings.length,
      agreementValueInr,
      verifiedCollectedInr,
      collectionEfficiencyPercent,
      commissionLiabilityInr,
    };
  });

  const soldPlots = plots.filter((p) => p.status === 'SOLD').length;
  const reservedPlots = plots.filter((p) => p.status === 'RESERVED').length;
  const availablePlots = plots.filter((p) => p.status === 'AVAILABLE').length;
  const convertedLeads = leads.filter((l) => l.status === 'CONVERTED').length;
  const leadConversionPercent =
    leads.length > 0 ? Math.round((convertedLeads / leads.length) * 100) : 0;

  const totalAgreementValueInr = ventureRows.reduce((s, r) => s + r.agreementValueInr, 0);
  const totalVerifiedCollectionsInr = ventureRows.reduce((s, r) => s + r.verifiedCollectedInr, 0);
  const collectionRatioPercent =
    totalAgreementValueInr > 0
      ? Math.min(100, Math.round((totalVerifiedCollectionsInr / totalAgreementValueInr) * 100))
      : 0;

  const totalCommissionLiabilityInr = commissions
    .filter((c) => c.status !== 'REVERSED' && c.rank !== 'CC')
    .reduce((s, c) => s + c.commissionAmount, 0);

  const activeVerifiedAgents = members.filter(
    (m) => m.accountStatus === 'ACTIVE' && m.kycStatus === 'VERIFIED' && m.rank !== 'CC'
  ).length;
  const kycVerifiedPercent =
    members.length > 0
      ? Math.round((members.filter((m) => m.kycStatus === 'VERIFIED').length / members.length) * 100)
      : 0;

  const pendingComplianceGates = legalRecords.filter((r) => r.status !== 'VERIFIED').length;

  return {
    generatedAt: new Date().toISOString(),
    scopeLabel:
      params.role === 'CHAIRMAN' || params.role === 'SENIOR_MANAGEMENT'
        ? 'Enterprise Executive Board View'
        : 'Management Operational BI View',
    totalVentures: ventures.length,
    totalPlots: plots.length,
    soldPlots,
    reservedPlots,
    availablePlots,
    totalLeads: leads.length,
    convertedLeads,
    leadConversionPercent,
    totalBookings: activeBookings.length,
    totalAgreementValueInr,
    totalVerifiedCollectionsInr,
    collectionRatioPercent,
    totalCommissionLiabilityInr,
    activeVerifiedAgents,
    kycVerifiedPercent,
    pendingComplianceGates,
    ventureRows,
  };
}

/**
 * Deterministic lightweight FNV-1a 32-bit hex digest for audit log integrity fingerprinting.
 */
export function computeDeterministicChecksum(payload: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `FNV32-${(hash >>> 0).toString(16).padStart(8, '0').toUpperCase()}`;
}

export function summarizeAuditTrail(auditLogs: AuditLog[]): GovernanceAuditSummary {
  const uniqueActions = new Set(auditLogs.map((a) => a.action)).size;
  const canonical = auditLogs
    .map((a) => `${a.id}|${a.timestamp}|${a.actorRole}|${a.action}|${a.entityRef}`)
    .join('\n');
  return {
    totalEntries: auditLogs.length,
    uniqueActions,
    integrityChecksum: computeDeterministicChecksum(canonical),
    latestTimestamp: auditLogs[0]?.timestamp ?? null,
  };
}

export function buildExecutiveBiCsv(snapshot: ExecutiveBiSnapshot): string {
  const headers = [
    'Venture Code',
    'Venture Name',
    'District',
    'RERA Number',
    'Total Plots',
    'Available',
    'Reserved',
    'Sold',
    'Sell-Through (%)',
    'Bookings',
    'Agreement Value (INR)',
    'Verified Collected (INR)',
    'Collection Efficiency (%)',
    'Commission Liability (INR)',
  ];

  const rows = snapshot.ventureRows.map((r) =>
    [
      r.ventureCode,
      r.ventureName,
      r.district,
      r.reraNumber,
      r.totalPlots,
      r.availablePlots,
      r.reservedPlots,
      r.soldPlots,
      r.sellThroughPercent,
      r.bookingsCount,
      r.agreementValueInr,
      r.verifiedCollectedInr,
      r.collectionEfficiencyPercent,
      r.commissionLiabilityInr,
    ]
      .map(sanitizeCsvCell)
      .join(',')
  );

  return [headers.map(sanitizeCsvCell).join(','), ...rows].join('\n');
}

export function buildLegalRegisterCsv(records: LegalComplianceRecord[]): string {
  const headers = [
    'Record Code',
    'Venture / Scope',
    'Category',
    'Reference Number',
    'Authority',
    'Status',
    'Statutory Cert Claimed',
    'Last Reviewed By',
    'Last Reviewed At',
    'Notes',
  ];

  const rows = records.map((r) =>
    [
      r.recordCode,
      r.ventureName,
      r.category,
      r.referenceNumber,
      r.authority,
      r.status,
      r.statutoryCertificateClaimed ? 'YES' : 'NO',
      r.lastReviewedBy,
      r.lastReviewedAt,
      r.notes,
    ]
      .map(sanitizeCsvCell)
      .join(',')
  );

  return [headers.map(sanitizeCsvCell).join(','), ...rows].join('\n');
}

export function buildAuditTrailCsv(auditLogs: AuditLog[]): string {
  const headers = ['Timestamp', 'Actor Name', 'Actor Role', 'Action', 'Entity Ref', 'Details'];
  const rows = auditLogs.map((a) =>
    [a.timestamp, a.actorName, a.actorRole, a.action, a.entityRef, a.details]
      .map(sanitizeCsvCell)
      .join(',')
  );
  return [headers.map(sanitizeCsvCell).join(','), ...rows].join('\n');
}
