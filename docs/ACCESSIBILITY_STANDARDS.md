# AJA Real Estate — Accessibility Standards (Submodule 3.8)

## Target Standard
**WCAG 2.2 Level AA** (pragmatic engineering alignment across public website and operational portal).

## Implemented Controls
| ID | WCAG | Control | Implementation |
|---|---|---|---|
| A11Y-01 | `2.4.1` | Skip-to-main-content links | `PublicWebsite.tsx` (`#top`) & `DashboardPortal.tsx` (`#portal-main`) |
| A11Y-02 | `1.4.3` | Text contrast `>= 4.5:1` across dark & light tokens | Audited mathematically in `src/lib/designTokens.ts` & `tests/chapter3.test.ts` |
| A11Y-03 | `2.4.7` | High-visibility `:focus-visible` outlines | Global `2px solid var(--aja-accent)` with `outline-offset: 2px` in `src/index.css` |
| A11Y-04 | `2.1.1` | Keyboard Escape handling | `ModalDialog`, `ConfirmDialog`, `Drawer`, `DropdownMenu` close on `Escape` |
| A11Y-05 | `3.3.1` | Accessible form validation errors | `Input`, `Textarea`, `Select` bind `aria-invalid`, `aria-describedby`, and `role="alert"` |
| A11Y-06 | `2.3.3` | Reduced motion support | `@media (prefers-reduced-motion: reduce)` in `src/index.css` |
| A11Y-07 | `1.3.1` | Semantic HTML landmarks & table headers | `header`, `nav`, `main`, `aside`, `footer`, `Breadcrumbs`, `DataTable` (`sr-only` caption + `scope="col"`) |
| A11Y-08 | `1.4.1` | No color-only status meaning | `Badge` & `StatusDot` always pair visible text labels with color cues |

## Known Accessibility Backlog (Honest Scope)
- Full keyboard **focus trap** and **focus return to trigger** for nested dialogs (`2.4.3`) is documented as future polish when automated Playwright/axe-core browser testing is added.
- Three.js 3D Masterplan canvas relies on paired list/table inventory views (`Plot Inventory` tab) as its accessible non-WebGL equivalent.
