# Chapter 6.4 — Lead Assignment and Agent Allocation

## 1. Allocation Modes
`src/lib/crm/crmAssignment.ts` and `src/components/portal/crm/AssignmentPanel.tsx` implement three governed allocation strategies:
1. **Manual Assignment (`MANUAL`)**: Authorized assigner selects a specific eligible agent with a documented reason and optional notes.
2. **Workload-Balanced (`WORKLOAD`)**: `selectWorkloadBalancedAgent` chooses the available agent with the lowest active lead utilization ratio (`activeLeads / maxActiveLeads`), respecting each agent's configured capacity cap.
3. **Round-Robin (`ROUND_ROBIN`)**: `selectRoundRobinAgent` rotates deterministically by earliest `lastAssignedAt` timestamp across eligible, available agents under their active-lead cap.

## 2. Hierarchy, Eligibility & Governance Rules
`canAssignToAgent` (`src/lib/crm/crmPermissions.ts`) and `executeLeadAssignment` (`src/lib/crm/crmAssignment.ts`) strictly enforce:
- **Authorized Assigners Only**: Only `CHAIRMAN`, `SENIOR_MANAGEMENT`, and `MANAGER` can assign or reassign leads. `AGENT` and `CUSTOMER` roles are blocked.
- **Active Account Requirement**: Suspended or inactive agents (`accountStatus !== 'ACTIVE'`) cannot receive leads.
- **Chairman Club (CC) & Customer Exclusion**: `CC` governance accounts and `CUSTOMER` accounts are excluded from operational lead allocation.
- **Manager Team Boundary**: Managers may only assign leads within their own BFS reporting downline (`getAuthorizedTeamMemberIds`). Cross-team assignments are rejected.
- **Availability & Capacity Cap**: Agents marked unavailable (`availableForLeads: false`) or at/above `maxActiveLeads` are blocked from allocation.
- **Reassignment Accountability**: Reassigning an already-owned lead requires a documented reason (minimum 4 characters).
- **Late-Stage Approval Gate**: Reassigning leads in `NEGOTIATION` or `BOOKING_IN_PROGRESS` by a Manager creates a `PENDING_APPROVAL` assignment record requiring Chairman or Senior Management approval (`approvePendingAssignment`) before ownership transfers.

## 3. Immutable Assignment History & Zero-Commission Guarantee
- Every assignment generates an immutable `LeadAssignmentRecord` (`ASGN-XXXX`), appends a `LEAD_ASSIGNED` / `LEAD_REASSIGNED` event to `CustomerInteractionRecord`, writes a `CrmAuditRecord`, and dispatches an in-app `CRMNotification` (`channel: 'IN_APP'`).
- `commissionAwarded` is strictly typed as `false`. Assigning or reassigning a lead never awards or modifies commission eligibility.
