# AJA Real Estate — Contractor, Vendor & Service Provider Management (Submodule 10.5)

## Purpose
Provides governed onboarding, document verification, executive approval/suspension, work package assignment, and real defect/delay tracking across 10 contractor and supplier categories with zero financial ledger coupling.

## Implementation (`src/lib/operations/vendorProcurementService.ts` & `VendorContractorPanel.tsx`)
- **10 Vendor Categories (`VENDOR_CATEGORIES`)**: Civil Contractor, Road Contractor, Electrical Contractor, Plumbing Contractor, Landscaping Contractor, Security Service, Material Supplier, Equipment Supplier, Maintenance Service, and Other.
- **Verification & Governance Lifecycle (`registerVendor`, `transitionVendorApproval`)**:
  - Vendors start `UNVERIFIED` / `DOCUMENTS_SUBMITTED` with `approvalStatus: 'PENDING'`.
  - Executive `APPROVE` requires verified supporting KYC/registration document references (`verificationStatus === 'VERIFIED'`) and passes anti-self-approval checks.
  - Supports executive `SUSPEND` and `REACTIVATE` controls.
- **Work Package Assignments (`assignContractorWorkPackage`)**:
  - Strictly blocks assigning work packages to `PENDING`, `REJECTED`, or `SUSPENDED` vendors.
  - Links contract reference, schedule, and project milestones while tracking real defect counts and delay days (zero fabricated star ratings).
- **Financial Isolation Invariant**: Every `ContractorAssignment` enforces `createsFinancialLedgerEntry: false` — contractor tracking never generates commission entries or mutates Chapter 8 financial ledgers.
