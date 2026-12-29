# AJA Real Estate — Architecture & Business Decision Register (Submodule 2.9)

| Decision ID | Topic | Status | Decision / Current Safe Default | Rationale & Next Action |
|---|---|---|---|---|
| **DEC-01** | Same-Rank Upline Commission Policy | `PENDING_CONFIRMATION` | **Disabled** (`0%` duplicate payout) | Protects pool ceiling (`<= 100%`). Owner must confirm whether same-rank uplines stay excluded or draw from retained company margin. |
| **DEC-02** | Indian Legal, RERA & Direct-Selling Compliance Review | `PENDING_CONFIRMATION` | **Mandatory Gate** prior to live payouts | Requires written Indian legal counsel review covering AP RERA project/agent filings and direct-selling compliance. |
| **DEC-03** | TDS & GST Settlement Rates | `PENDING_CONFIRMATION` | **5% illustrative TDS** withholding | Requires Chartered Accountant confirmation of applicable PAN/non-PAN TDS section, GST invoicing rules, and payout cycle. |
| **DEC-04** | Production Backend Database Consolidation | **`RESOLVED` (Ch. 2)** | **Firebase-First (Firebase Firestore)** | Single authoritative cloud DB (`protean-cairn-24flp` / `ai-studio-ajarealestate-c985159f-cf25-4c3f-8ac0-b0099a3d8111`). Eliminates MongoDB Atlas duplication, dual-DB drift, and double operational cost. Admin SDK backend requires upgrading off Starter Tier to user-owned GCP project. |

## Change Control Rule
No decision marked `PENDING_CONFIRMATION` may be relaxed in code, `firestore.rules`, or payout calculations until explicit written approval is recorded from the business owner.
