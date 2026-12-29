# AJA Real Estate — Color Palette & Typography (Submodule 3.3)

## Centralized Token Architecture
- **CSS Custom Properties**: Defined in `src/index.css` under `:root` (Light) and `.dark` (Obsidian/Gold default).
- **Typed Metadata & Contrast Utilities**: Defined in `src/lib/designTokens.ts`.
- **Theme State**: `src/context/ThemeContext.tsx` (persists in `localStorage` under `aja_theme_v1`, defaults to `dark`).

## Semantic Color Tokens
| Token | CSS Variable | Dark | Light | Usage |
|---|---|---|---|---|
| Primary Accent (Gold) | `--aja-accent` | `#C9A45C` | `#8A6721` | CTAs, active nav, brand highlights |
| Accent Hover | `--aja-accent-hover` | `#D8B772` | `#70531A` | Hover & interactive emphasis |
| Canvas Background | `--aja-bg` | `#090B0E` | `#F8F6F1` | Root viewport canvas |
| Primary Surface | `--aja-surface` | `#101318` | `#FFFFFF` | Cards, tables, sidebar |
| Elevated Surface | `--aja-surface-elevated` | `#161B22` | `#F1EDE4` | Dialogs, drawers, menus |
| Subtle Border | `--aja-border` | `#222730` | `#E3DDD0` | Dividers & card hairlines |
| Primary Text | `--aja-text` | `#F4F1EA` | `#121923` | Headings, KPIs, body |
| Muted Text | `--aja-text-muted` | `#A9A69E` | `#4E5664` | Labels, descriptions, headers |
| Success | `--aja-success` | `#44B688` | `#166547` | Available, verified, pass |
| Warning | `--aja-warning` | `#E5B354` | `#8F5D0A` | Reserved, pending, deferred |
| Error | `--aja-error` | `#E06C6C` | `#9E2A2B` | Validation errors, rejected, sold |
| Info | `--aja-info` | `#7CA8D8` | `#1E4E79` | Advisory hints & tooltips |

## Typography Scale
- **Display / Headings**: `Cormorant Garamond` (`serif`), weights `500–600`, tight tracking (`-0.01em` to `-0.02em`).
- **Body / Controls / Labels**: `Plus Jakarta Sans` (`sans-serif`), weights `400–600`, line-height `1.4–1.6`.
- **Numeric Ledgers / KPIs / Code**: `JetBrains Mono` (`monospace`) with `font-variant-numeric: tabular-nums`.

## WCAG 2.2 AA Contrast Verification
All 12 audited foreground/background pairs across both Dark and Light themes are mathematically verified `>= 4.5:1` via `getContrastRatio()` in `tests/chapter3.test.ts`.
