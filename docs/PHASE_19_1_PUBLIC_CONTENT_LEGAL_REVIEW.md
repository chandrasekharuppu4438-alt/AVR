# AJA Real Estate (`ajarealventures`) — Phase 19, Stage 19.1 Public Content & Legal Review

## 1. Inspected Implementation
- `src/components/public/PublicWebsite.tsx`, `src/pages/public/PublicSubPages.tsx`, `src/pages/public/DiscoveryPages.tsx`, `src/data/chapter4PublicContent.ts`.
- `COMPANY_PUBLIC_PROFILE` and `LEADERSHIP_SLOTS` explicitly avoid fabricated corporate registration numbers, street addresses, phone lines, emails, or executive biographies (`officeAddressStatus: 'PENDING_VERIFICATION'`, `isVerified: false`).

## 2. Content Requiring `DEC-02` Legal Review
- Corporate identity fields (`officeAddressDisplay`, `contactPhoneDisplay`, `contactEmailDisplay`, `registrationNote`) must be populated with verified corporate details before public launch.
- Venture RERA numbers, property descriptions, availability labels, and non-binding enquiry / EMI disclaimers require AP RERA & Indian legal counsel review (`DEC-02`).
- Public `DifferentialSimulator` and `PlotBookingModal` entry points on `PublicWebsite.tsx` should remain disabled or gated until `DEC-01`/`DEC-02` sign-off.
