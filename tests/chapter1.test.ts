import assert from 'node:assert/strict';
import test from 'node:test';
import {
  COMMISSION_RATE_COLUMNS,
  DEFAULT_CADRE_CONFIG,
  calculateDifferentialCommission,
  getDefaultPercentagesMap,
} from '../src/lib/commissionEngine.ts';
import {
  AJA_POLICY_FLAGS,
  PROMOTION_RULES,
} from '../src/lib/businessRules.ts';
import {
  CHAPTER_1_REQUIREMENTS,
  CHAPTER_1_SUBMODULES,
} from '../src/data/chapter1Requirements.ts';

test('Chapter 1 contains exactly 9 complete submodules (1.1–1.9)', () => {
  assert.equal(CHAPTER_1_SUBMODULES.length, 9);
  CHAPTER_1_SUBMODULES.forEach((sub, idx) => {
    assert.equal(sub.code, `1.${idx + 1}`);
    assert.ok(sub.title.length > 5);
    assert.ok(sub.keyPoints.length >= 3);
    assert.equal(sub.status, 'COMPLETE');
  });
});

test('Commission rate columns match exact five-column specification', () => {
  assert.deepEqual(COMMISSION_RATE_COLUMNS, [2000, 1800, 1500, 1200, 1000]);
});

test('Cadre cumulative percentages match specification with CC strictly 0%', () => {
  const map = getDefaultPercentagesMap();
  assert.deepEqual(map, {
    MM: 50,
    SMM: 60,
    DGM: 70,
    GM: 80,
    CGM: 85,
    DED: 90,
    ED: 95,
    SRED: 100,
    CC: 0,
  });
  assert.equal(DEFAULT_CADRE_CONFIG.CC.isCommissionEligible, false);
});

test('Policy flags enforce safe deterministic defaults and disable AI approvals', () => {
  assert.equal(AJA_POLICY_FLAGS.sameRankUplineCommissionEnabled, false);
  assert.equal(AJA_POLICY_FLAGS.ccCommissionLockedZero, true);
  assert.equal(AJA_POLICY_FLAGS.maxPoolDistributionPercent, 100);
  assert.equal(AJA_POLICY_FLAGS.aiFinancialApprovalAllowed, false);
  assert.equal(AJA_POLICY_FLAGS.deterministicCalculationsOnly, true);
});

test('Promotion rules match exact business criteria and forbid recruitment-only rewards', () => {
  assert.equal(PROMOTION_RULES.length, 8);
  const expected: [string, string, number][] = [
    ['MM', 'SMM', 3],
    ['SMM', 'DGM', 3],
    ['DGM', 'GM', 3],
    ['GM', 'CGM', 2],
    ['CGM', 'DED', 2],
    ['DED', 'ED', 2],
    ['ED', 'SRED', 1],
    ['SRED', 'CC', 1],
  ];
  expected.forEach(([from, to, count], idx) => {
    assert.equal(PROMOTION_RULES[idx].fromRank, from);
    assert.equal(PROMOTION_RULES[idx].toRank, to);
    assert.equal(PROMOTION_RULES[idx].requiredCount, count);
    assert.equal(PROMOTION_RULES[idx].rewardOnRecruitmentAlone, false);
    assert.equal(PROMOTION_RULES[idx].requiresAdminApproval, true);
  });
});

test('Benchmark calculation: 183 sq yd x ₹2,000 full chain reconciles to 100% with CC = ₹0', () => {
  const fullChain = [
    { memberId: 'M1', name: 'MM Seller', rank: 'MM' as const },
    { memberId: 'M2', name: 'SMM Lead', rank: 'SMM' as const },
    { memberId: 'M3', name: 'DGM Lead', rank: 'DGM' as const },
    { memberId: 'M4', name: 'GM Lead', rank: 'GM' as const },
    { memberId: 'M5', name: 'CGM Lead', rank: 'CGM' as const },
    { memberId: 'M6', name: 'DED Lead', rank: 'DED' as const },
    { memberId: 'M7', name: 'ED Lead', rank: 'ED' as const },
    { memberId: 'M8', name: 'Sr ED Lead', rank: 'SRED' as const },
    { memberId: 'M9', name: 'Chairman', rank: 'CC' as const },
  ];
  const res = calculateDifferentialCommission(fullChain, 2000, 183, 1);
  assert.equal(res.poolTotal, 366000);
  assert.equal(res.eligiblePool, 366000);
  assert.equal(res.allocatedPercent, 100);
  assert.equal(res.allocatedAmount, 366000);
  assert.equal(res.retainedByCompanyAmount, 0);
  assert.equal(res.reconciled, true);

  const byRank = Object.fromEntries(res.items.map((i) => [i.rank, i.amount]));
  assert.equal(byRank.MM, 183000);
  assert.equal(byRank.SMM, 36600);
  assert.equal(byRank.DGM, 36600);
  assert.equal(byRank.GM, 36600);
  assert.equal(byRank.CGM, 18300);
  assert.equal(byRank.DED, 18300);
  assert.equal(byRank.ED, 18300);
  assert.equal(byRank.SRED, 18300);
  assert.equal(byRank.CC, 0);
});

test('Missing-cadre gap roll-up allocates skipped spread to next higher eligible cadre', () => {
  const gapChain = [
    { memberId: 'M1', name: 'MM Seller', rank: 'MM' as const },
    { memberId: 'M2', name: 'GM Direct', rank: 'GM' as const },
  ];
  const res = calculateDifferentialCommission(gapChain, 1800, 200, 1);
  assert.equal(res.eligiblePool, 360000);
  assert.equal(res.items[0].differentialPercent, 50);
  assert.equal(res.items[1].differentialPercent, 30);
  assert.equal(res.retainedByCompanyPercent, 20);
  assert.equal(res.retainedByCompanyAmount, 72000);
  assert.equal(res.reconciled, true);
});

test('Duplicate/same-rank upline receives zero double payout', () => {
  const dupChain = [
    { memberId: 'M1', name: 'MM Seller', rank: 'MM' as const },
    { memberId: 'M2', name: 'MM Duplicate', rank: 'MM' as const },
    { memberId: 'M3', name: 'SMM Upline', rank: 'SMM' as const },
  ];
  const res = calculateDifferentialCommission(dupChain, 1500, 100, 1);
  assert.equal(res.items[1].differentialPercent, 0);
  assert.equal(res.items[1].amount, 0);
  assert.equal(res.items[1].status, 'SKIPPED_SAME_OR_LOWER');
  assert.equal(res.items[2].differentialPercent, 10);
  assert.equal(res.reconciled, true);
});

test('Partial payment collection (40%) scales commission pool proportionately', () => {
  const chain = [
    { memberId: 'M1', name: 'MM Seller', rank: 'MM' as const },
    { memberId: 'M2', name: 'SMM Upline', rank: 'SMM' as const },
  ];
  const res = calculateDifferentialCommission(chain, 2000, 183, 0.4);
  assert.equal(res.poolTotal, 366000);
  assert.equal(res.eligiblePool, 146400);
  assert.equal(res.items[0].amount, 73200);
  assert.equal(res.items[1].amount, 14640);
  assert.equal(res.allocatedAmount + res.retainedByCompanyAmount, res.eligiblePool);
  assert.equal(res.reconciled, true);
});

test('Chapter 1 FR/NFR catalog contains both functional and non-functional items', () => {
  const fr = CHAPTER_1_REQUIREMENTS.filter((r) => r.category === 'FUNCTIONAL');
  const nfr = CHAPTER_1_REQUIREMENTS.filter((r) => r.category === 'NON_FUNCTIONAL');
  assert.ok(fr.length >= 9);
  assert.ok(nfr.length >= 6);
});
