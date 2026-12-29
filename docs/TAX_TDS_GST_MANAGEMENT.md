# Tax, TDS and GST Management (Chapter 8.6)

## 1. Versioned Configurable Tax Rules (`src/lib/finance/taxManagementService.ts`)
AJA Real Estate never hardcodes universal statutory tax rates or assumes GST registration. All tax logic is driven by versioned `TaxRuleConfig` documents stored in `workspaces/{wsId}/taxConfigs`.

## 2. Regulatory Honesty & DEC-03 Governance
- **Default Baseline (`TAX-CFG-v1.0-ESTIMATE`)**:
  - Starts with `isOfficialCaApproved: false`, `gstRegistered: false`, and `companyGstinConfigured: null`.
  - Clearly tags generated `TaxDeductionRecord` rows with `isEstimate: true` and `tdsStatus: 'PENDING_CA_CONFIRMATION'` until an authorized executive publishes a CA-approved rule version with a non-empty `caConfirmationNote`.
- **Zero Fabricated Tax Identifiers**: The system never fabricates GSTIN, PAN, challan references, or Form 16A certificate numbers.
- **No Unverified Statutory Invoices**: Every `TaxDeductionRecord` explicitly enforces `statutoryInvoiceIssued: false`.

## 3. Deterministic Integer-Paise Tax Math
- **TDS**: Uses integer basis-point floor calculation (`floorBpsOfPaise`) once cumulative FY gross commission meets the configurable `tdsThresholdAnnualPaise`.
- **GST Metadata (Optional)**: Only applied when `gstRegistered === true` and explicitly configured for either `INTRA_STATE_CGST_SGST` (equal CGST + SGST split) or `INTER_STATE_IGST`. Validates 15-character Indian GSTIN format only if explicitly supplied.
- **Challan & Certificate Tracking**: `updateTaxFilingMetadata` allows authorized finance roles (`SENIOR_MANAGEMENT` / `CHAIRMAN`) to attach real TDS challan references, Form 16A certificate references, and correction notes.
