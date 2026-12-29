# AJA Real Estate (`ajarealventures`) — Phase 29, Stage 29.8 Release Dependency Graph

```text
[Technical Prerequisites: FE 151/151 + BE 24/24 + Rules 16/16 + Emulator 6/6]
   ├──> [Path A: Restricted Public Release]
   │       └──> DEC-02 (Legal/RERA/DPDP/Content)
   │             └──> GOV-05 (Deployment Auth)
   │                   └──> Deploy Rules + Hosting (dist/)
   │                         └──> Public Smoke Validation
   │
   └──> [Path B: Full Financial Production Activation]
           └──> DEC-01 (Owner 0% Same-Rank) + DEC-02 (Legal) + DEC-03 (CA + Bank SOP)
                 └──> GOV-04 (Chairman Bootstrap) + GOV-05 (Deployment Auth)
                       └──> Deploy Rules/Indexes + Backend (Cloud Run) + UI Wiring
                             └──> Financial Smoke & Audit Reconciliation
```
