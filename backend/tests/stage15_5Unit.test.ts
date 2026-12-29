import assert from 'node:assert/strict';
import test from 'node:test';
import { CommissionLedgerEntry } from '../src/commission/commissionTypes.js';
import {
  validateCreatePayoutPayload,
  validatePayoutId,
  validatePayoutReasonPayload,
  validateRecordReferencePayload,
} from '../src/payout/payoutSchemas.js';
import { reconcileSettlementBatch } from '../src/settlement/settlementReconciliationService.js';
import {
  validateBatchId,
  validateBatchReasonPayload,
  validateCreateBatchPayload,
} from '../src/settlement/settlementSchemas.js';
import { SettlementBatchRecord } from '../src/settlement/settlementTypes.js';

const SAMPLE_LEDGER: CommissionLedgerEntry = {
  ledgerEntryId: 'led_1',
  workspaceId: 'ws_aja_org',
  bookingId: 'BK_1',
  paymentId: 'PAY_1',
  sourceCollectionEventId: 'PAY_1',
  beneficiaryUid: 'uid_agent',
  beneficiaryMemberId: 'MEM_AGENT',
  beneficiaryRole: 'AGENT',
  beneficiaryCadre: 'MM',
  commissionRateColumn: 1000,
  commissionRatePerSqYd: 1000,
  plotAreaSqYd: 100,
  applicableBaseAmountPaise: 10_000_000,
  cumulativeEntitlement: 50,
  previousEligibleEntitlement: 0,
  differentialPercentage: 50,
  commissionAmountPaise: 5_000_000,
  entryType: 'COMMISSION_CREDIT',
  status: 'APPROVED',
  calculationVersion: 'AJA-DIFF-PAISE-v8.2-BACKEND',
  calculationReference: 'CALC-BK_1-PAY_1',
  createdAt: 1,
  createdBy: 'uid_chair',
  correlationId: 'corr_1',
  schemaVersion: '1.0.0',
};

const SAMPLE_BATCH: SettlementBatchRecord = {
  batchId: 'STL_1',
  workspaceId: 'ws_aja_org',
  status: 'DRAFT',
  ledgerEntryIds: ['led_1'],
  beneficiaryUids: ['uid_agent'],
  totalGrossAmountPaise: 5_000_000,
  entryCount: 1,
  reconciliationPassed: false,
  createdByUid: 'uid_sm_hyd',
  createdByRole: 'SENIOR_MANAGEMENT',
  createdAt: 1,
  updatedAt: 1,
  correlationId: 'corr_1',
};

test('Stage 15.5 Unit 1: Settlement reconciliation passes on valid entries and fails on reversed/mismatched entries', () => {
  const ok = reconcileSettlementBatch({
    batch: SAMPLE_BATCH,
    sourceEntries: [SAMPLE_LEDGER],
    reversedEntryIds: new Set(),
    lockedByOtherBatchIds: new Set(),
    nowMs: 100,
  });
  assert.equal(ok.passed, true);
  assert.equal(ok.finalBatchTotalPaise, 5_000_000);
  assert.equal(ok.discrepancies.length, 0);

  const reversedFail = reconcileSettlementBatch({
    batch: SAMPLE_BATCH,
    sourceEntries: [SAMPLE_LEDGER],
    reversedEntryIds: new Set(['led_1']),
    lockedByOtherBatchIds: new Set(),
    nowMs: 100,
  });
  assert.equal(reversedFail.passed, false);
  assert.ok(reversedFail.discrepancies.length > 0);
  assert.equal(reversedFail.excludedEntries[0].ledgerEntryId, 'led_1');
});

test('Stage 15.5 Unit 2: Settlement and Payout schema validators reject invalid inputs', () => {
  assert.equal(validateBatchId('STL_100'), 'STL_100');
  assert.throws(() => validateBatchId('../bad'));
  assert.deepEqual(validateCreateBatchPayload({ ledgerEntryIds: ['led_1'] }).ledgerEntryIds, ['led_1']);
  assert.throws(() => validateCreateBatchPayload({ ledgerEntryIds: [] }));
  assert.throws(() => validateBatchReasonPayload({ reason: 'no' }));

  assert.equal(validatePayoutId('PAYOUT_1'), 'PAYOUT_1');
  assert.equal(validateCreatePayoutPayload({ amountPaise: 100_000 }).amountPaise, 100_000);
  assert.throws(() => validateCreatePayoutPayload({ amountPaise: 100.5 }));
  assert.throws(() => validatePayoutReasonPayload({ reason: '' }));
  assert.equal(validateRecordReferencePayload({ utrReference: 'UTR123456' }).utrReference, 'UTR123456');
  assert.throws(() => validateRecordReferencePayload({ utrReference: 'ab' }));
});
