# Submodule 12.9 — Post-Launch Monitoring, Maintenance & Release Runbook

## Scheduled Maintenance Cadence (`POST_LAUNCH_MAINTENANCE_RUNBOOK`)
- **DAILY**: Verify payment reconciliation queue, UTR payout settlements, and Firestore daily read/write utilization.
- **WEEKLY**: Export checksummed `AJA_WORKSPACE_BACKUP_V1` JSON backup and validate FNV-32 integrity checksum.
- **MONTHLY**: Re-run 10-point security audit, 5-column QA proof, and review DPDP privacy & AP RERA filing dates.
- **QUARTERLY**: Audit Firebase Auth roles, rotate server-side secrets in Secret Manager, and review CA TDS/GST filings.

## Formula-Safe Export & Printable Dossier
`buildLaunchReadinessCsv` sanitizes all Go-Live gate rows against CSV formula injection, and `DeploymentBackupPanel` provides one-click `window.print()` for board Go-Live sign-off packs.
