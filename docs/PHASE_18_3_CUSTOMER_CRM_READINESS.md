# AJA Real Estate (`ajarealventures`) — Phase 18, Stage 18.3 Customer Experience & CRM Readiness

## 1. Inspected Implementation & Verification
- **Enquiry Form (`ContactEnquiryForm.tsx`):** Enforces required fields, format bounds, message length limits, and explicit consent (`chapter4.test.ts`).
- **CRM Validation & Isolation (`chapter6.test.ts`):** `9/9` Chapter 6 tests passed covering customer validation, normalization, manual-review duplicate detection, idempotency key, CSV formula sanitization, and RBAC privacy isolation.
- **Public-to-CRM Boundary:** Public enquiry submission does not grant read access to internal `/workspaces/ws_aja_org/leads` or `/customers` (`firestore.rules` enforces `allow list, get: if false` for unauthenticated users and strict hierarchy scoping for authenticated members).
- **Remaining Dependency:** DPDP Act privacy notice, retention schedule, and formal customer consent wording require `DEC-02` legal review.
