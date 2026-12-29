# AJA Real Estate — UI/UX Design System (Submodule 3.2)

## Core Design Principles
1. **Financial Precision First** — Every currency amount, plot area, percentage, and count uses `JetBrains Mono` with `tabular-nums` for exact vertical alignment.
2. **Calm Executive Hierarchy** — Restrained surfaces, hairline borders, and disciplined spacing let gold accents and semantic status indicators highlight only actionable items.
3. **Zero-Surprise Interactions** — Destructive or irreversible changes prompt confirmation (`ConfirmDialog`); every form field validates inline with `role="alert"`.
4. **Progressive Disclosure** — Role-aware navigation reveals only authorized modules per user role; dense workflows expand cleanly inside drawers, tabs, and printable statements.

## Standard Interaction Patterns
- **Calls to Action**: One primary gold button per focal area; secondary/outline actions remain visually quieter.
- **Feedback States**:
  - Success / Info / Warning / Error notifications via `ToastStack` (`aria-live="polite"`).
  - Loading placeholders via `Skeleton`.
  - Zero-result lists via `EmptyState` with actionable reset CTA.
  - Recoverable failures via `ErrorState` (`role="alert"`) with retry trigger.
- **Forms**: Explicit labels linked via `htmlFor`, required indicators (`*`), concise helper hints, and accessible inline validation messages.
- **Anti-Clutter Guardrail**: Avoid heavy drop shadows, excessive gradients, rainbow color badges, or redundant KPI cards.
