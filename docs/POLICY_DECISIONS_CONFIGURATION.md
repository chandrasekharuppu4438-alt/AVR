# Submodule 11.7 — System Configuration & Policy Decision Register

## Policy Flags Surface
`LegalCompliancePanel` renders live read-only inspection of `AJA_POLICY_FLAGS` (`src/lib/businessRules.ts`):
- `commissionBasis`: Verified customer payments only
- `recruitmentOnlyPayoutsAllowed: false`
- `verifiedPaymentsOnlyTriggerCommission: true`
- `aiFinancialApprovalAllowed: false`
- `tdsPercent`: Pending CA confirmation (`DEC-03`)

## Pending Business Decisions
Tracks `DEC-01` (Payment collection threshold), `DEC-02` (AP RERA & direct-selling legal review), and `DEC-03` (CA TDS/GST statutory configuration) transparently alongside executive filings.
