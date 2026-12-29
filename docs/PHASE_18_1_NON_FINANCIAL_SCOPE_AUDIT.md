# AJA Real Estate (`ajarealventures`) — Phase 18, Stage 18.1 Non-Financial Scope Audit

## 1. Module Isolation Classification

| Module | Implementation Inspected | Data / Auth / Firestore Dependencies | Financial / Legal Dependencies | Technical Isolation |
|---|---|---|---|---|
| **Public Landing, About, Company, Contact, Services, Leadership, Legal, Confirmation, 404** | `src/components/public/PublicWebsite.tsx`, `src/pages/public/PublicSubPages.tsx`, `src/data/chapter4PublicContent.ts` | Static/local content; zero Firestore auth required | Legal/RERA copy review (`DEC-02`) before commercial marketing | **TECHNICALLY ISOLATABLE** |
| **Public Venture & Property Discovery, Search, Filter, Compare, Galleries** | `src/pages/public/DiscoveryPages.tsx`, `src/lib/publicProjection.ts`, `src/lib/propertyComparison.ts` | `projectVentureForPublic` / `projectPropertyForPublic` / `projectPlotForPublic` strip rate columns & PII | RERA project registration disclaimer (`DEC-02`) | **TECHNICALLY ISOLATABLE** |
| **General Contact Enquiry Form** | `src/components/public/forms/ContactEnquiryForm.tsx` | Form validation + consent; no internal CRM read access | DPDP consent notice review (`DEC-02`) | **CONDITIONALLY ISOLATABLE** |
| **Educational Differential Simulator & EMI Planner** | `src/components/commission/DifferentialSimulator.tsx`, `src/components/shared/EmiCalculator.tsx` | Local UI math only; zero backend writes | Shows illustrative commission/EMI figures (`DEC-01`/`DEC-02` copy review) | **CONDITIONALLY ISOLATABLE** |
| **Plot Booking Modal (`PENDING_APPROVAL` Drafts)** | `src/components/shared/PlotBookingModal.tsx`, `BookingContext.tsx` | Creates `PENDING_APPROVAL` booking draft | Must remain disabled/non-binding in non-financial cutover (`DEC-02`) | **BLOCKED** |
| **Chairman Admin, Provisioning, Commission Ledger, Wallet, Settlement, Payout, Payment Verification** | `DashboardPortal.tsx`, `FinancialContext.tsx`, `AVR/backend/src/*` | Authenticated `/roles` + `/members` + backend Admin SDK | `DEC-01`, `DEC-02`, `DEC-03`, `GOV-04`, `GOV-05` | **BLOCKED** |
