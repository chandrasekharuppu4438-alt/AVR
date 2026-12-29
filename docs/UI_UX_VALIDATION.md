# AJA Real Estate — UI/UX Prototyping & Design Validation (Submodule 3.9)

## Integrated Design System Showcase
Rather than building a disconnected mockup, Chapter 3 integrates the live validation workbench directly inside the authenticated/role-preview portal at **Member Portal → Ch.3 Design System** (`src/components/portal/tabs/DesignSystemTab.tsx`).

### Showcase Coverage
- Brand Identity (`BrandWordmark` expanded + compact monogram)
- UX Principles & all 9 Chapter 3 submodules (`3.1`–`3.9`)
- Live Dark / Light theme toggle preview
- Interactive Component Playground:
  - Buttons (all 5 variants + loading + disabled + tooltip icon button)
  - KPI `StatCard`, `Badge`, and `StatusDot` tokens
  - Accessible forms (`Input`, `DateField`, `Select`, `RadioGroup`, `Textarea`, `Checkbox`) with live inline validation error
  - Overlays & Navigation (`ModalDialog`, `ConfirmDialog`, `Drawer`, `DropdownMenu`, `SearchInput`, `Pagination`, `Breadcrumbs`, `Tabs`)
  - Feedback states (`Skeleton`, `EmptyState`, `ErrorState`, `ToastStack`)
- Live calculated WCAG 2.2 AA contrast audit table
- Typography scale & responsive breakpoint matrix (`375×812`, `768×1024`, `1366×768`, `1920×1080`)
- Permission-aware navigation matrix across all 5 roles
- Accessibility checklist (`A11Y-01`–`A11Y-08`)
- CSV (`aja-chapter3-design-tokens.csv`), JSON (`aja-chapter3-design-system.json`), and print exports

## Validation Checklist & Honest Scope
- **Automated (Executed)**: Unit/contract tests covering Ch. 1, Ch. 2, and Ch. 3 (`npx tsx --test tests/chapter1.test.ts tests/chapter2.test.ts tests/chapter3.test.ts`), Firebase rules ESLint (`npx eslint firestore.rules`), TypeScript (`tsc --noEmit`), and Vite production build (`vite build`).
- **Not Executed in Headless Browser**: Automated visual screenshot diffs at `375×812`, `768×1024`, `1366×768`, `1920×1080` and axe-core DOM scans require a browser runner (not installed in this container). Responsive CSS rules and overflow guards are verified statically in code.
