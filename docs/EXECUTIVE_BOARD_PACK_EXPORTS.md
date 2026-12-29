# Submodule 11.9 — Executive Board Pack & Formula-Safe Exports

## Formula-Safe CSV Generators
All Chapter 11 exports (`buildExecutiveBiCsv`, `buildLegalRegisterCsv`, `buildAuditTrailCsv`) sanitize every cell through `sanitizeCsvCell` to neutralize leading `=`, `+`, `-`, `@`, tab, and carriage-return characters against spreadsheet formula injection.

## Board Pack Print Support
Executives can print clean board-ready summaries directly from `ExecutiveBiAuditPanel` via `window.print()` alongside downloadable CSV packs for offline legal/financial review.
