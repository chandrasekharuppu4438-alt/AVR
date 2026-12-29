# Chapter 6.3 — Lead Capture and Enquiry Management

## 1. Supported Lead Acquisition Sources (12 Channels)
`CrmLeadSource` (`src/types/crm.ts`) and `CRM_LEAD_SOURCE_LABELS` (`src/lib/crm/crmPipeline.ts`) support all 12 real estate intake channels:
1. `COMPANY_WEBSITE`
2. `VENTURE_ENQUIRY`
3. `PROPERTY_ENQUIRY`
4. `RECOMMENDATION_ENQUIRY`
5. `EMI_PLANNER_ENQUIRY`
6. `AGENT_REFERRAL`
7. `CUSTOMER_REFERRAL`
8. `WALK_IN`
9. `TELEPHONE`
10. `CAMPAIGN`
11. `SOCIAL_MEDIA`
12. `OTHER`

For seamless two-way Firestore cloud sync with existing live security rules, `mapCrmSourceToFirestoreLeadSource` maps these 12 CRM channels to the 4 existing Firestore enum values (`WEBSITE`, `3D_MASTERPLAN`, `REFERRAL`, `AGENT_APPLICATION`) while preserving the exact `crmSource` in `CrmLeadMeta`.

## 2. Honest Submission States & Idempotency
- Every lead tracks `submissionState`: `LOCAL_QUEUE_ONLY`, `PENDING`, `ACCEPTED`, `FAILED`, or `RETRYABLE`.
- Public enquiries captured without Firebase sign-in (`ContactEnquiryForm.tsx` and `CrmContext.tsx`) are explicitly labeled as stored in the local browser queue only — never falsely presented as committed to Firestore.
- `buildLeadIdempotencyKey` generates a deterministic daily key from normalized mobile, venture, plot, and channel (`idem_<phone>_<venture>_<plot>_<source>_<date>`) to prevent accidental duplicate submissions.
- `findLeadDuplicates` flags potential duplicates across existing leads for manual review without auto-merging.

## 3. Referral Attribution & Non-Commission Safeguard
- `LeadReferralAttribution` captures `sourceType` (`AGENT_REFERRAL`, `CUSTOMER_REFERRAL`, `NONE`), `referrerId`, and `referrerName`.
- `commissionEntitlementAssumed` is strictly typed and enforced as `false`. Capturing a referred lead never triggers or implies commission credit; commissions remain exclusively governed by the verified plot booking, payment receipt, and differential commission engine (`src/lib/commissionEngine.ts`).

## 4. Authorized Bulk CSV Import (Preview & Confirmation)
`CrmCsvImportModal.tsx` and `previewCustomerCsvImport` / `previewLeadCsvImport` provide role-gated (`CHAIRMAN`, `SENIOR_MANAGEMENT`, `MANAGER`) CSV imports:
- Upload `.csv` file or paste raw CSV text with interactive column-to-field mapping.
- Formula-injection neutralization (`sanitizeCsvCell` prefixes leading `=`, `+`, `-`, `@`, `\t`, `\r` with `'`).
- Full pre-import preview detailing valid rows, skipped duplicates, and row-level validation errors.
- Explicit user confirmation required; existing records are never auto-overwritten, and every job is logged to `CRMImportJob` and `CrmAuditRecord`.
