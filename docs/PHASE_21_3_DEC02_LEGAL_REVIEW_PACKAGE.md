# AJA Real Estate (`ajarealventures`) — Phase 21, Stage 21.3 DEC-02 Legal Review Package

**Status:** `PENDING LEGAL REVIEW` (Prepared for Qualified Indian Legal Counsel — Not a Legal Opinion)

## 1. Project Facts vs. Questions Requiring Legal Determination

| Review Area | Existing Technical Fact | Legal Question for Counsel (`DEC-02`) |
|---|---|---|
| **AP RERA & RERA Act** | `publicProjection.ts` displays `reraNumber` with `VerificationStatus` | Confirm AP RERA project/agent registration requirements and mandatory website disclosures |
| **Direct-Selling Rules (2021)** | No recruitment-only rewards; differential commission on verified property sales only | Confirm regulatory classification & compliance under Consumer Protection (Direct Selling) Rules |
| **DPDP Act & Enquiry Consent** | `ContactEnquiryForm.tsx` requires consent checkbox; no public CRM read access | Approve privacy notice, consent wording, and data retention schedule |
| **Company & Leadership Info** | `chapter4PublicContent.ts` marks address/phone/email/CIN/GSTIN/bios as `PENDING_VERIFICATION` | Supply verified corporate registration numbers, address, and approved leadership copy |
| **Educational Simulators** | `DifferentialSimulator` & `EmiCalculator` run local illustrative math | Approve disclaimers or confirm removal from public release |
| **Booking & Payment Disclosures** | `PlotBookingModal` & `POST /api/v1/payments/claims` create `PENDING` records only | Approve booking terms, non-binding enquiry language, and refund/cancellation policy |

**Counsel Sign-Off:** `_________________________` | **Bar / Registration No.:** `_____________` | **Date:** `_____________`
