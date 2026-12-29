# AJA Real Estate (`ajarealventures`) — Phase 15, Stage 15.5 Authorization Matrix

| Operation | CHAIRMAN | SENIOR_MANAGEMENT (`orgUnitId`) | MANAGER (`teamId`) | AGENT (self) | CUSTOMER |
|---|---|---|---|---|---|
| Settlement Batch Create / Reconcile / Submit / Reject | Allowed | Allowed (own `orgUnitId`) | Denied (`403`) | Denied (`403`) | Denied (`403`) |
| Settlement Batch Approve | Allowed (no self-approve) | Allowed (own `orgUnitId`, no self-approve) | Denied (`403`) | Denied (`403`) | Denied (`403`) |
| Payout Request Create | Allowed (non-`CC` only) | Allowed | Allowed (self) | Allowed (self) | Denied (`403`) |
| Payout Approve / Reject / Record UTR | Allowed (no self-approve) | Allowed (own `orgUnitId`, no self-approve) | Denied (`403`) | Denied (`403`) | Denied (`403`) |
| Payout Confirm (`CONFIRMED`) | **Blocked (`422` DEC-02/03)** | **Blocked (`422` DEC-02/03)** | Denied | Denied | Denied |
