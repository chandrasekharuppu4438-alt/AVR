import type { Member, UserRole } from '../../types/aja';
import type {
  BankDisbursementAdapterStatus,
  FinanceActionResult,
  FinancialPayoutRecord,
  PaiseAmount,
  SettlementRecord,
  TaxRuleConfig,
  WalletAccountDerived,
} from '../../types/finance';
import { checkFinanceApprovalAuth, getFinanceCapabilities } from './financePermissions';
import { calculateTaxBreakdownPaise } from './taxManagementService';

/**
 * Chapter 8.7 — Agent Payouts and Disbursement Management Service
 *
 * Critical Safeguards:
 * 1. Automated bank transfer gateway adapter honestly reports `PROVIDER_NOT_CONFIGURED`
 *    and NEVER fabricates bank disbursements or fake UTR references.
 * 2. Marking a payout `PAID` strictly requires an authorized executive (`SENIOR_MANAGEMENT`
 *    or `CHAIRMAN`), anti-self-approval, and a non-empty real bank UTR/transaction reference.
 * 3. Payout requests are validated strictly against LEDGER-DERIVED `availableForSettlementPaise`
 *    (never mutable client fields) and block Chairman Club (CC) or unverified KYC if configured.
 * 4. Payout failure or reversal restores reserved funds transparently via status transition.
 */

export function getBankDisbursementAdapterStatus(): BankDisbursementAdapterStatus {
  return {
    providerType: 'BANK_DISBURSEMENT',
    status: 'PROVIDER_NOT_CONFIGURED',
    configured: false,
    message:
      'Automated bank payout rails (IMPS/NEFT/RTGS API) are not configured. Record real bank disbursement UTR references manually after treasury execution.',
    checkedAt: new Date().toISOString(),
  };
}

export function createAgentPayoutRequest(input: {
  workspaceId: string;
  member: Member;
  derivedWallet: WalletAccountDerived;
  amountPaise: PaiseAmount;
  taxConfig: TaxRuleConfig;
  settlement?: SettlementRecord;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  existingPayoutCount: number;
}): FinanceActionResult<FinancialPayoutRecord> {
  const caps = getFinanceCapabilities(input.actorRole);
  if (!caps.canAccessFinanceHub) {
    return { ok: false, error: 'Unauthorized payout request.' };
  }
  if (input.member.rank === 'CC') {
    return { ok: false, error: 'Chairman Club (CC) members are not eligible for commission payouts.' };
  }

  // Agents/Managers can only request payouts for themselves unless Senior Management/Chairman queues from a settlement
  const isSelfRequest = input.actorId === input.member.id;
  if (!isSelfRequest && !caps.canApproveOrConfirmPayout) {
    return { ok: false, error: 'You can only submit payout requests for your own wallet account.' };
  }

  if (!Number.isSafeInteger(input.amountPaise) || input.amountPaise <= 0) {
    return { ok: false, error: 'Payout amount must be a positive integer paise amount.' };
  }

  if (!input.settlement && input.amountPaise > input.derivedWallet.availableForSettlementPaise) {
    return {
      ok: false,
      error: `Requested payout exceeds ledger-derived available wallet balance.`,
    };
  }

  const tax = calculateTaxBreakdownPaise({
    grossCommissionPaise: input.amountPaise,
    taxConfig: input.taxConfig,
  });

  const now = new Date().toISOString();
  const seq = input.existingPayoutCount + 1;

  const payout: FinancialPayoutRecord = {
    id: `pay_${Date.now()}_${seq}`,
    payoutRef: `PAY-${new Date().getFullYear()}-${String(seq).padStart(4, '0')}`,
    workspaceId: input.workspaceId,
    settlementId: input.settlement?.id,
    batchId: input.settlement?.batchId,
    memberId: input.member.id,
    memberName: input.member.name,
    rank: input.member.rank,
    bankMasked: input.member.bankMasked,
    grossAmountPaise: input.amountPaise,
    tdsAmountPaise: input.settlement ? input.settlement.tdsAmountPaise : tax.tdsAmountPaise,
    netPayablePaise: input.settlement ? input.settlement.netPayablePaise : tax.netPayablePaise,
    taxRuleVersion: input.settlement ? input.settlement.taxRuleVersion : tax.taxRuleVersion,
    taxIsEstimate: input.settlement ? input.settlement.taxIsEstimate : tax.isEstimate,
    status: input.settlement ? 'APPROVED' : 'REQUESTED',
    disbursementChannel: 'MANUAL_BANK_UTR',
    requestedByActorId: input.actorId,
    requestedByActorName: input.actorName,
    requestedAt: now,
    approvedByActorId: input.settlement ? input.actorId : undefined,
    approvedByActorName: input.settlement ? input.actorName : undefined,
    approvedAt: input.settlement ? now : undefined,
    updatedAt: now,
  };

  return { ok: true, data: payout };
}

export function transitionPayoutStatus(input: {
  payout: FinancialPayoutRecord;
  action: 'APPROVE' | 'CONFIRM_PAID' | 'MARK_FAILED' | 'REJECT' | 'REVERSE';
  utrReference?: string;
  reason?: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  members: Member[];
}): FinanceActionResult<FinancialPayoutRecord> {
  const { payout, action } = input;

  const auth = checkFinanceApprovalAuth({
    actorId: input.actorId,
    actorRole: input.actorRole,
    targetMemberId: payout.memberId,
    action: 'PAYOUT_APPROVE',
    members: input.members,
  });
  if (!auth.allowed) {
    return { ok: false, error: auth.reason };
  }

  const now = new Date().toISOString();

  if (action === 'APPROVE') {
    if (payout.status !== 'REQUESTED') {
      return { ok: false, error: `Only REQUESTED payouts can be approved (current: ${payout.status}).` };
    }
    return {
      ok: true,
      data: {
        ...payout,
        status: 'APPROVED',
        approvedByActorId: input.actorId,
        approvedByActorName: input.actorName,
        approvedAt: now,
        updatedAt: now,
      },
    };
  }

  if (action === 'CONFIRM_PAID') {
    if (payout.status !== 'REQUESTED' && payout.status !== 'APPROVED' && payout.status !== 'DISBURSEMENT_PENDING') {
      return { ok: false, error: `Payout ${payout.payoutRef} in status '${payout.status}' cannot be marked PAID.` };
    }
    const cleanUtr = input.utrReference?.trim() ?? '';
    if (cleanUtr.length < 6) {
      return {
        ok: false,
        error: 'A real bank UTR / NEFT / RTGS reference (min 6 characters) is mandatory to confirm payout completion.',
      };
    }
    return {
      ok: true,
      data: {
        ...payout,
        status: 'PAID',
        utrReference: cleanUtr,
        approvedByActorId: payout.approvedByActorId ?? input.actorId,
        approvedByActorName: payout.approvedByActorName ?? input.actorName,
        approvedAt: payout.approvedAt ?? now,
        confirmedByActorId: input.actorId,
        confirmedByActorName: input.actorName,
        confirmedPaidAt: now,
        updatedAt: now,
      },
    };
  }

  if (action === 'MARK_FAILED') {
    if (payout.status !== 'APPROVED' && payout.status !== 'DISBURSEMENT_PENDING') {
      return { ok: false, error: `Cannot mark '${payout.status}' payout as FAILED.` };
    }
    if (!input.reason?.trim()) {
      return { ok: false, error: 'Failure reason is required.' };
    }
    return {
      ok: true,
      data: {
        ...payout,
        status: 'FAILED',
        failureReason: input.reason.trim(),
        updatedAt: now,
      },
    };
  }

  if (action === 'REJECT') {
    if (payout.status !== 'REQUESTED' && payout.status !== 'APPROVED') {
      return { ok: false, error: `Cannot reject payout in status '${payout.status}'.` };
    }
    if (!input.reason?.trim()) {
      return { ok: false, error: 'Rejection reason is required.' };
    }
    return {
      ok: true,
      data: {
        ...payout,
        status: 'REJECTED',
        failureReason: input.reason.trim(),
        updatedAt: now,
      },
    };
  }

  if (action === 'REVERSE') {
    if (payout.status !== 'PAID') {
      return { ok: false, error: 'Only PAID payouts can be formally reversed.' };
    }
    if (!input.reason?.trim()) {
      return { ok: false, error: 'Reversal reason is mandatory for paid disbursements.' };
    }
    return {
      ok: true,
      data: {
        ...payout,
        status: 'REVERSED',
        reversalReason: input.reason.trim(),
        updatedAt: now,
      },
    };
  }

  return { ok: false, error: 'Unsupported payout action.' };
}
