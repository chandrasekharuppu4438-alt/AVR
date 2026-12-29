# Interactive Organizational Tree & Span-of-Control Visualization (Chapter 9.4)

## 1. Role-Scoped Organizational Tree (`OrgTreeExplorerPanel.tsx`)

The interactive tree renders the multi-level AJA sales hierarchy from Chairman Club (`CC`) down to Marketing Member (`MM`), respecting role visibility boundaries:
- **`CHAIRMAN` & `SENIOR_MANAGEMENT`**: Full enterprise tree rooted at `CC`.
- **`MANAGER`**: Tree rooted at the manager's own node showing their complete direct and indirect downline.
- **`AGENT`**: Scoped personal node and direct downline summary.
- **`CUSTOMER`**: Defensively blocked at the hub level (`AgentNetworkHubTab.tsx`).

## 2. Span-of-Control & Tree Controls

Each node row displays:
- Cadre rank, full name, unique `AJA######` ID, title, city, KYC status, and account status.
- Direct downline count and total downline count (`Direct / Team`) in tabular numerals.
- Personal verified sales volume in INR (`formatINR`).
- Non-intrusive typographic indicator whenever a `MissingCadreGap` exists between the node and its immediate sponsor.
- Expand/collapse per branch plus global **Expand All** / **Collapse** toolbar controls.

## 3. Search, Filters & Upline Inspector

- Real-time search across member name, `AJA######` ID, and city.
- Filter dropdowns for all 9 `CadreRank` tiers and KYC verification states (`VERIFIED`, `PENDING`, `REJECTED`).
- Clicking any node opens the right-hand **Upline Chain & Roll-Up Inspector**, displaying the complete ordered commission & reporting upline chain (`L0` through root) and any missing-cadre differential roll-up notes.
