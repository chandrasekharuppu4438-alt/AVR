# Submodule 11.2 — Role-Based Governance & Privacy Isolation

## Role Matrix (`src/lib/governance/governancePermissions.ts`)
| Role | Governance Hub | Legal Sign-Off | DPDP Resolution | Executive BI | Audit Explorer | CSV Export |
|---|---|---|---|---|---|---|
| `CHAIRMAN` | Allowed | Allowed | Allowed | Allowed | Allowed | Allowed |
| `SENIOR_MANAGEMENT` | Allowed | Allowed | Allowed | Allowed | Allowed | Allowed |
| `MANAGER` | Allowed | Read-Only | Denied | Allowed | Denied | Allowed |
| `AGENT` | Denied | Denied | Denied | Denied | Denied | Denied |
| `CUSTOMER` | Denied | Denied | Denied | Denied | Denied | Denied |

## Anti-Self-Resolution Safeguard
`canActorResolvePrivacyRequest` verifies both role eligibility and that `actorName !== subjectName` so no executive can resolve their own DPDP privacy request without independent oversight.
