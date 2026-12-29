import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  CHAPTER_12_SUBMODULES,
  READINESS_COMPOSITE_INDEXES,
  READINESS_FIRESTORE_COLLECTIONS,
  READINESS_INVARIANTS,
} from '../src/lib/readiness/readinessFirestoreConfig';
import {
  getAiGatewayAdapterStatus,
  getReadinessCapabilities,
  ISOLATED_AI_ADVISORY_ROADMAP,
  redactPiiForAiPrompt,
  runSecurityVerificationSuite,
} from '../src/lib/readiness/securityVerificationService';
import {
  analyzeFirestoreQuotaEfficiency,
  buildLaunchReadinessCsv,
  buildWorkspaceBackupPayload,
  evaluateGoLiveReadiness,
  POST_LAUNCH_MAINTENANCE_RUNBOOK,
  runFiveColumnQaProof,
  validateWorkspaceBackupPayload,
} from '../src/lib/readiness/qaDeploymentService';
import { buildInitialLegalComplianceRecords } from '../src/lib/governance/legalComplianceService';
import { getSafeClientConfigReport } from '../src/lib/configValidation';
import { isTabAllowedForRole } from '../src/lib/navigationConfig';
import {
  SEED_AUDIT_LOGS,
  SEED_BOOKINGS,
  SEED_COMMISSIONS,
  SEED_LEADS,
  SEED_MEMBERS,
  SEED_PAYMENTS,
  SEED_PLOTS,
  SEED_VENTURES,
} from '../src/data/seedData';
import { getRuntimeFirebaseConfig } from '../src/lib/firebaseConfig';

test('Chapter 12 (12.1): Security, QA & deployment architecture defines 9 submodules, 6 collections, 6 indexes, and strict AI-finance isolation', () => {
  assert.equal(CHAPTER_12_SUBMODULES.length, 9);
  assert.equal(Object.keys(READINESS_FIRESTORE_COLLECTIONS).length, 6);
  assert.equal(READINESS_COMPOSITE_INDEXES.length, 6);
  assert.equal(READINESS_INVARIANTS.aiFinancialApprovalAllowed, false);
  assert.equal(READINESS_INVARIANTS.clientSideSecretsAllowed, false);
  assert.equal(READINESS_INVARIANTS.authoritativeDatabase, 'FIREBASE_FIRESTORE');
});

test('Chapter 12 (12.2): 10-point security audit passes on clean workspace and catches injected CC payout violation', () => {
  const cleanReport = runSecurityVerificationSuite({
    members: SEED_MEMBERS,
    commissions: SEED_COMMISSIONS,
    executedBy: 'Chairman Test',
  });
  assert.equal(cleanReport.checks.length, 10);
  assert.equal(cleanReport.failedCount, 0);
  assert.equal(cleanReport.allCriticalPassed, true);

  // Inject an illegal positive CC payout and verify security suite catches it
  const tamperedCommissions = [
    ...SEED_COMMISSIONS,
    {
      ...SEED_COMMISSIONS[0],
      id: 'comm-illegal-cc',
      rank: 'CC' as const,
      commissionAmount: 50000,
    },
  ];
  const tamperedReport = runSecurityVerificationSuite({
    members: SEED_MEMBERS,
    commissions: tamperedCommissions,
    executedBy: 'Security QA',
  });
  assert.equal(tamperedReport.allCriticalPassed, false);
  assert.ok(tamperedReport.failedCount >= 1);

  // Verify executive-only hub RBAC
  assert.equal(getReadinessCapabilities('CHAIRMAN').canAccessHub, true);
  assert.equal(getReadinessCapabilities('SENIOR_MANAGEMENT').canAccessHub, true);
  assert.equal(getReadinessCapabilities('MANAGER').canAccessHub, false);
  assert.equal(isTabAllowedForRole('security-launch', 'CHAIRMAN'), true);
  assert.equal(isTabAllowedForRole('security-launch', 'MANAGER'), false);
  assert.equal(isTabAllowedForRole('security-launch', 'CUSTOMER'), false);
});

test('Chapter 12 (12.3): Deterministic 5-column QA proof verifies ₹2000–₹1000 pools, CC=₹0, and 50% partial scaling', () => {
  const qa = runFiveColumnQaProof(200);
  assert.equal(qa.rows.length, 5);
  assert.equal(qa.allColumnsReconciled, true);
  assert.equal(qa.ccZeroVerified, true);
  assert.equal(qa.partialScalingVerified, true);
  assert.equal(qa.rows[0].fullPoolInr, 400000);
  assert.equal(qa.rows[4].fullPoolInr, 200000);
});

test('Chapter 12 (12.4): Isolated read-only AI advisory roadmap blocks financial writes and redacts PII cleanly', () => {
  const gateway = getAiGatewayAdapterStatus();
  assert.equal(gateway.status, 'PROVIDER_NOT_CONFIGURED');
  assert.equal(gateway.financialAuthority, 'STRICTLY_PROHIBITED');
  assert.equal(gateway.piiRedactionRequired, true);
  assert.ok(ISOLATED_AI_ADVISORY_ROADMAP.every((item) => item.financialWriteAccess === false));

  const redacted = redactPiiForAiPrompt(
    'Contact ravi@ajarealestate.in or +91 9848012345 with PAN ABCDE1234F and Aadhaar 4512 8890 1234.'
  );
  assert.equal(redacted.redactionsApplied.emails, 1);
  assert.equal(redacted.redactionsApplied.mobiles, 1);
  assert.equal(redacted.redactionsApplied.panNumbers, 1);
  assert.equal(redacted.redactionsApplied.aadhaarNumbers, 1);
  assert.ok(!redacted.redactedText.includes('ravi@ajarealestate.in'));
  assert.ok(!redacted.redactedText.includes('ABCDE1234F'));
  assert.ok(!redacted.redactedText.includes('4512 8890 1234'));
});

test('Chapter 12 (12.5–12.7): Safe Firebase config check, checksummed backup tamper detection, and Firestore quota audit', () => {
  const runtimeCfg = getRuntimeFirebaseConfig();
  const effectiveCfg = runtimeCfg.apiKey
    ? runtimeCfg
    : {
        apiKey: 'AIzaSyTestValidWebKey1234567890abcdef',
        authDomain: 'ajarealventures.firebaseapp.com',
        projectId: 'ajarealventures',
        messagingSenderId: '720894417345',
        appId: '1:720894417345:web:bca380a3225f645a403740',
        firestoreDatabaseId: '(default)',
      };
  const { firebaseStatus } = getSafeClientConfigReport(effectiveCfg);
  assert.equal(firebaseStatus.valid, true);

  const backup = buildWorkspaceBackupPayload({
    exportedBy: 'Chairman',
    exportedRole: 'CHAIRMAN',
    ventures: SEED_VENTURES,
    plots: SEED_PLOTS,
    members: SEED_MEMBERS,
    leads: SEED_LEADS,
    bookings: SEED_BOOKINGS,
    payments: SEED_PAYMENTS,
    commissions: SEED_COMMISSIONS,
    auditLogs: SEED_AUDIT_LOGS,
  });
  const raw = JSON.stringify(backup);
  const validCheck = validateWorkspaceBackupPayload(raw);
  assert.equal(validCheck.valid, true);
  assert.equal(validCheck.checksumMatched, true);

  const tampered = raw.replace(backup.checksum, 'FNV32-00000000');
  const invalidCheck = validateWorkspaceBackupPayload(tampered);
  assert.equal(invalidCheck.valid, false);
  assert.equal(invalidCheck.checksumMatched, false);

  const quota = analyzeFirestoreQuotaEfficiency({
    venturesCount: SEED_VENTURES.length,
    plotsCount: SEED_PLOTS.length,
    membersCount: SEED_MEMBERS.length,
    leadsCount: SEED_LEADS.length,
    bookingsCount: SEED_BOOKINGS.length,
    paymentsCount: SEED_PAYMENTS.length,
    commissionsCount: SEED_COMMISSIONS.length,
    auditLogsCount: SEED_AUDIT_LOGS.length,
  });
  assert.ok(quota.readsUtilizationPercent < 100);
  assert.ok(quota.writesUtilizationPercent < 100);
});

test('Chapter 12 (12.8–12.9): Go-Live evaluator honestly holds launch while DEC-01/02/03 gates remain open and exports safe CSV', () => {
  const securityReport = runSecurityVerificationSuite({
    members: SEED_MEMBERS,
    commissions: SEED_COMMISSIONS,
    executedBy: 'Chairman',
  });
  const qaReport = runFiveColumnQaProof(200);
  const runtimeCfg = getRuntimeFirebaseConfig();
  const effectiveCfg = runtimeCfg.apiKey
    ? runtimeCfg
    : {
        apiKey: 'AIzaSyTestValidWebKey1234567890abcdef',
        authDomain: 'ajarealventures.firebaseapp.com',
        projectId: 'ajarealventures',
        messagingSenderId: '720894417345',
        appId: '1:720894417345:web:bca380a3225f645a403740',
        firestoreDatabaseId: '(default)',
      };
  const { envReport, firebaseStatus } = getSafeClientConfigReport(effectiveCfg);
  const legalRecords = buildInitialLegalComplianceRecords(SEED_VENTURES);

  const goLive = evaluateGoLiveReadiness({
    securityReport,
    qaReport,
    firebaseStatus,
    envReport,
    legalRecords,
  });

  // Must remain FALSE while DEC-01/02/03 legal/CA gates are still pending confirmation
  assert.equal(goLive.productionLaunchApproved, false);
  assert.ok(goLive.blockedCount >= 3);
  assert.equal(POST_LAUNCH_MAINTENANCE_RUNBOOK.length, 4);

  const csv = buildLaunchReadinessCsv(goLive);
  assert.ok(csv.includes('DEC-02'));
  assert.ok(csv.includes('DEC-03'));
});

test('Chapter 12 Documentation Suite: All 9 submodule specification documents exist', () => {
  for (const sub of CHAPTER_12_SUBMODULES) {
    const fullPath = path.resolve(process.cwd(), sub.docPath);
    assert.ok(fs.existsSync(fullPath), `Missing Chapter 12 doc: ${sub.docPath}`);
  }
});
