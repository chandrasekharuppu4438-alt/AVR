# Submodule 12.2 — Application Security Verification & RBAC Matrix Validator

## 10-Point Deterministic Runtime Security Suite (`runSecurityVerificationSuite`)
1. `SEC-CC-ZERO`: Verifies `DEFAULT_CADRE_CONFIG.CC` is locked to `0%` and `isCommissionEligible: false`.
2. `SEC-CC-LEDGER`: Scans all active commission ledger rows for zero positive `CC` payouts.
3. `SEC-NO-RECRUIT`: Verifies `AJA_POLICY_FLAGS.recruitmentOnlyPayoutsAllowed === false`.
4. `SEC-VERIFIED-GATE`: Verifies `AJA_POLICY_FLAGS.verifiedPaymentsOnlyTriggerCommission === true`.
5. `SEC-AI-ISOLATION`: Verifies `AJA_POLICY_FLAGS.aiFinancialApprovalAllowed === false`.
6. `SEC-DAG-SPONSOR`: Detects circular sponsor loops across the member hierarchy graph.
7. `SEC-RBAC-CUSTOMER`: Confirms `CUSTOMER` is isolated from governance, security, reports, and commission tabs.
8. `SEC-BANK-MASK`: Confirms bank references in client state are masked.
9. `SEC-CSV-SANITIZE`: Verifies spreadsheet formula injection sanitization on CSV cells.
10. `SEC-HUB-RBAC`: Confirms Chapter 12 Security & Launch Hub is strictly locked to `CHAIRMAN` and `SENIOR_MANAGEMENT`.
