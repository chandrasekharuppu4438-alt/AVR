import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CADRE_CUMULATIVE_PERCENTAGES,
  COMMISSION_RATE_COLUMNS,
  buildOrderedSponsorChain,
  calculateIncrementalCommission,
} from '../src/commission/commissionEngineAdapter.js';
import {
  validateBeneficiaryUid,
  validateLedgerEntryId,
  validateProcessPaymentPayload,
  validateReverseLedgerPayload,
} from '../src/commission/commissionSchemas.js';
import { CommissionMemberNode } from '../src/commission/commissionTypes.js';
import { computeDerivedWalletSummary } from '../src/wallet/walletSummaryService.js';
import { validateWalletPagination, validateWalletTargetUid } from '../src/wallet/walletSchemas.js';
import { calculateDifferentialCommission } from '../../src/lib/commissionEngine.js';

const CHAIN_MEMBERS: CommissionMemberNode[] = [
  { uid: 'u_mm', memberId: 'M_MM', name: 'MM Seller', role: 'AGENT', rank: 'MM', parentMemberId: 'M_DGM' },
  { uid: 'u_dgm', memberId: 'M_DGM', name: 'DGM Upline', role: 'MANAGER', rank: 'DGM', parentMemberId: 'M_DGM2' },
  { uid: 'u_dgm2', memberId: 'M_DGM2', name: 'Same Rank DGM', role: 'MANAGER', rank: 'DGM', parentMemberId: 'M_CC' },
  { uid: 'u_cc', memberId: 'M_CC', name: 'Chairman Club', role: 'CHAIRMAN', rank: 'CC', parentMemberId: null },
];

test('Stage 15.4 Unit 1: Exact parity with original commissionEngine.ts across rate columns, gap roll-up, same-rank & CC=0%', () => {
  assert.deepEqual([...COMMISSION_RATE_COLUMNS], [2000, 1800, 1500, 1200, 1000]);
  assert.equal(CADRE_CUMULATIVE_PERCENTAGES.CC, 0);
  assert.equal(CADRE_CUMULATIVE_PERCENTAGES.SRED, 100);

  for (const rateColumn of COMMISSION_RATE_COLUMNS) {
    const areaSqYd = 200;
    const orig = calculateDifferentialCommission(
      CHAIN_MEMBERS.map((m) => ({ memberId: m.memberId, name: m.name, rank: m.rank })),
      rateColumn,
      areaSqYd,
      1
    );

    const adapter = calculateIncrementalCommission({
      areaSqYd,
      rateColumn,
      agreementAmountRupees: 1_000_000,
      cumulativeVerifiedPaidRupees: 1_000_000,
      orderedChain: CHAIN_MEMBERS,
      previouslyAllocatedByMemberId: new Map(),
    });

    assert.equal(adapter.reconciled, true);
    // MM (50%), DGM (70%-50%=20% gap roll-up over missing SMM), DGM2 (0% DEC-01), CC (0%)
    assert.equal(adapter.items[0].deltaAllocatedPaise, orig.items[0].amount * 100);
    assert.equal(adapter.items[1].deltaAllocatedPaise, orig.items[1].amount * 100);
    assert.equal(adapter.items[2].deltaAllocatedPaise, 0);
    assert.equal(adapter.items[3].deltaAllocatedPaise, 0);
    assert.equal(
      adapter.totalDeltaDistributedPaise + adapter.companyRetainedTotalPaise,
      adapter.cumulativeEligiblePoolPaise
    );
  }
});

test('Stage 15.4 Unit 2: Partial collection incremental reconciliation (20k + 30k + 50k of 100k)', () => {
  const chain = buildOrderedSponsorChain('M_MM', CHAIN_MEMBERS);
  const prevMap = new Map<string, number>();

  // Payment 1: 20,000 of 100,000 (20%)
  const p1 = calculateIncrementalCommission({
    areaSqYd: 100,
    rateColumn: 1000,
    agreementAmountRupees: 100_000,
    cumulativeVerifiedPaidRupees: 20_000,
    orderedChain: chain,
    previouslyAllocatedByMemberId: prevMap,
  });
  assert.equal(p1.collectionRatioBps, 2000);
  for (const it of p1.items) {
    prevMap.set(it.member.memberId, (prevMap.get(it.member.memberId) ?? 0) + it.deltaAllocatedPaise);
  }

  // Payment 2: +30,000 => cumulative 50,000 (50%)
  const p2 = calculateIncrementalCommission({
    areaSqYd: 100,
    rateColumn: 1000,
    agreementAmountRupees: 100_000,
    cumulativeVerifiedPaidRupees: 50_000,
    orderedChain: chain,
    previouslyAllocatedByMemberId: prevMap,
  });
  assert.equal(p2.collectionRatioBps, 5000);
  for (const it of p2.items) {
    prevMap.set(it.member.memberId, (prevMap.get(it.member.memberId) ?? 0) + it.deltaAllocatedPaise);
  }

  // Payment 3: +50,000 => cumulative 100,000 (100%)
  const p3 = calculateIncrementalCommission({
    areaSqYd: 100,
    rateColumn: 1000,
    agreementAmountRupees: 100_000,
    cumulativeVerifiedPaidRupees: 100_000,
    orderedChain: chain,
    previouslyAllocatedByMemberId: prevMap,
  });
  assert.equal(p3.collectionRatioBps, 10000);
  for (const it of p3.items) {
    prevMap.set(it.member.memberId, (prevMap.get(it.member.memberId) ?? 0) + it.deltaAllocatedPaise);
  }

  // Full 100% single-shot calculation must equal sum of partial increments
  const full = calculateIncrementalCommission({
    areaSqYd: 100,
    rateColumn: 1000,
    agreementAmountRupees: 100_000,
    cumulativeVerifiedPaidRupees: 100_000,
    orderedChain: chain,
    previouslyAllocatedByMemberId: new Map(),
  });
  assert.equal(prevMap.get('M_MM'), full.items[0].cumulativeAllocatedPaise);
  assert.equal(prevMap.get('M_DGM'), full.items[1].cumulativeAllocatedPaise);
  assert.equal(prevMap.get('M_CC'), 0);
});

test('Stage 15.4 Unit 3: Commission and Wallet schema validators & derived summary reconciliation', () => {
  assert.equal(validateLedgerEntryId('led_12345'), 'led_12345');
  assert.throws(() => validateLedgerEntryId('../bad'));
  assert.equal(validateBeneficiaryUid('uid_agent_1'), 'uid_agent_1');
  assert.deepEqual(validateProcessPaymentPayload({ paymentId: 'PAY_1' }), { paymentId: 'PAY_1' });
  assert.throws(() => validateReverseLedgerPayload({ reason: 'x' }));
  assert.equal(validateWalletTargetUid('uid_agent_1'), 'uid_agent_1');
  assert.deepEqual(validateWalletPagination({ limit: '25' }), { limit: 25 });
  assert.throws(() => validateWalletPagination({ limit: '500' }));

  const summary = computeDerivedWalletSummary({
    workspaceId: 'ws_aja_org',
    beneficiaryUid: 'u_mm',
    ledgerEntries: [],
    walletTransactions: [],
  });
  assert.equal(summary.netEarnedCommissionPaise, 0);
  assert.equal(summary.availableAmountPaise, null);
  assert.equal(summary.payoutEligibilityStatus, 'LOCKED_PENDING_DEC_02_DEC_03');
  assert.equal(summary.reconciledWithLedger, true);
});
