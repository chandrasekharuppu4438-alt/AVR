# AJA Real Estate (`ajarealventures`) — Phase 24, Stage 24.7 Secure Evidence Intake Procedure

## 1. Controlled Intake Rules
1. **Preserve Originals:** Store signed PDFs/letters in an access-restricted offline/encrypted vault outside the public Git repo (`AVR/`).
2. **Metadata-Only Reporting:** Record only filename, issuing authority, date, SHA-256 checksum (where available), and decision scope in `AVR/docs/`.
3. **Zero PII / Financial Secret Exposure:** Never copy Aadhaar, PAN, bank account numbers, signatures, or credentials into project reports or source code.
4. **Strict Validation:** Flag unsigned, incomplete, expired, or ambiguous documents as `CLARIFICATION_REQUIRED` — never `APPROVED`.
5. **No Automatic Transmission:** Never auto-upload or transmit sensitive documents to third parties.
