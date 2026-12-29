# Submodule 11.6 — Enterprise Executive BI & Cross-Domain KPI Synthesis

## Deterministic Synthesis (`src/lib/governance/executiveBiService.ts`)
`buildExecutiveBiSnapshot` computes real-time venture-level and enterprise-wide KPIs strictly from authoritative workspace state:
- Inventory mix (`soldPlots`, `reservedPlots`, `availablePlots`, sell-through %)
- CRM conversion (`convertedLeads / totalLeads`)
- Active bookings agreement value vs verified collections (`collectionRatioPercent`)
- Differential commission liability (strictly excluding `REVERSED` rows and `CC` rank)
- Active KYC-verified agents and open legal compliance gates

No artificial growth projections or hardcoded KPI multipliers are used.
