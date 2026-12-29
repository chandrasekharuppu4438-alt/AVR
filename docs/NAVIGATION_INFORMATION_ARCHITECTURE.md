# AJA Real Estate — Navigation & Information Architecture (Submodule 3.5)

## Single Source of Truth
`src/lib/navigationConfig.ts` centralizes both Public Website links (`PUBLIC_NAV_LINKS`) and permission-aware Portal navigation (`PORTAL_NAV_DEFINITIONS`).

## Public Website Navigation
1. **3D Masterplan** (`#masterplan`)
2. **Ventures** (`#ventures`)
3. **Commission** (`#commission`)
4. **EMI Planner** (`#financing`) — preserves existing section anchor
5. **Contact** (`#contact`)
6. Primary CTA: **Member Portal** (opens authenticated/role-scoped portal)

## Permission-Aware Portal Navigation (Grouped)
- **Core**: Overview, 3D Masterplan, Ventures / Properties, Plot Inventory
- **Operations**: Members & KYC, CRM Leads, Bookings, Payments
- **Finance & Network**: Commissions, Wallets & Payouts, Hierarchy Tree, Promotions, Targets & Rewards, Executive Reports, EMI Planner, Notifications
- **Governance & Specs**: Cadre Settings, Audit Logs, SRS & Ch.1 Scope, Ch.2 Architecture, Ch.3 Design System, 30-Ch Blueprint

### Role Visibility Summary
| Role | Access Scope |
|---|---|
| `CHAIRMAN` | Full 22-module executive visibility including Audit Logs, Cadre Settings, and Governance Specs |
| `SENIOR_MANAGEMENT` | Full operational, financial, and governance access |
| `MANAGER` | Team operations, inventory, leads, bookings, reports, and specs (no Audit Logs or Cadre Settings) |
| `AGENT` | Personal dashboard (`My Dashboard`), `My Leads`, `My Team`, `Properties`, `Bookings`, `My Commission`, `My Performance`, EMI, Notifications |
| `CUSTOMER` | Focused buyer portal (`My Profile & Home`, 3D Masterplan, `My Properties`, Inventory, `My Bookings`, `Payment History`, EMI Planner, Notifications) — strictly hides executive, commission, and audit views |

## Route Safety Note
Switching the UI Role View to a role without access to the currently open tab automatically returns to `overview`. Note: UI navigation hiding is a UX safeguard only; actual data security remains enforced by Firebase Auth & `firestore.rules`.
