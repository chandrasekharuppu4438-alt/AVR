# AJA Real Estate (`ajarealventures`) — Phase 21, Stage 21.7 External Review Evidence Index

| Reviewer | Package & Referenced Docs | Available Technical Evidence | Missing External Evidence |
|---|---|---|---|
| **1. Legal Counsel (`DEC-02`)** | `PHASE_21_3`, `PHASE_19_1`, `PHASE_19_2`, `RERA_LEGAL_DIRECT_SELLING_REGISTER.md` | Sanitization (`publicProjection.ts`), consent validation (`chapter4.test.ts`), DPDP/RERA register | Written legal/RERA/Direct-Selling/DPDP opinion & verified corporate/leadership details |
| **2. Chartered Accountant (`DEC-03`)** | `PHASE_21_4`, `PHASE_15_4_COMMISSION_LEDGER_DESIGN.md`, `PHASE_15_5_PAYOUT_WORKFLOW.md` | Integer paise `moneyMath.ts`, `commissionEngine.ts`, Emulator reconciliation (`stage15_4` & `stage15_5`) | Signed CA TDS/GST memo & independent bank verification SOP |
| **3. Business Owner (`DEC-01`)** | `PHASE_21_2`, `DECISION_REGISTER.md`, `commissionEngine.ts` | Benchmark 5-column & `0%` same-rank tests (`chapter1.test.ts`) | Signed owner resolution confirming same-rank `0%` policy |
| **4. Identity Authority (`GOV-04`)** | `PHASE_21_5`, `CHAIRMAN_PROVISIONING_RUNBOOK.md`, `firestore.rules` | Locked `/admins`, dual `/roles` + `/members` rules (`16/16` Emulator tests) | Offline Chairman identity verification & Console bootstrap |
| **5. Deployment Approver (`GOV-05`)** | `PHASE_21_6`, `PHASE_19_5`, `PHASE_19_7_RESTRICTED_CUTOVER_RUNBOOK.md` | Clean `vite build` (`0` maps, `0` secrets), regression (`151/151` FE, `24/24` BE, `6/6` Emulator) | Signed `GOV-05` deployment authorization |
