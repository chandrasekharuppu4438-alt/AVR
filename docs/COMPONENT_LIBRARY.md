# AJA Real Estate — Reusable Component Library (Submodule 3.4)

## Source Files
- `src/components/ui/index.tsx` — Centralized accessible TypeScript UI primitives.
- `src/components/shared/BrandWordmark.tsx` — Swappable AJA wordmark & monogram.
- `src/components/shared/ToastStack.tsx` — Live-region toast notification stack (reused & preserved).
- `src/components/shared/DocumentPrintModal.tsx` — Printable statement overlay (preserved).
- `src/components/shared/EmiCalculator.tsx` — Reusable EMI planner (preserved).

## Component Inventory
| Component | Category | Variants / Props | Accessibility Support |
|---|---|---|---|
| `Button` | Action | `primary`, `secondary`, `outline`, `ghost`, `destructive`, `loading`, `disabled` · `sm/md/lg` | Native button, `aria-busy` on loading, visible focus |
| `IconButton` | Action | Same variants + mandatory `label` | `aria-label` & `title` |
| `Input` / `DateField` | Form | `label`, `hint`, `error`, `required`, `disabled` | `htmlFor`, `aria-invalid`, `role="alert"` |
| `Textarea` | Form | `label`, `error`, `required`, `rows` | Linked label & alert error |
| `Select` | Form | `label`, `options[]`, `error` | Native keyboard support & ARIA error |
| `Checkbox` / `RadioGroup` | Form | `label`, `legend`, `options[]` | `fieldset`/`legend` grouping |
| `SearchInput` | Form | `onClear`, `placeholder` | `type="search"` & clear button label |
| `Card` / `StatCard` | Data | `default`, `accent`, `success`, `warning`, `error` | Clean heading order & `tabular-nums` |
| `Badge` / `StatusDot` | Data | `neutral`, `accent`, `success`, `warning`, `error`, `info` | Text paired with color (no color-only state) |
| `DataTable` | Data | Responsive horizontal scroll wrapper | `sr-only` caption, `scope="col"` headers |
| `ModalDialog` / `ConfirmDialog` | Overlay | Standard & destructive confirmation | `role="dialog"`, `aria-modal`, Escape close |
| `Drawer` | Overlay | Slide-over detail panel | `role="dialog"`, `aria-modal`, Escape close |
| `Tabs` | Navigation | Controlled tab bar | `role="tablist"`, `aria-selected` |
| `DropdownMenu` | Navigation | Controlled action menu | `aria-haspopup="menu"`, `aria-expanded`, Escape close |
| `Tooltip` | Navigation | Hover + keyboard focus tooltip | `role="tooltip"` |
| `Breadcrumbs` | Navigation | Interactive trail | `nav aria-label`, `aria-current="page"` |
| `Pagination` | Navigation | Previous / Next with disabled edges | `nav aria-label`, disabled controls |
| `FilterBar` | Navigation | Responsive wrapping toolbar | Semantic layout spacing |
| `Skeleton` / `EmptyState` / `ErrorState` | Feedback | Pulse placeholder, empty CTA, error retry | `aria-hidden` skeleton, `role="alert"` error |

## Extension Rule
New feature tabs should import primitives from `src/components/ui` rather than duplicating ad-hoc button/dialog/form markup.
