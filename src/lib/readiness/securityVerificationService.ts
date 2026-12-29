import { CommissionEntry, Member, UserRole } from '../../types/aja';
import {
  AiAdvisoryCapabilitySpec,
  AiGatewayAdapterStatus,
  PiiRedactionPreview,
  ReadinessCapabilities,
  SecurityVerificationCheck,
  SecurityVerificationReport,
} from '../../types/readiness';
import { AJA_POLICY_FLAGS } from '../businessRules';
import { DEFAULT_CADRE_CONFIG } from '../commissionEngine';
import { sanitizeCsvCell } from '../hierarchy/networkPerformanceService';
import { PORTAL_NAV_DEFINITIONS } from '../navigationConfig';

export const READINESS_ROLE_MATRIX: Record<UserRole, ReadinessCapabilities> = {
  CHAIRMAN: {
    canAccessHub: true,
    canRunSecurityAudit: true,
    canExportBackup: true,
    canRecordSignOffNote: true,
  },
  SENIOR_MANAGEMENT: {
    canAccessHub: true,
    canRunSecurityAudit: true,
    canExportBackup: true,
    canRecordSignOffNote: true,
  },
  MANAGER: {
    canAccessHub: false,
    canRunSecurityAudit: false,
    canExportBackup: false,
    canRecordSignOffNote: false,
  },
  AGENT: {
    canAccessHub: false,
    canRunSecurityAudit: false,
    canExportBackup: false,
    canRecordSignOffNote: false,
  },
  CUSTOMER: {
    canAccessHub: false,
    canRunSecurityAudit: false,
    canExportBackup: false,
    canRecordSignOffNote: false,
  },
};

export function getReadinessCapabilities(role: UserRole): ReadinessCapabilities {
  return READINESS_ROLE_MATRIX[role];
}

function detectSponsorGraphCycles(members: Member[]): string[] {
  const byId = new Map(members.map((m) => [m.memberId, m]));
  const cycles: string[] = [];

  for (const member of members) {
    const visited = new Set<string>([member.memberId]);
    let cursor = member.sponsorId;
    while (cursor) {
      if (visited.has(cursor)) {
        cycles.push(member.memberId);
        break;
      }
      visited.add(cursor);
      cursor = byId.get(cursor)?.sponsorId ?? null;
    }
  }
  return cycles;
}

/**
 * 12.2 Deterministic 10-Point Application Security & Business Rule Verification Suite
 */
export function runSecurityVerificationSuite(params: {
  members: Member[];
  commissions: CommissionEntry[];
  executedBy: string;
}): SecurityVerificationReport {
  const { members, commissions, executedBy } = params;
  const checks: SecurityVerificationCheck[] = [];

  // 1. Chairman Club 0% Commission Configuration
  const ccConfigOk =
    DEFAULT_CADRE_CONFIG.CC.cumulativePercent === 0 &&
    DEFAULT_CADRE_CONFIG.CC.isCommissionEligible === false;
  checks.push({
    id: 'sec-01',
    controlCode: 'SEC-CC-ZERO',
    category: 'COMMISSION_INTEGRITY',
    title: 'Chairman Club (CC) Hard 0% Commission Exclusion',
    severity: 'CRITICAL',
    status: ccConfigOk ? 'PASS' : 'FAIL',
    evidence: `DEFAULT_CADRE_CONFIG.CC cumulativePercent=${DEFAULT_CADRE_CONFIG.CC.cumulativePercent}%, eligible=${DEFAULT_CADRE_CONFIG.CC.isCommissionEligible}`,
    remediation: ccConfigOk ? undefined : 'Restore CC cumulativePercent to 0 and isCommissionEligible to false.',
  });

  // 2. Zero CC Ledger Payouts in Workspace Records
  const ccPaidEntries = commissions.filter((c) => c.rank === 'CC' && c.commissionAmount > 0);
  checks.push({
    id: 'sec-02',
    controlCode: 'SEC-CC-LEDGER',
    category: 'COMMISSION_INTEGRITY',
    title: 'Zero Active CC Commission Ledger Payouts',
    severity: 'CRITICAL',
    status: ccPaidEntries.length === 0 ? 'PASS' : 'FAIL',
    evidence: `Scanned ${commissions.length} ledger rows; CC positive payouts found: ${ccPaidEntries.length}`,
    remediation:
      ccPaidEntries.length === 0
        ? undefined
        : 'Reverse unauthorized Chairman Club commission rows immediately.',
  });

  // 3. Same-Rank Upline Duplication Disabled & 100% Pool Cap
  const poolCapOk =
    AJA_POLICY_FLAGS.sameRankUplineCommissionEnabled === false &&
    AJA_POLICY_FLAGS.maxPoolDistributionPercent === 100 &&
    AJA_POLICY_FLAGS.ccCommissionLockedZero === true;
  checks.push({
    id: 'sec-03',
    controlCode: 'SEC-POOL-CAP',
    category: 'COMMISSION_INTEGRITY',
    title: 'Same-Rank Duplication Disabled & 100% Differential Pool Cap Active',
    severity: 'CRITICAL',
    status: poolCapOk ? 'PASS' : 'FAIL',
    evidence: `sameRankUplineCommissionEnabled=${String(AJA_POLICY_FLAGS.sameRankUplineCommissionEnabled)}, maxPoolDistributionPercent=${AJA_POLICY_FLAGS.maxPoolDistributionPercent}%, ccCommissionLockedZero=${String(AJA_POLICY_FLAGS.ccCommissionLockedZero)}`,
  });

  // 4. Deterministic Proportional Scaling & Legal Review Required
  const deterministicOk =
    AJA_POLICY_FLAGS.partialPaymentProportional === true &&
    AJA_POLICY_FLAGS.deterministicCalculationsOnly === true &&
    AJA_POLICY_FLAGS.legalComplianceReviewRequired === true;
  checks.push({
    id: 'sec-04',
    controlCode: 'SEC-DETERMINISTIC-GATE',
    category: 'COMMISSION_INTEGRITY',
    title: 'Deterministic Proportional Commission Math & Mandatory Legal Review Active',
    severity: 'CRITICAL',
    status: deterministicOk ? 'PASS' : 'FAIL',
    evidence: `partialPaymentProportional=${String(AJA_POLICY_FLAGS.partialPaymentProportional)}, deterministicCalculationsOnly=${String(AJA_POLICY_FLAGS.deterministicCalculationsOnly)}, legalComplianceReviewRequired=${String(AJA_POLICY_FLAGS.legalComplianceReviewRequired)}`,
  });

  // 5. Strict AI Financial Isolation
  const aiIsolatedOk = AJA_POLICY_FLAGS.aiFinancialApprovalAllowed === false;
  checks.push({
    id: 'sec-05',
    controlCode: 'SEC-AI-ISOLATION',
    category: 'AI_ISOLATION',
    title: 'AI Strictly Prohibited from Financial or Payout Authority',
    severity: 'CRITICAL',
    status: aiIsolatedOk ? 'PASS' : 'FAIL',
    evidence: `AJA_POLICY_FLAGS.aiFinancialApprovalAllowed=${String(AJA_POLICY_FLAGS.aiFinancialApprovalAllowed)}`,
  });

  // 6. Acyclic Sponsor Hierarchy Graph
  const cycles = detectSponsorGraphCycles(members);
  checks.push({
    id: 'sec-06',
    controlCode: 'SEC-DAG-SPONSOR',
    category: 'GRAPH_INTEGRITY',
    title: 'Acyclic Agent Sponsor Hierarchy (No Circular Loops)',
    severity: 'CRITICAL',
    status: cycles.length === 0 ? 'PASS' : 'FAIL',
    evidence:
      cycles.length === 0
        ? `Validated ${members.length} members; 0 circular sponsor loops detected.`
        : `Cycle detected involving member IDs: ${cycles.join(', ')}`,
    remediation: cycles.length === 0 ? undefined : 'Repair sponsorId references to restore DAG integrity.',
  });

  // 7. Customer RBAC Isolation in Navigation Registry
  const customerDisallowed = PORTAL_NAV_DEFINITIONS.filter(
    (nav) =>
      ['audit', 'settings', 'commissions', 'reports', 'compliance-bi', 'security-launch'].includes(
        nav.id
      ) && nav.allowedRoles.includes('CUSTOMER')
  );
  checks.push({
    id: 'sec-07',
    controlCode: 'SEC-RBAC-CUSTOMER',
    category: 'RBAC_ISOLATION',
    title: 'Customer Role Isolated from Governance, Security & Commission Tabs',
    severity: 'CRITICAL',
    status: customerDisallowed.length === 0 ? 'PASS' : 'FAIL',
    evidence:
      customerDisallowed.length === 0
        ? 'Verified Customer role blocked from audit, settings, commissions, reports, compliance-bi, and security-launch.'
        : `Customer unexpectedly allowed on: ${customerDisallowed.map((d) => d.id).join(', ')}`,
  });

  // 8. Masked Bank Reference Hygiene
  const unmaskedBankMembers = members.filter(
    (m) => m.bankMasked && !/x|\*/i.test(m.bankMasked) && /\d{9,18}/.test(m.bankMasked)
  );
  checks.push({
    id: 'sec-08',
    controlCode: 'SEC-BANK-MASK',
    category: 'DATA_PROTECTION',
    title: 'Member Payout Bank References Masked in Client State',
    severity: 'HIGH',
    status: unmaskedBankMembers.length === 0 ? 'PASS' : 'FAIL',
    evidence: `Checked ${members.length} member bank refs; unmasked raw account numbers: ${unmaskedBankMembers.length}`,
  });

  // 9. CSV Formula Injection Protection
  const formulaProbe = sanitizeCsvCell('=CMD|"/C calc"!A0');
  const csvSanitizerOk = !formulaProbe.startsWith('=') && !formulaProbe.startsWith('"=') ;
  checks.push({
    id: 'sec-09',
    controlCode: 'SEC-CSV-SANITIZE',
    category: 'DATA_PROTECTION',
    title: 'Spreadsheet Formula Injection Guard Active on CSV Exports',
    severity: 'HIGH',
    status: csvSanitizerOk ? 'PASS' : 'FAIL',
    evidence: `Probe '=CMD|...' sanitized cleanly to ${formulaProbe}`,
  });

  // 10. Read-Only Security & Launch Hub Restricted to Executive Roles
  const execOnlyOk =
    !READINESS_ROLE_MATRIX.AGENT.canAccessHub &&
    !READINESS_ROLE_MATRIX.MANAGER.canAccessHub &&
    !READINESS_ROLE_MATRIX.CUSTOMER.canAccessHub &&
    READINESS_ROLE_MATRIX.CHAIRMAN.canAccessHub;
  checks.push({
    id: 'sec-10',
    controlCode: 'SEC-HUB-RBAC',
    category: 'RBAC_ISOLATION',
    title: 'Security & Launch Readiness Hub Restricted to Executive Roles',
    severity: 'HIGH',
    status: execOnlyOk ? 'PASS' : 'FAIL',
    evidence: 'Allowed roles strictly locked to CHAIRMAN and SENIOR_MANAGEMENT.',
  });

  const passedCount = checks.filter((c) => c.status === 'PASS').length;
  const warnCount = checks.filter((c) => c.status === 'WARN').length;
  const failedCount = checks.filter((c) => c.status === 'FAIL').length;
  const allCriticalPassed = checks
    .filter((c) => c.severity === 'CRITICAL')
    .every((c) => c.status === 'PASS');

  return {
    executedAt: new Date().toISOString(),
    executedBy,
    passedCount,
    warnCount,
    failedCount,
    allCriticalPassed,
    checks,
  };
}

/**
 * 12.4 PII Redaction Pre-Filter for Future Isolated Server-Side AI Advisory Prompts
 */
export function redactPiiForAiPrompt(rawInput: string): PiiRedactionPreview {
  let emails = 0;
  let mobiles = 0;
  let panNumbers = 0;
  let aadhaarNumbers = 0;

  let redacted = rawInput.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, () => {
    emails += 1;
    return '[REDACTED_EMAIL]';
  });

  // Indian PAN format: 5 letters + 4 digits + 1 letter
  redacted = redacted.replace(/\b[A-Z]{5}[0-9]{4}[A-Z]\b/gi, () => {
    panNumbers += 1;
    return '[REDACTED_PAN]';
  });

  // 12-digit Aadhaar pattern (spaced or continuous)
  redacted = redacted.replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, () => {
    aadhaarNumbers += 1;
    return '[REDACTED_AADHAAR]';
  });

  // Indian 10-digit mobile numbers (optional +91)
  redacted = redacted.replace(/(?:\+91[\s-]?)?[6-9]\d{9}\b/g, () => {
    mobiles += 1;
    return '[REDACTED_MOBILE]';
  });

  return {
    originalLength: rawInput.length,
    redactedText: redacted,
    redactionsApplied: { emails, mobiles, panNumbers, aadhaarNumbers },
  };
}

export const ISOLATED_AI_ADVISORY_ROADMAP: AiAdvisoryCapabilitySpec[] = [
  {
    id: 'ai-adv-01',
    phase: 'PHASE_2_READ_ONLY',
    title: 'Venture Inventory & Sell-Through Executive Briefs',
    permittedScope: 'Summarize anonymized venture plot availability and verified collection ratios.',
    strictProhibition: 'Never alters pricing, discounts, plot status, or commission slabs.',
    humanApprovalRequired: true,
    financialWriteAccess: false,
  },
  {
    id: 'ai-adv-02',
    phase: 'PHASE_2_READ_ONLY',
    title: 'CRM Follow-Up Draft Composer (PII-Redacted)',
    permittedScope: 'Draft neutral site-visit reminders using venture metadata without raw customer PII.',
    strictProhibition: 'Cannot dispatch SMS/WhatsApp/Email autonomously or promise legal guarantees.',
    humanApprovalRequired: true,
    financialWriteAccess: false,
  },
  {
    id: 'ai-adv-03',
    phase: 'PHASE_3_ASSISTIVE',
    title: 'Audit Trail Anomaly Triage Assistant',
    permittedScope: 'Highlight unusual cancellation clusters or delayed payment verifications for Chairman review.',
    strictProhibition: 'Zero access to approve/reject payouts, verify payments, or edit ledger rows.',
    humanApprovalRequired: true,
    financialWriteAccess: false,
  },
  {
    id: 'ai-adv-04',
    phase: 'PHASE_3_ASSISTIVE',
    title: 'DPDP & AP RERA Documentation Checklist Helper',
    permittedScope: 'Cross-check uploaded document titles against statutory checklists as advisory hints only.',
    strictProhibition: 'Never issues legal opinions, statutory compliance sign-off, or RERA certification.',
    humanApprovalRequired: true,
    financialWriteAccess: false,
  },
];

export function getAiGatewayAdapterStatus(): AiGatewayAdapterStatus {
  return {
    provider: 'GEMINI_SERVER_PROXY',
    status: 'PROVIDER_NOT_CONFIGURED',
    financialAuthority: 'STRICTLY_PROHIBITED',
    piiRedactionRequired: true,
    requiredServerEnv: ['GEMINI_API_KEY', 'AI_PROXY_BASE_URL'],
    detail:
      'AI advisory gateway is intentionally isolated behind a future server-side proxy. No client-side API keys or simulated LLM responses exist in production bundles.',
  };
}
