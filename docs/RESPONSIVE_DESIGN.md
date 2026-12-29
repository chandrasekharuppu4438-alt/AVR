# AJA Real Estate — Responsive Web Design (Submodule 3.6)

## Breakpoint Specification
| Tier | Range | Primary Test Viewport | Layout Adaptation |
|---|---|---|---|
| **Mobile** | `320px–767px` | `375 × 812` | Single-column stack, slide-out mobile nav drawer (`lg:hidden`), horizontally scrollable tables, sticky header with compact controls |
| **Tablet** | `768px–1023px` | `768 × 1024` | 2-column KPI & card grids, mobile/tablet drawer, balanced form rows |
| **Desktop** | `1024px–1439px` | `1366 × 768` | Persistent collapsible sidebar (`252px` expanded / `72px` compact), 3–4 column grids, full table density |
| **Large Desktop** | `1440px+` | `1920 × 1080` | Centered `max-w-[1280px]` readable container, generous outer margins, zero stretched cards |

## Overflow & Ergonomic Controls
- `body { overflow-x: clip; }` prevents unintended horizontal page jitter.
- Every dense table renders inside `<div className="overflow-x-auto">` (`DataTable` primitive).
- Interactive buttons and links use `whitespace-nowrap` and `shrink-0` to avoid awkward two-line wrapping in headers.
- Mobile drawer enforces `max-w-[82vw]` so the dimmed backdrop remains tappable.
- Forms collapse cleanly from `md:grid-cols-2` to single column on narrow viewports.
