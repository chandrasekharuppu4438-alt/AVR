# AJA Real Estate — Dashboard Layout & UX (Submodule 3.7)

## Unified Portal Shell (`src/components/portal/DashboardPortal.tsx`)
1. **Skip Link**: `<a href="#portal-main">` bypasses sidebar chrome for keyboard users.
2. **Collapsible Desktop Sidebar**: Toggles between `252px` labeled groups + `BrandWordmark` and `72px` monogram icon rail.
3. **Mobile Navigation Drawer**: Accessible slide-over dialog (`role="dialog"`, `aria-modal="true"`) matching active role permissions.
4. **Sticky Top Header**:
   - Mobile hamburger button (`aria-expanded`)
   - Interactive `Breadcrumbs` (`Portal / Group / Active Tab`)
   - Theme switcher (`Sun` / `Moon` — dark/light persistent toggle)
   - Firebase Auth **Sign In / Cloud Connected** status button
   - Unread Notifications Bell with `tabular-nums` counter badge
   - Role View selector (with safe redirect if current tab is unauthorized for chosen role)
5. **Main Content Column**: `max-w-[1280px]`, consistent responsive horizontal padding (`px-4 sm:px-6 lg:px-8`).
6. **Quiet Branded Footer**: Displays `BRAND_IDENTITY.documentFooter` and design-system reference.

## Preserved Core Dashboards & Flows
- **Executive Reports & Reconciliation (`ReportsTab`)**: Stacked venture inventory mix chart, 5-column rate pool exposure, TDS/cash reconciliation, CSV export, and print view remain fully connected to live store state.
- **EMI Planners**: Both public (`PublicWebsite` → `#financing`) and portal (`tab === 'emi'`) planners remain intact.
- **Governance Modules**: Chapter 1 SRS (`RequirementsTab`), Chapter 2 Architecture + Config Readiness (`ArchitectureTab`), and Chapter 3 Design System (`DesignSystemTab`) coexist cleanly.
