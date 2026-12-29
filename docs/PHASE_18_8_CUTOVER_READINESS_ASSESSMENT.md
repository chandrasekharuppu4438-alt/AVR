# AJA Real Estate (`ajarealventures`) — Phase 18, Stage 18.8 Cutover Readiness Assessment

## 1. Feature-by-Feature Cutover Matrix

| Feature | Classification | Rationale |
|---|---|---|
| Public Homepage, About, Company, Contact, Services, Leadership, Legal, 404 | **A. TECHNICALLY ISOLATABLE** | Static/sanitized informational content; zero financial backend dependency |
| Public Venture & Property Discovery, Search, Filter, Compare | **A. TECHNICALLY ISOLATABLE** | `publicProjection.ts` strips rate columns & PII |
| General Contact Enquiry Form (`ContactEnquiryForm`) | **B. CONDITIONALLY ISOLATABLE** | Technically isolated, but requires `DEC-02` DPDP consent & RERA disclaimer review |
| Educational Differential Simulator & EMI Planner | **B. CONDITIONALLY ISOLATABLE** | Local UI math only; requires `DEC-01`/`DEC-02` copy disclaimer |
| Plot Booking Modal (`PlotBookingModal`), Portal Financial Tabs, Payment Verification, Commission, Wallet, Settlement, Payout | **C. BLOCKED** | Depends on unresolved `DEC-01`, `DEC-02`, `DEC-03`, `GOV-04`, `GOV-05` |

## 2. Proposed Restricted Cutover Scope (Requires Explicit `GOV-05` Approval)
- **Include:** Informational public website (`PublicWebsite.tsx`) with RERA/non-binding enquiry disclaimers.
- **Exclude / Keep Disabled:** `PlotBookingModal`, `DashboardPortal` financial/admin mutations, backend financial/payout execution, and any live payment/bank integration.
- *Note: Technical isolation does not constitute legal authorization to market, sell, allocate, or broker real estate.*
