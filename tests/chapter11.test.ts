import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  CHAPTER_11_SUBMODULES,
  FIRESTORE_GOVERNANCE_COLLECTIONS,
  FIRESTORE_GOVERNANCE_INDEX_PLAN,
  GOVERNANCE_INVARIANTS,
} from '../src/lib/governance/governanceFirestoreConfig';
import {
  canActorResolvePrivacyRequest,
  getGovernanceCapabilities,
} from '../src/lib/governance/governancePermissions';
import {
  APPROVED_NOTIFICATION_TEMPLATES,
  buildInitialLegalComplianceRecords,
  createPrivacyDataRequest,
  getOmnichannelProviderStatuses,
  resolvePrivacyDataRequest,
  updateLegalComplianceStatus,
} from '../src/lib/governance/legalComplianceService';
import {
  buildAuditTrailCsv,
  buildExecutiveBiCsv,
  buildLegalRegisterCsv,
  buildExecutiveBiSnapshot,
  computeDeterministicChecksum,
  summarizeAuditTrail,
} from '../src/lib/governance/executiveBiService';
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
import { isTabAllowedForRole } from '../src/lib/navigationConfig';

test('Chapter 11 (11.1): Governance architecture defines 9 submodules, 8 collections, 8 indexes, and strict invariants', () => {
  assert.equal(CHAPTER_11_SUBMODULES.length, 9);
  assert.equal(Object.keys(FIRESTORE_GOVERNANCE_COLLECTIONS).length, 8);
  assert.equal(FIRESTORE_GOVERNANCE_INDEX_PLAN.length, 8);
  assert.equal(GOVERNANCE_INVARIANTS.noFabricatedStatutoryCertificates, true);
  assert.equal(GOVERNANCE_INVARIANTS.statutoryFinancialRecordsNeverHardDeleted, true);
  assert.equal(GOVERNANCE_INVARIANTS.aiLegalOrFinancialSignOffAllowed, false);
});

test('Chapter 11 (11.2): RBAC matrix enforces Executive legal sign-off, Manager BI read-only, and blocks Agent/Customer', () => {
  assert.equal(getGovernanceCapabilities('CHAIRMAN').canSignOffLegalCompliance, true);
  assert.equal(getGovernanceCapabilities('SENIOR_MANAGEMENT').canProcessPrivacyRequests, true);
  assert.equal(getGovernanceCapabilities('MANAGER').canViewExecutiveBi, true);
  assert.equal(getGovernanceCapabilities('MANAGER').canSignOffLegalCompliance, false);
  assert.equal(getGovernanceCapabilities('AGENT').canViewGovernanceHub, false);
  assert.equal(getGovernanceCapabilities('CUSTOMER').canViewGovernanceHub, false);

  assert.equal(isTabAllowedForRole('compliance-bi', 'CHAIRMAN'), true);
  assert.equal(isTabAllowedForRole('compliance-bi', 'MANAGER'), true);
  assert.equal(isTabAllowedForRole('compliance-bi', 'AGENT'), false);
  assert.equal(isTabAllowedForRole('compliance-bi', 'CUSTOMER'), false);

  const selfAttempt = canActorResolvePrivacyRequest('CHAIRMAN', 'Raja Sekhar', 'Raja Sekhar');
  assert.equal(selfAttempt.allowed, false);
});

test('Chapter 11 (11.3): AP RERA & direct-selling register derives from live ventures + DEC gates without fabricated certificates', () => {
  const records = buildInitialLegalComplianceRecords(SEED_VENTURES);
  assert.ok(records.length >= SEED_VENTURES.length + 3);
  assert.ok(records.every((r) => r.statutoryCertificateClaimed === false));

  const managerAttempt = updateLegalComplianceStatus({
    record: records[0],
    newStatus: 'VERIFIED',
    notes: 'Attempting manager sign-off',
    actorName: 'Manager User',
    actorRole: 'MANAGER',
  });
  assert.equal(managerAttempt.ok, false);

  const execUpdate = updateLegalComplianceStatus({
    record: records[0],
    newStatus: 'IN_REVIEW',
    notes: 'Counsel docket #AP-2026-01 submitted for RERA verification',
    actorName: 'Chairman Office',
    actorRole: 'CHAIRMAN',
  });
  assert.equal(execUpdate.ok, true);
  assert.equal(execUpdate.data?.status, 'IN_REVIEW');
  assert.equal(execUpdate.data?.statutoryCertificateClaimed, false);
});

test('Chapter 11 (11.4): DPDP erasure requests strictly enforce RETAINED_BY_LAW for statutory financial ledgers', () => {
  const created = createPrivacyDataRequest({
    subjectName: 'Srinivas Rao',
    subjectContact: 'srinivas@example.in',
    subjectRole: 'CUSTOMER',
    requestType: 'ERASURE',
    reason: 'Please remove my contact data from promotional outreach.',
    existingCount: 0,
  });
  assert.equal(created.ok, true);
  assert.equal(created.data?.statutoryRetentionProtected, true);

  const resolved = resolvePrivacyDataRequest({
    request: created.data!,
    outcome: 'COMPLETED',
    resolutionNote: 'Marketing suppressed; booking and tax receipts retained under Indian law.',
    actorName: 'Chairman Office',
    actorRole: 'CHAIRMAN',
  });
  assert.equal(resolved.ok, true);
  assert.equal(resolved.data?.status, 'RETAINED_BY_LAW');
});

test('Chapter 11 (11.5): Omnichannel governance defines 6 approved templates and honest PROVIDER_NOT_CONFIGURED adapters', () => {
  assert.equal(APPROVED_NOTIFICATION_TEMPLATES.length, 6);
  const statuses = getOmnichannelProviderStatuses();
  assert.equal(statuses.length, 4);
  assert.ok(statuses.every((s) => s.status === 'PROVIDER_NOT_CONFIGURED'));
  assert.ok(statuses.every((s) => s.requiredEnvVars.length > 0));
});

test('Chapter 11 (11.6–11.9): Deterministic Executive BI synthesis, FNV32 audit checksum, and formula-safe CSV exports', () => {
  const legalRecords = buildInitialLegalComplianceRecords(SEED_VENTURES);
  const bi = buildExecutiveBiSnapshot({
    role: 'CHAIRMAN',
    ventures: SEED_VENTURES,
    plots: SEED_PLOTS,
    leads: SEED_LEADS,
    bookings: SEED_BOOKINGS,
    payments: SEED_PAYMENTS,
    commissions: SEED_COMMISSIONS,
    members: SEED_MEMBERS,
    legalRecords,
  });

  assert.equal(bi.totalVentures, SEED_VENTURES.length);
  assert.equal(bi.totalPlots, SEED_PLOTS.length);
  assert.equal(bi.ventureRows.length, SEED_VENTURES.length);
  assert.ok(bi.totalAgreementValueInr >= 0);
  assert.ok(bi.pendingComplianceGates >= 3);

  const auditSummary = summarizeAuditTrail(SEED_AUDIT_LOGS);
  assert.equal(auditSummary.totalEntries, SEED_AUDIT_LOGS.length);
  assert.match(auditSummary.integrityChecksum, /^FNV32-[0-9A-F]{8}$/);
  assert.equal(
    computeDeterministicChecksum('aja-deterministic-test'),
    computeDeterministicChecksum('aja-deterministic-test')
  );

  const biCsv = buildExecutiveBiCsv(bi);
  assert.ok(biCsv.includes('Venture Code'));
  const legalCsv = buildLegalRegisterCsv(legalRecords);
  assert.ok(legalCsv.includes('Statutory Cert Claimed'));

  const maliciousAudit = [
    ...SEED_AUDIT_LOGS,
    {
      id: 'aud-probe',
      timestamp: '2026-12-28 10:00',
      actorName: '=HYPERLINK("http://evil")',
      actorRole: 'MANAGER',
      action: 'TEST_PROBE',
      entityRef: '+SUM(A1:A2)',
      details: '@cmd',
    },
  ];
  const auditCsv = buildAuditTrailCsv(maliciousAudit);
  assert.ok(!auditCsv.includes('\n=HYPERLINK'));
  assert.ok(!auditCsv.includes(',=HYPERLINK'));
});

test('Chapter 11 Documentation Suite: All 9 submodule specification documents exist', () => {
  const expectedDocs = [
    'docs/COMPLIANCE_GOVERNANCE_ARCHITECTURE.md',
    'docs/GOVERNANCE_RBAC_PRIVACY_ISOLATION.md',
    'docs/RERA_LEGAL_DIRECT_SELLING_REGISTER.md',
    'docs/DPDP_PRIVACY_CONSENT_RETENTION.md',
    'docs/NOTIFICATION_OMNICHANNEL_GOVERNANCE.md',
    'docs/EXECUTIVE_BI_CROSS_DOMAIN_KPIS.md',
    'docs/POLICY_DECISIONS_CONFIGURATION.md',
    'docs/IMMUTABLE_AUDIT_EXPLORER.md',
    'docs/EXECUTIVE_BOARD_PACK_EXPORTS.md',
  ];
  for (const relPath of expectedDocs) {
    const fullPath = path.resolve(process.cwd(), relPath);
    assert.ok(fs.existsSync(fullPath), `Missing Chapter 11 doc: ${relPath}`);
  }
});
