import { CommissionLedgerEntry } from '../commission/commissionTypes.js';
import {
  SettlementBatchRecord,
  SettlementExclusion,
  SettlementReconciliationReport,
} from './settlementTypes.js';

export function reconcileSettlementBatch(input: {
  batch: SettlementBatchRecord;
  sourceEntries: Array<CommissionLedgerEntry | null>;
  reversedEntryIds: Set<string>;
  lockedByOtherBatchIds: Set<string>;
  nowMs?: number;
}): SettlementReconciliationReport {
  const excludedEntries: SettlementExclusion[] = [];
  const discrepancies: string[] = [];
  let includedEntries = 0;
  let totalCreditsPaise = 0;
  let totalReversalsPaise = 0;

  input.batch.ledgerEntryIds.forEach((id, idx) => {
    const entry = input.sourceEntries[idx];
    if (!entry) {
      excludedEntries.push({ ledgerEntryId: id, reason: 'Ledger entry not found.' });
      discrepancies.push(`Missing source ledger entry "${id}".`);
      return;
    }
    if (entry.workspaceId !== input.batch.workspaceId) {
      excludedEntries.push({ ledgerEntryId: id, reason: 'Cross-workspace entry.' });
      discrepancies.push(`Cross-workspace entry "${id}".`);
      return;
    }
    if (entry.entryType !== 'COMMISSION_CREDIT') {
      excludedEntries.push({ ledgerEntryId: id, reason: `Invalid entryType "${entry.entryType}".` });
      discrepancies.push(`Non-credit entry "${id}" cannot be settled.`);
      return;
    }
    if (entry.beneficiaryCadre === 'CC') {
      excludedEntries.push({ ledgerEntryId: id, reason: 'Chairman Club (CC) is 0%.' });
      discrepancies.push(`CC entry "${id}" is ineligible.`);
      return;
    }
    if (entry.status === 'REVERSED' || input.reversedEntryIds.has(id)) {
      totalReversalsPaise += Math.abs(entry.commissionAmountPaise);
      excludedEntries.push({ ledgerEntryId: id, reason: 'Entry has been reversed.' });
      discrepancies.push(`Reversed ledger entry "${id}" included in batch.`);
      return;
    }
    if (input.lockedByOtherBatchIds.has(id)) {
      excludedEntries.push({ ledgerEntryId: id, reason: 'Already settled in another batch.' });
      discrepancies.push(`Duplicate settlement lock conflict for "${id}".`);
      return;
    }
    if (!Number.isSafeInteger(entry.commissionAmountPaise) || entry.commissionAmountPaise <= 0) {
      excludedEntries.push({ ledgerEntryId: id, reason: 'Non-positive commission amount.' });
      discrepancies.push(`Invalid amount on "${id}".`);
      return;
    }

    includedEntries += 1;
    totalCreditsPaise += entry.commissionAmountPaise;
  });

  if (totalCreditsPaise !== input.batch.totalGrossAmountPaise) {
    discrepancies.push(
      `Batch total (${input.batch.totalGrossAmountPaise} paise) does not match reconciled credits (${totalCreditsPaise} paise).`
    );
  }

  return {
    batchId: input.batch.batchId,
    workspaceId: input.batch.workspaceId,
    totalSourceEntries: input.batch.ledgerEntryIds.length,
    includedEntries,
    excludedEntries,
    totalCreditsPaise,
    totalReversalsPaise,
    discrepancies,
    finalBatchTotalPaise: totalCreditsPaise,
    passed: discrepancies.length === 0 && includedEntries > 0,
    reconciledAtMs: input.nowMs ?? Date.now(),
  };
}
