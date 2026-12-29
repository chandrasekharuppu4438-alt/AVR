# Sponsor Mapping & Anti-Cycle Hierarchy Graph Engine (Chapter 9.3)

## 1. Unified Member Key Resolution

`src/lib/hierarchy/hierarchyGraphService.ts` resolves member keys uniformly across both human-readable `memberId` (`AJA000008`) and internal `id` (`mem-8`) fields via `resolveMemberByKey`, ensuring complete compatibility with `AjaStoreContext`, `BookingContext`, and `FinancialContext`.

## 2. Deterministic Graph Traversal

- **`getDirectChildren(members, sponsorKey)`**: Returns deduplicated direct downline members linked to the sponsor.
- **`getAllDescendants(members, rootKey)`**: Cycle-resistant Breadth-First Search (BFS) computing the complete direct + indirect downline team.
- **`getUplineChain(members, startKey)`**: Climbs from the member up to the root (`CC`), tracking visited nodes and flagging `cycleDetected` if corrupted data ever contains a loop.

## 3. Strict Anti-Cycle Validation (`wouldCreateHierarchyCycle`)

Before any onboarding or sponsor transfer is accepted, the graph engine blocks:
1. **Self-Sponsorship**: `targetMemberId === proposedSponsorId`.
2. **Descendant-as-Sponsor Loops**: `proposedSponsorId` appearing anywhere inside `getAllDescendants(members, targetMemberId)`.

`detectHierarchyCycles(members)` performs a full-graph sweep used by the Chapter 9.8 Compliance Audit runner.

## 4. Missing-Cadre Differential Roll-Up Transparency

`detectMissingCadreGapForMember` compares each member's cadre level (`DEFAULT_CADRE_CONFIG[rank].level`) against their immediate sponsor's level. Whenever intermediate tiers are skipped (for example, an `MM` sponsored directly by a `GM`, skipping `SMM` and `DGM`), the engine records a structured `MissingCadreGap` explaining how the differential commission transparently rolls up to the qualified higher cadre (or remains retained by the company when the immediate upline is `CC` at `0%`).
