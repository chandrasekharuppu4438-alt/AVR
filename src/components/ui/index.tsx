import React, { useEffect, useId, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Loader2,
  Search,
  X,
} from 'lucide-react';

// ============================================================================
// Buttons & Icon Buttons
// ============================================================================

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'outline'
  | 'ghost'
  | 'destructive';

export type ButtonSize = 'sm' | 'md' | 'lg';

const BUTTON_VARIANT_STYLES: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--aja-accent)] text-[var(--aja-accent-fg)] border border-transparent hover:bg-[var(--aja-accent-hover)]',
  secondary:
    'bg-[var(--aja-surface-elevated)] text-[var(--aja-text)] border border-[var(--aja-border-strong)] hover:border-[var(--aja-accent)]',
  outline:
    'bg-transparent text-[var(--aja-text)] border border-[var(--aja-border-strong)] hover:border-[var(--aja-accent)] hover:text-[var(--aja-accent)]',
  ghost:
    'bg-transparent text-[var(--aja-text-muted)] border border-transparent hover:bg-[var(--aja-surface-elevated)] hover:text-[var(--aja-text)]',
  destructive:
    'bg-[#A63A3A] text-white border border-transparent hover:bg-[#8E2F2F]',
};

const BUTTON_SIZE_STYLES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-9 px-4 text-xs gap-2',
  lg: 'h-11 px-5 text-sm gap-2',
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  leftIcon,
  rightIcon,
  className = '',
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  const isDisabled = disabled || loading;
  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={`inline-flex items-center justify-center rounded-md font-semibold transition-colors whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-45 ${BUTTON_VARIANT_STYLES[variant]} ${BUTTON_SIZE_STYLES[size]} ${className}`}
      {...props}
    >
      {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" /> : leftIcon}
      <span>{children}</span>
      {!loading && rightIcon}
    </button>
  );
}

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function IconButton({
  label,
  variant = 'outline',
  size = 'sm',
  className = '',
  children,
  type = 'button',
  ...props
}: IconButtonProps) {
  const dim = size === 'lg' ? 'h-10 w-10' : size === 'md' ? 'h-9 w-9' : 'h-8 w-8';
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`inline-flex shrink-0 items-center justify-center rounded-md transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${BUTTON_VARIANT_STYLES[variant]} ${dim} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

// ============================================================================
// Form Controls (Accessible Labels, Hints & Errors)
// ============================================================================

const CONTROL_BASE =
  'w-full rounded-md border bg-[var(--aja-bg)] px-3 text-xs text-[var(--aja-text)] placeholder:text-[var(--aja-text-subtle)] transition-colors focus:border-[var(--aja-accent)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
}

export function Input({ label, hint, error, id, className = '', ...props }: InputProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const errId = `${fieldId}-error`;
  const hintId = `${fieldId}-hint`;
  return (
    <div className="space-y-1">
      {label && (
        <label htmlFor={fieldId} className="block text-xs font-medium text-[var(--aja-text-muted)]">
          {label}
          {props.required && <span className="ml-0.5 text-[var(--aja-error)]">*</span>}
        </label>
      )}
      <input
        id={fieldId}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={error ? errId : hint ? hintId : undefined}
        className={`${CONTROL_BASE} h-9 ${error ? 'border-[var(--aja-error)]' : 'border-[var(--aja-border-strong)]'} ${className}`}
        {...props}
      />
      {error ? (
        <p id={errId} role="alert" className="text-[11px] text-[var(--aja-error)]">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-[11px] text-[var(--aja-text-subtle)]">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
}

export function Textarea({ label, error, id, className = '', rows = 3, ...props }: TextareaProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const errId = `${fieldId}-error`;
  return (
    <div className="space-y-1">
      {label && (
        <label htmlFor={fieldId} className="block text-xs font-medium text-[var(--aja-text-muted)]">
          {label}
          {props.required && <span className="ml-0.5 text-[var(--aja-error)]">*</span>}
        </label>
      )}
      <textarea
        id={fieldId}
        rows={rows}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={error ? errId : undefined}
        className={`${CONTROL_BASE} py-2 ${error ? 'border-[var(--aja-error)]' : 'border-[var(--aja-border-strong)]'} ${className}`}
        {...props}
      />
      {error && (
        <p id={errId} role="alert" className="text-[11px] text-[var(--aja-error)]">
          {error}
        </p>
      )}
    </div>
  );
}

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  options: SelectOption[];
}

export function Select({ label, error, id, options, className = '', ...props }: SelectProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const errId = `${fieldId}-error`;
  return (
    <div className="space-y-1">
      {label && (
        <label htmlFor={fieldId} className="block text-xs font-medium text-[var(--aja-text-muted)]">
          {label}
        </label>
      )}
      <select
        id={fieldId}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={error ? errId : undefined}
        className={`${CONTROL_BASE} h-9 ${error ? 'border-[var(--aja-error)]' : 'border-[var(--aja-border-strong)]'} ${className}`}
        {...props}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {error && (
        <p id={errId} role="alert" className="text-[11px] text-[var(--aja-error)]">
          {error}
        </p>
      )}
    </div>
  );
}

export interface CheckboxProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string;
}

export function Checkbox({ label, id, className = '', ...props }: CheckboxProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <label htmlFor={fieldId} className={`inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--aja-text)] ${className}`}>
      <input
        id={fieldId}
        type="checkbox"
        className="h-4 w-4 rounded border-[var(--aja-border-strong)] accent-[var(--aja-accent)]"
        {...props}
      />
      <span>{label}</span>
    </label>
  );
}

export interface RadioGroupProps {
  legend: string;
  name: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
}

export function RadioGroup({ legend, name, value, options, onChange }: RadioGroupProps) {
  return (
    <fieldset className="space-y-1.5">
      <legend className="text-xs font-medium text-[var(--aja-text-muted)]">{legend}</legend>
      <div className="flex flex-wrap gap-3">
        {options.map((opt) => (
          <label key={opt.value} className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[var(--aja-text)]">
            <input
              type="radio"
              name={name}
              value={opt.value}
              checked={value === opt.value}
              onChange={() => onChange(opt.value)}
              className="h-3.5 w-3.5 accent-[var(--aja-accent)]"
            />
            <span>{opt.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export interface SearchInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  onClear?: () => void;
}

export function SearchInput({ value, onClear, className = '', placeholder = 'Search...', ...props }: SearchInputProps) {
  return (
    <div className={`relative ${className}`}>
      <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--aja-text-subtle)]" aria-hidden="true" />
      <input
        type="search"
        value={value}
        placeholder={placeholder}
        className={`${CONTROL_BASE} h-9 border-[var(--aja-border-strong)] pr-7 pl-8`}
        {...props}
      />
      {onClear && Boolean(value) && (
        <button
          type="button"
          onClick={onClear}
          aria-label="Clear search"
          className="absolute top-1/2 right-2 -translate-y-1/2 text-[var(--aja-text-subtle)] hover:text-[var(--aja-text)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

export function DateField({ label, error, ...props }: Omit<InputProps, 'type'>) {
  return <Input type="date" label={label} error={error} {...props} />;
}

// ============================================================================
// Cards, Stat Cards, Badges & Status Indicators
// ============================================================================

export function Card({
  className = '',
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5 ${className}`}>
      {children}
    </div>
  );
}

export interface StatCardProps {
  label: string;
  value: string | number;
  subtext?: string;
  tone?: 'default' | 'accent' | 'success' | 'warning' | 'error';
  icon?: React.ReactNode;
}

export function StatCard({ label, value, subtext, tone = 'default', icon }: StatCardProps) {
  const valueColor =
    tone === 'accent'
      ? 'text-[var(--aja-accent)]'
      : tone === 'success'
        ? 'text-[var(--aja-success)]'
        : tone === 'warning'
          ? 'text-[var(--aja-warning)]'
          : tone === 'error'
            ? 'text-[var(--aja-error)]'
            : 'text-[var(--aja-text)]';

  return (
    <Card className="tabular-nums">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-medium tracking-wide text-[var(--aja-text-muted)] uppercase">
          {label}
        </p>
        {icon && <span className="text-[var(--aja-accent)]">{icon}</span>}
      </div>
      <p className={`mt-2 font-mono text-2xl font-semibold ${valueColor}`}>{value}</p>
      {subtext && <p className="mt-1 text-xs text-[var(--aja-text-subtle)]">{subtext}</p>}
    </Card>
  );
}

export type BadgeTone = 'neutral' | 'accent' | 'success' | 'warning' | 'error' | 'info';

const BADGE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'border-[var(--aja-border-strong)] text-[var(--aja-text-muted)]',
  accent: 'border-[var(--aja-accent)]/50 text-[var(--aja-accent)]',
  success: 'border-[var(--aja-success)]/50 text-[var(--aja-success)]',
  warning: 'border-[var(--aja-warning)]/50 text-[var(--aja-warning)]',
  error: 'border-[var(--aja-error)]/50 text-[var(--aja-error)]',
  info: 'border-[var(--aja-info)]/50 text-[var(--aja-info)]',
};

export function Badge({
  tone = 'neutral',
  children,
  className = '',
}: {
  tone?: BadgeTone;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wide uppercase whitespace-nowrap ${BADGE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function StatusDot({
  tone = 'neutral',
  label,
}: {
  tone?: BadgeTone;
  label: string;
}) {
  const dotColor =
    tone === 'success'
      ? 'bg-[var(--aja-success)]'
      : tone === 'warning'
        ? 'bg-[var(--aja-warning)]'
        : tone === 'error'
          ? 'bg-[var(--aja-error)]'
          : tone === 'accent'
            ? 'bg-[var(--aja-accent)]'
            : tone === 'info'
              ? 'bg-[var(--aja-info)]'
              : 'bg-[var(--aja-text-subtle)]';

  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-[var(--aja-text)] whitespace-nowrap">
      <span className={`h-2 w-2 rounded-full ${dotColor}`} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

// ============================================================================
// Accessible Dialogs, Confirm Dialog & Drawer
// ============================================================================

export function ModalDialog({
  open,
  title,
  description,
  onClose,
  children,
  footer,
}: {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const titleId = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/70" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative z-10 w-full max-w-lg rounded-xl border border-[var(--aja-border-strong)] bg-[var(--aja-surface-elevated)] p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id={titleId} className="font-display text-2xl font-medium text-[var(--aja-text)]">
              {title}
            </h2>
            {description && (
              <p className="mt-1 text-xs text-[var(--aja-text-muted)]">{description}</p>
            )}
          </div>
          <IconButton label="Close dialog" variant="ghost" onClick={onClose}>
            <X className="h-4 w-4" />
          </IconButton>
        </div>
        <div className="mt-4">{children}</div>
        {footer && <div className="mt-6 flex flex-wrap justify-end gap-2">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  destructive = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <ModalDialog
      open={open}
      title={title}
      onClose={onCancel}
      footer={
        <>
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant={destructive ? 'destructive' : 'primary'} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-xs leading-relaxed text-[var(--aja-text-muted)]">{message}</p>
    </ModalDialog>
  );
}

export function Drawer({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const titleId = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-black/70" onClick={onClose} aria-hidden="true" />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-[var(--aja-border-strong)] bg-[var(--aja-surface-elevated)] p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--aja-border)] pb-4">
          <h2 id={titleId} className="font-display text-2xl font-medium text-[var(--aja-text)]">
            {title}
          </h2>
          <IconButton label="Close drawer" variant="ghost" onClick={onClose}>
            <X className="h-4 w-4" />
          </IconButton>
        </div>
        <div className="mt-4 flex-1 overflow-y-auto">{children}</div>
      </aside>
    </div>
  );
}

// ============================================================================
// Tabs, Dropdown, Tooltip, Breadcrumbs, Pagination, FilterBar
// ============================================================================

export function Tabs<T extends string>({
  items,
  activeId,
  onChange,
  label = 'Section tabs',
}: {
  items: { id: T; label: string }[];
  activeId: T;
  onChange: (id: T) => void;
  label?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="inline-flex flex-wrap gap-1 rounded-md border border-[var(--aja-border)] bg-[var(--aja-surface)] p-1"
    >
      {items.map((item) => {
        const selected = item.id === activeId;
        return (
          <button
            key={item.id}
            role="tab"
            type="button"
            aria-selected={selected}
            onClick={() => onChange(item.id)}
            className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              selected
                ? 'bg-[var(--aja-accent)] text-[var(--aja-accent-fg)]'
                : 'text-[var(--aja-text-muted)] hover:text-[var(--aja-text)]'
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

export function DropdownMenu({
  label,
  items,
}: {
  label: string;
  items: { label: string; onSelect: () => void }[];
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative inline-block">
      <Button
        variant="outline"
        size="sm"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((v) => !v)}
      >
        {label}
      </Button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 z-30 mt-1.5 min-w-44 rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-surface-elevated)] py-1 shadow-xl"
        >
          {items.map((item) => (
            <button
              key={item.label}
              role="menuitem"
              type="button"
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
              className="block w-full px-3 py-2 text-left text-xs text-[var(--aja-text)] hover:bg-[var(--aja-accent)]/15 hover:text-[var(--aja-accent)]"
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Tooltip({ text, children }: { text: string; children: React.ReactNode }) {
  return (
    <span className="group relative inline-flex">
      {children}
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-1.5 -translate-x-1/2 rounded border border-[var(--aja-border-strong)] bg-[var(--aja-surface-elevated)] px-2 py-1 text-[10px] text-[var(--aja-text)] opacity-0 shadow-lg transition-opacity whitespace-nowrap group-hover:opacity-100 group-focus-within:opacity-100"
      >
        {text}
      </span>
    </span>
  );
}

export function Breadcrumbs({ items }: { items: { label: string; onClick?: () => void }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex items-center gap-1.5 truncate text-xs text-[var(--aja-text-muted)]">
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          return (
            <li key={item.label} className="inline-flex items-center gap-1.5 min-w-0">
              {idx > 0 && <span aria-hidden="true" className="text-[var(--aja-text-subtle)]">/</span>}
              {item.onClick && !isLast ? (
                <button
                  type="button"
                  onClick={item.onClick}
                  className="truncate hover:text-[var(--aja-accent)]"
                >
                  {item.label}
                </button>
              ) : (
                <span aria-current={isLast ? 'page' : undefined} className={`truncate ${isLast ? 'font-medium text-[var(--aja-text)]' : ''}`}>
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function Pagination({
  page,
  totalPages,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  onPageChange: (next: number) => void;
}) {
  return (
    <nav aria-label="Pagination" className="inline-flex items-center gap-2 text-xs tabular-nums">
      <IconButton
        label="Previous page"
        disabled={page <= 1}
        onClick={() => onPageChange(Math.max(1, page - 1))}
      >
        <ChevronLeft className="h-3.5 w-3.5" />
      </IconButton>
      <span className="font-mono text-[var(--aja-text-muted)]">
        Page {page} of {totalPages}
      </span>
      <IconButton
        label="Next page"
        disabled={page >= totalPages}
        onClick={() => onPageChange(Math.min(totalPages, page + 1))}
      >
        <ChevronRight className="h-3.5 w-3.5" />
      </IconButton>
    </nav>
  );
}

export function FilterBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2.5 rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-3">
      {children}
    </div>
  );
}

// ============================================================================
// Responsive Accessible Data Table
// ============================================================================

export function DataTable({
  caption,
  headers,
  minWidthClass = 'min-w-[680px]',
  children,
}: {
  caption: string;
  headers: { label: string; align?: 'left' | 'right' }[];
  minWidthClass?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)]">
      <table className={`w-full ${minWidthClass} text-left text-xs tabular-nums`}>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-[var(--aja-border)] text-[var(--aja-text-muted)]">
            {headers.map((h) => (
              <th
                key={h.label}
                scope="col"
                className={`px-4 py-3 font-medium ${h.align === 'right' ? 'text-right' : 'text-left'}`}
              >
                {h.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--aja-border)]/70">{children}</tbody>
      </table>
    </div>
  );
}

// ============================================================================
// Feedback States (Skeleton, Empty, Error)
// ============================================================================

export function Skeleton({ className = 'h-4 w-full' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded bg-[var(--aja-surface-elevated)] ${className}`}
    />
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[var(--aja-border-strong)] bg-[var(--aja-surface)] px-6 py-10 text-center">
      <Inbox className="h-7 w-7 text-[var(--aja-accent)]/70" aria-hidden="true" />
      <h3 className="mt-3 font-display text-xl text-[var(--aja-text)]">{title}</h3>
      <p className="mt-1 max-w-sm text-xs text-[var(--aja-text-muted)]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title,
  message,
  onRetry,
}: {
  title: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-lg border border-[var(--aja-error)]/40 bg-[var(--aja-error)]/5 px-6 py-8 text-center"
    >
      <AlertTriangle className="h-7 w-7 text-[var(--aja-error)]" aria-hidden="true" />
      <h3 className="mt-2 font-display text-xl text-[var(--aja-text)]">{title}</h3>
      <p className="mt-1 max-w-md text-xs text-[var(--aja-text-muted)]">{message}</p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry} className="mt-4">
          Try Again
        </Button>
      )}
    </div>
  );
}
