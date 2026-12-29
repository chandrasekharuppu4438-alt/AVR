import type { UserRole } from '../../types/aja';
import type {
  FinanceActionResult,
  GstSupplyType,
  PaiseAmount,
  TaxApplicabilityStatus,
  TaxDeductionRecord,
  TaxRuleConfig,
} from '../../types/finance';
import { getFinanceCapabilities } from './financePermissions';
import {
  assertSafeIntegerPaise,
  floorBpsOfPaise,
  getCurrentIndianFinancialYear,
} from './moneyMath';

/**
 * Chapter 8.6 — Configurable Tax, TDS and GST Management Service
 *
 * Strict Regulatory & Accounting Safeguards:
 * 1. NEVER hardcode a universal statutory tax percentage — rates live in versioned `TaxRuleConfig`.
 * 2. Default baseline config starts with `isOfficialCaApproved: false` (DEC-03 pending CA sign-off)
 *    so deductions are transparently flagged as `isEstimate: true` until authorized CA confirmation.
 * 3. NEVER assume GST registration (`gstRegistered: false` by default).
 * 4. NEVER invent GSTIN, PAN, challan numbers, or issue statutory tax invoices (`statutoryInvoiceIssued: false`).
 * 5. All tax math uses deterministic integer paise floor arithmetic.
 */

export function createDefaultTaxRuleConfig(workspaceId: string): TaxRuleConfig {
  return {
    id: 'taxcfg_v1_default',
    version: 'TAX-CFG-v1.0-ESTIMATE',
    workspaceId,
    effectiveFrom: '2026-04-01',
    tdsApplicable: true,
    tdsSectionRef: 'Pending CA Confirmation (e.g., Sec 194H reference)',
    tdsRateBps: 500, // Configurable provisional estimate (5.00% = 500 bps) per DEC-03
    tdsThresholdAnnualPaise: 1500000, // ₹15,000.00 configurable threshold
    gstRegistered: false, // NEVER assume GST registration
    gstSupplyType: 'NOT_APPLICABLE',
    gstTotalRateBps: 0,
    cgstRateBps: 0,
    sgstRateBps: 0,
    igstRateBps: 0,
    isOfficialCaApproved: false,
    caConfirmationNote:
      'DEC-03 OPEN: Provisional estimate only. Tax rates, TDS threshold, and GST registration status require Chartered Accountant confirmation before statutory filing.',
    companyGstinConfigured: null,
    updatedByActorId: 'SYSTEM_DEFAULT',
    updatedByActorName: 'System Governance Baseline',
    updatedAt: '2026-04-01T00:00:00.000Z',
  };
}

export interface UpdateTaxRuleConfigInput {
  workspaceId: string;
  previousConfig: TaxRuleConfig;
  tdsApplicable: boolean;
  tdsSectionRef: string;
  tdsRateBps: number;
  tdsThresholdAnnualPaise: PaiseAmount;
  gstRegistered: boolean;
  gstSupplyType: GstSupplyType;
  gstTotalRateBps: number;
  isOfficialCaApproved: boolean;
  caConfirmationNote: string;
  companyGstinConfigured: string | null;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  existingConfigCount: number;
}

export function createVersionedTaxRuleConfig(
  input: UpdateTaxRuleConfigInput
): FinanceActionResult<TaxRuleConfig> {
  const caps = getFinanceCapabilities(input.actorRole);
  if (!caps.canManageTaxConfig) {
    return {
      ok: false,
      error: `Role ${input.actorRole} is not authorized to modify tax rule configurations.`,
    };
  }

  if (!Number.isSafeInteger(input.tdsRateBps) || input.tdsRateBps < 0 || input.tdsRateBps > 3000) {
    return { ok: false, error: 'TDS rate must be an integer between 0 and 3000 basis points (0%–30%).' };
  }
  if (!Number.isSafeInteger(input.tdsThresholdAnnualPaise) || input.tdsThresholdAnnualPaise < 0) {
    return { ok: false, error: 'TDS annual threshold must be a non-negative integer paise amount.' };
  }
  if (!Number.isSafeInteger(input.gstTotalRateBps) || input.gstTotalRateBps < 0 || input.gstTotalRateBps > 2800) {
    return { ok: false, error: 'GST rate must be between 0 and 2800 basis points (0%–28%).' };
  }

  if (input.gstRegistered && input.gstSupplyType === 'NOT_APPLICABLE') {
    return {
      ok: false,
      error: 'Select INTRA_STATE_CGST_SGST or INTER_STATE_IGST when GST registration is enabled.',
    };
  }

  // Validate GSTIN format only if explicitly supplied; never fabricate one
  const trimmedGstin = input.companyGstinConfigured?.trim() || null;
  if (trimmedGstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(trimmedGstin)) {
    return {
      ok: false,
      error: 'Provided GSTIN does not match the 15-character Indian GSTIN format. Leave blank if unregistered.',
    };
  }

  if (input.isOfficialCaApproved && !input.caConfirmationNote.trim()) {
    return {
      ok: false,
      error: 'CA confirmation reference note is required to mark a tax configuration as CA-approved.',
    };
  }

  let cgstRateBps = 0;
  let sgstRateBps = 0;
  let igstRateBps = 0;

  if (input.gstRegistered && input.gstTotalRateBps > 0) {
    if (input.gstSupplyType === 'INTRA_STATE_CGST_SGST') {
      cgstRateBps = Math.floor(input.gstTotalRateBps / 2);
      sgstRateBps = input.gstTotalRateBps - cgstRateBps;
    } else if (input.gstSupplyType === 'INTER_STATE_IGST') {
      igstRateBps = input.gstTotalRateBps;
    }
  }

  const nextNum = input.existingConfigCount + 1;
  const now = new Date().toISOString();

  const nextConfig: TaxRuleConfig = {
    id: `taxcfg_v${nextNum}_${Date.now()}`,
    version: `TAX-CFG-v${nextNum}.0-${input.isOfficialCaApproved ? 'APPROVED' : 'ESTIMATE'}`,
    workspaceId: input.workspaceId,
    effectiveFrom: now.slice(0, 10),
    tdsApplicable: input.tdsApplicable,
    tdsSectionRef: input.tdsSectionRef.trim() || 'Configurable TDS Rule',
    tdsRateBps: input.tdsApplicable ? input.tdsRateBps : 0,
    tdsThresholdAnnualPaise: input.tdsThresholdAnnualPaise,
    gstRegistered: input.gstRegistered,
    gstSupplyType: input.gstRegistered ? input.gstSupplyType : 'NOT_APPLICABLE',
    gstTotalRateBps: input.gstRegistered ? input.gstTotalRateBps : 0,
    cgstRateBps,
    sgstRateBps,
    igstRateBps,
    isOfficialCaApproved: input.isOfficialCaApproved,
    caConfirmationNote: input.caConfirmationNote.trim(),
    companyGstinConfigured: input.gstRegistered ? trimmedGstin : null,
    updatedByActorId: input.actorId,
    updatedByActorName: input.actorName,
    updatedAt: now,
  };

  return { ok: true, data: nextConfig };
}

export interface TaxCalculationBreakdown {
  grossCommissionPaise: PaiseAmount;
  tdsStatus: TaxApplicabilityStatus;
  tdsRateBps: number;
  tdsAmountPaise: PaiseAmount;
  gstRegistered: boolean;
  gstSupplyType: GstSupplyType;
  cgstAmountPaise: PaiseAmount;
  sgstAmountPaise: PaiseAmount;
  igstAmountPaise: PaiseAmount;
  totalGstPaise: PaiseAmount;
  netPayablePaise: PaiseAmount;
  isEstimate: boolean;
  taxRuleVersion: string;
}

/**
 * Deterministic integer-paise TDS & GST breakdown using the active versioned `TaxRuleConfig`.
 * Note: GST (if registered) is tracked as separate invoice tax metadata; net payable to agent
 * is `grossCommissionPaise - tdsAmountPaise + totalGstPaise` (or `gross - tds` when unregistered).
 */
export function calculateTaxBreakdownPaise(input: {
  grossCommissionPaise: PaiseAmount;
  taxConfig: TaxRuleConfig;
  priorFyGrossPaidPaise?: PaiseAmount;
}): TaxCalculationBreakdown {
  assertSafeIntegerPaise(input.grossCommissionPaise, 'grossCommissionPaise');
  if (input.grossCommissionPaise < 0) {
    throw new Error('Gross commission cannot be negative for tax calculation.');
  }

  const { taxConfig, grossCommissionPaise } = input;
  const cumulativeFyGross = (input.priorFyGrossPaidPaise ?? 0) + grossCommissionPaise;

  let tdsStatus: TaxApplicabilityStatus = 'EXEMPT';
  let tdsAmountPaise: PaiseAmount = 0;

  if (!taxConfig.tdsApplicable || taxConfig.tdsRateBps === 0) {
    tdsStatus = 'EXEMPT';
    tdsAmountPaise = 0;
  } else if (cumulativeFyGross < taxConfig.tdsThresholdAnnualPaise) {
    tdsStatus = 'EXEMPT';
    tdsAmountPaise = 0;
  } else {
    tdsStatus = taxConfig.isOfficialCaApproved ? 'APPLICABLE' : 'PENDING_CA_CONFIRMATION';
    tdsAmountPaise = floorBpsOfPaise(grossCommissionPaise, taxConfig.tdsRateBps);
  }

  let cgstAmountPaise: PaiseAmount = 0;
  let sgstAmountPaise: PaiseAmount = 0;
  let igstAmountPaise: PaiseAmount = 0;

  if (taxConfig.gstRegistered && taxConfig.gstTotalRateBps > 0) {
    if (taxConfig.gstSupplyType === 'INTRA_STATE_CGST_SGST') {
      cgstAmountPaise = floorBpsOfPaise(grossCommissionPaise, taxConfig.cgstRateBps);
      sgstAmountPaise = floorBpsOfPaise(grossCommissionPaise, taxConfig.sgstRateBps);
    } else if (taxConfig.gstSupplyType === 'INTER_STATE_IGST') {
      igstAmountPaise = floorBpsOfPaise(grossCommissionPaise, taxConfig.igstRateBps);
    }
  }

  const totalGstPaise = cgstAmountPaise + sgstAmountPaise + igstAmountPaise;
  const netPayablePaise = grossCommissionPaise - tdsAmountPaise + totalGstPaise;

  return {
    grossCommissionPaise,
    tdsStatus,
    tdsRateBps: tdsAmountPaise > 0 ? taxConfig.tdsRateBps : 0,
    tdsAmountPaise,
    gstRegistered: taxConfig.gstRegistered,
    gstSupplyType: taxConfig.gstRegistered ? taxConfig.gstSupplyType : 'NOT_APPLICABLE',
    cgstAmountPaise,
    sgstAmountPaise,
    igstAmountPaise,
    totalGstPaise,
    netPayablePaise,
    isEstimate: !taxConfig.isOfficialCaApproved,
    taxRuleVersion: taxConfig.version,
  };
}

export function createTaxDeductionRecord(input: {
  workspaceId: string;
  settlementId: string;
  payoutId?: string;
  memberId: string;
  memberName: string;
  grossCommissionPaise: PaiseAmount;
  taxConfig: TaxRuleConfig;
  priorFyGrossPaidPaise?: PaiseAmount;
  existingRecordCount: number;
  panProvidedStatus?: 'NOT_PROVIDED' | 'MASKED_VERIFIED';
}): TaxDeductionRecord {
  const breakdown = calculateTaxBreakdownPaise({
    grossCommissionPaise: input.grossCommissionPaise,
    taxConfig: input.taxConfig,
    priorFyGrossPaidPaise: input.priorFyGrossPaidPaise,
  });

  const now = new Date().toISOString();
  const seq = input.existingRecordCount + 1;

  return {
    id: `taxrec_${Date.now()}_${seq}`,
    taxRecordRef: `TAX-${new Date().getFullYear()}-${String(seq).padStart(4, '0')}`,
    workspaceId: input.workspaceId,
    settlementId: input.settlementId,
    payoutId: input.payoutId,
    memberId: input.memberId,
    memberName: input.memberName,
    financialYear: getCurrentIndianFinancialYear(),
    taxRuleVersion: breakdown.taxRuleVersion,
    tdsStatus: breakdown.tdsStatus,
    tdsSectionRef: input.taxConfig.tdsSectionRef,
    tdsRateBps: breakdown.tdsRateBps,
    grossCommissionPaise: breakdown.grossCommissionPaise,
    tdsAmountPaise: breakdown.tdsAmountPaise,
    gstRegistered: breakdown.gstRegistered,
    gstSupplyType: breakdown.gstSupplyType,
    cgstAmountPaise: breakdown.cgstAmountPaise,
    sgstAmountPaise: breakdown.sgstAmountPaise,
    igstAmountPaise: breakdown.igstAmountPaise,
    totalGstPaise: breakdown.totalGstPaise,
    netPayablePaise: breakdown.netPayablePaise,
    isEstimate: breakdown.isEstimate,
    statutoryInvoiceIssued: false,
    panProvidedStatus: input.panProvidedStatus ?? 'NOT_PROVIDED',
    createdAt: now,
    updatedAt: now,
  };
}

export function updateTaxFilingMetadata(input: {
  record: TaxDeductionRecord;
  challanRef?: string;
  certificateRef?: string;
  correctionNotes?: string;
  actorRole: UserRole;
}): FinanceActionResult<TaxDeductionRecord> {
  const caps = getFinanceCapabilities(input.actorRole);
  if (!caps.canManageTaxConfig) {
    return { ok: false, error: `Role ${input.actorRole} cannot update TDS challan/certificate metadata.` };
  }
  return {
    ok: true,
    data: {
      ...input.record,
      challanRef: input.challanRef?.trim() || input.record.challanRef,
      certificateRef: input.certificateRef?.trim() || input.record.certificateRef,
      correctionNotes: input.correctionNotes?.trim() || input.record.correctionNotes,
      updatedAt: new Date().toISOString(),
    },
  };
}
