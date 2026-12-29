# AJA Real Estate — Frontend Architecture (Submodule 2.2)

## Technology Stack
- **Framework**: React `19.0.1` + TypeScript (`strict` / ES2022)
- **Bundler**: Vite `8.3.0` (`@vitejs/plugin-react`, `@tailwindcss/vite`)
- **Styling**: Tailwind CSS v4 with obsidian (`#090B0E`) & champagne gold (`#C9A45C`) tokens in `src/index.css`
- **3D Visualization**: Three.js (`Masterplan3D.tsx`) for interactive estate plot layouts
- **Charts & Data Viz**: Recharts (`ReportsTab.tsx`, `EmiCalculator.tsx`)
- **Icons**: `lucide-react`

## Directory Structure
```text
src/
├── components/
│   ├── portal/
│   │   ├── CloudSyncCard.tsx        # Two-way Firestore sync controls
│   │   ├── DashboardPortal.tsx      # Unified sidebar shell & role switcher
│   │   └── tabs/                    # Feature-scoped operational tabs
│   │       ├── ArchitectureTab.tsx  # Ch. 2 interactive architecture console
│   │       ├── FinanceHierarchyTabs.tsx
│   │       ├── MembersKycTab.tsx
│   │       ├── NotificationsTab.tsx
│   │       ├── OperationsTabs.tsx
│   │       ├── OverviewTab.tsx
│   │       ├── ReportsTab.tsx       # Executive Reports & Reconciliation
│   │       ├── RequirementsTab.tsx  # Ch. 1 SRS & Scope workbench
│   │       └── TargetsRewardsTab.tsx
│   ├── public/
│   │   └── PublicWebsite.tsx        # Public editorial landing site & EMI
│   ├── shared/
│   │   ├── DocumentPrintModal.tsx   # Allotment Letter, Receipt, Statement
│   │   ├── EmiCalculator.tsx        # Reusable plot EMI planner
│   │   ├── ErrorBoundary.tsx        # Runtime + FirestoreErrorInfo boundary
│   │   └── PlotBookingModal.tsx
│   └── three/
│       └── Masterplan3D.tsx         # Interactive 3D plot inventory canvas
├── context/
│   ├── AjaStoreContext.tsx          # Local domain ledger & cloud merge
│   └── FirebaseAuthContext.tsx      # Google Sign-In & auth lifecycle
├── data/                            # Structured seeds & Ch. 1/2 specs
├── lib/                             # Pure engines, sync, exports, contracts
└── types/aja.ts                     # Shared TypeScript domain contracts
```

## State Management & Data Sync
- **`AjaStoreContext`**: Holds operational entities (ventures, plots, members, leads, bookings, payments, commissions, wallet transactions, payouts, targets, rewards, notifications, audit logs). Persists offline demo state in `localStorage` under `aja_real_estate_state_v1`.
- **`FirebaseAuthContext`**: Manages Google Sign-In popup auth state, exposes `user`, and wires `ensureUserAndWorkspace` / `pushSnapshotToCloud` / `pullCloudWorkspaceData`.
- **No Duplicate Stores**: Remote Firestore records merge cleanly into React context without overwriting immutable local records or triggering redundant re-renders.

## Design System & Print Discipline
- Luxury dark theme (`#090B0E` canvas, `#101318` elevated surfaces, `#C9A45C` accent, `#F4F1EA` primary text).
- Mandatory `tabular-nums` on all monetary, area, percentage, and plot count columns.
- Dedicated `@media print` stylesheet targets `#aja-printable-doc` for clean PDF/paper statements.
- Responsive drawer navigation for mobile viewports (`lg:hidden`).
