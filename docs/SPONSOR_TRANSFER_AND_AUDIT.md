# Governed Sponsor Transfer & Hierarchy Reassignment Workflow (Chapter 9.5)

## 1. Maker-Checker Governance Model (`src/lib/hierarchy/sponsorTransferService.ts`)

Reassigning a member's sponsor directly impacts future reporting lines and differential commission routing. Chapter 9 enforces strict maker-checker controls:
- **Initiation**: `MANAGER` (own downline only), `SENIOR_MANAGEMENT`, and `CHAIRMAN` may submit a `SponsorTransferRequest` with a mandatory written governance justification (≥ 8 characters).
- **Approval / Rejection**: Exclusively `CHAIRMAN` and `SENIOR_MANAGEMENT` may approve or reject requests. `SENIOR_MANAGEMENT` cannot self-approve a transfer they requested unless escalated to `CHAIRMAN`, and no actor can approve a transfer for themselves.
- **Root Protection**: `CC` root accounts cannot be reassigned under another sponsor, and proposed sponsors must be `ACTIVE`.

## 2. Real-Time & Decision-Time Anti-Cycle Checks

Both `SponsorTransferPanel.tsx` (real-time preview) and `decideSponsorTransferRequest` (decision-time enforcement) run `wouldCreateHierarchyCycle` to guarantee that neither self-links nor descendant loops can ever be introduced even if the tree changed between request and approval.

## 3. Historical Booking `sponsorChainIds` Immutability Guarantee

Approved sponsor reassignments call `AjaStoreContext.reassignMemberSponsor(memberId, newSponsorMemberId)`, which updates **only** the member's `parentMemberId` and `sponsorId` for future bookings. All historical `Booking.sponsorChainIds` arrays remain 100% untouched (verified by `verifyHistoricalBookingChainsPreserved`), ensuring zero retroactive drift in past commission calculations, wallet ledgers, or TDS/reconciliation statements.

## 4. Immutable Audit History

Every request, approval, and rejection records actor ID, actor role, timestamp, previous sponsor, proposed sponsor, justification, and decision note, mirroring automatically into `AjaStoreContext.auditLogs`.
