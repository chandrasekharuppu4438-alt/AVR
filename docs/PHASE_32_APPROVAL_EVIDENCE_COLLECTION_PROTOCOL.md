# PHASE 32 — APPROVAL EVIDENCE COLLECTION PROTOCOL

**Project:** AJA Real Estate (`ajarealventures`)  
**Repository:** `AVR/`

---

## 1. Eight-Step Evidence Intake & Verification Procedure

1. **Package Dispatch:** Authorized stakeholder receives the relevant Phase 32 review package only after explicit user authorization to send.
2. **Stakeholder Review:** Stakeholder reviews all scope items, questions, and conditions without modification to underlying code or financial formulas.
3. **Formal Decision:** Stakeholder supplies an explicit `APPROVED`, `APPROVED WITH CONDITIONS`, `REJECTED`, or `DEFERRED` / `REQUEST CHANGES` decision.
4. **Authorized Evidence Delivery:** Supporting evidence (signed PDF/scan, legal opinion, CA memo, offline verification attestation) is received through an authorized channel. (Sensitive IDs/bank numbers must remain off-repo.)
5. **Authenticity & Relevance Check:** Authorized reviewer verifies signatory authority, date, scope alignment (Path A vs. Path B), and completeness against the package questions.
6. **Result Recording:** Reviewer records the outcome, date, non-sensitive reference ID, and any mandatory conditions in the relevant register.
7. **Evidence-Backed Register Update:** The approval register status is updated **only** when genuine supporting evidence substantiates the transition.
8. **Condition Visibility:** Any unresolved conditions, expiries, or follow-up actions remain explicitly visible and continue to block release until closed.

---

## 2. Allowed Evidence States

| State | Meaning |
|---|---|
| `NOT REQUESTED` | Package prepared locally; not yet dispatched to stakeholder |
| `REQUESTED` | Dispatched to stakeholder via authorized channel; awaiting response |
| `RECEIVED` | Response/file received; not yet reviewed for completeness |
| `UNDER REVIEW` | Authenticity, scope, and conditions are being verified |
| `ACCEPTED` | Genuine, complete, signed evidence verified by authorized reviewer |
| `REJECTED` | Stakeholder rejected or evidence failed verification |
| `EXPIRED` | Previously accepted evidence exceeded its validity window |
| `BLOCKED` | Cannot proceed due to missing prerequisite or unresolved blocker |

> **Core Rule:** A file being present in the repository or inbox does **not** automatically mean the decision is `ACCEPTED`.
