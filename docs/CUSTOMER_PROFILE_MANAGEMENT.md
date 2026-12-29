# Chapter 6.2 — Customer Registration and Profile Management

## 1. Customer Profile Structure
Each `Customer` record (`src/types/crm.ts`, `src/components/portal/crm/CustomersPanel.tsx`) captures:
- **A. Personal & Contact Details**: `customerId` (`CUST-XXXX`), `fullName`, primary `mobile` (`normalizedMobile`), optional `alternateMobile`, `email` (`normalizedEmail`), `preferredLanguage`, `city`, `district`, and `communicationPreference` (`PHONE`, `WHATSAPP`, `SMS`, `EMAIL`, `IN_PERSON`).
- **B. Property Requirements**: `interestedVentureId`, `interestedPlotNumber`, `propertyCategory`, `preferredLocation`, `plotSizeSqYdMin/Max`, `budgetMin/Max`, `paymentPreference` (`FULL_PAYMENT`, `INSTALLMENTS`, `HOME_LOAN`, `FLEXIBLE`), `purchasePurpose` (`SELF_USE`, `INVESTMENT`, `RETIREMENT`, `COMMERCIAL`, `FAMILY_GIFT`), and `purchaseTimeframe`.
- **C. Lifecycle Classification & Ownership**: `classification` (`NEW`, `ACTIVE`, `QUALIFIED`, `HIGH_PRIORITY`, `REPEAT`, `CONVERTED`, `INACTIVE`), `assignedAgentId`, `assignedManagerId`, `linkedLeadIds`, and `linkedBookingIds`.
- **D. Consent Management (`CRMConsent`)**: Explicit flags for `marketingOptIn`, `phoneAllowed`, `whatsappAllowed`, `smsAllowed`, `emailAllowed`, `preferredChannel`, capture timestamp, source, and updater.
- **E. Document Metadata (`CustomerDocumentRef`)**: Private CRM staff document metadata tracking (`METADATA_ONLY_PENDING_STORAGE` until cloud object storage is provisioned).
- **F. Versioning & Soft Archival**: Monotonic `version` counter incremented on every edit; soft `archived` flag with `archivedAt`, `archivedBy`, and mandatory `archiveReason`. Restoration is audited and restricted to Managers, Senior Management, and Chairman.

## 2. Validation & Duplicate Governance
- `validateCustomerInput` (`src/lib/crm/crmValidation.ts`) validates name length (2–120), 10–13 digit normalized mobile, distinct alternate mobile, RFC-style email, required city/district, and `budgetMax >= budgetMin`.
- `findCustomerDuplicates` surfaces `HIGH` (phone/email) and `MEDIUM` (name) duplicate candidates for **manual staff review only**. Records are never auto-merged or silently overwritten.

## 3. Customer Segmentation
`CUSTOMER_SEGMENTS` and `evaluateCustomerSegments` (`src/lib/crm/crmPipeline.ts`) classify customers dynamically across 7 transparent dimensions:
1. Budget tier (`BUDGET`)
2. Location (`LOCATION`)
3. Property category (`PROPERTY_CATEGORY`)
4. Purchase timeline (`PURCHASE_TIMELINE`)
5. Lead status (`LEAD_STATUS`)
6. Engagement level (`ENGAGEMENT`)
7. Site visit history (`SITE_VISIT_HISTORY`)

## 4. Customer Self-Portal Isolation
When signed in as `CUSTOMER`, `filterCustomersForRole` restricts access strictly to `customerSelfId`. Customers can view their own contact details and update channel consent preferences, but cannot register other customers, attach staff documents, archive records, or view other customers.
