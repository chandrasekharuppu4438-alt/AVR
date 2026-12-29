import React, { useEffect, useState } from 'react';
import {
  Banknote,
  BarChart3,
  BookOpenCheck,
  Calculator,
  FileText,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { getFinanceCapabilities } from '../../../lib/finance/financePermissions';
import { CommissionEnginePanel } from './CommissionEnginePanel';
import { AgentCommissionLedgerPanel } from './AgentCommissionLedgerPanel';
import { LedgerWalletPanel } from './LedgerWalletPanel';
import { SettlementApprovalPanel } from './SettlementApprovalPanel';
import { TaxManagementPanel } from './TaxManagementPanel';
import { PayoutDisbursementPanel } from './PayoutDisbursementPanel';
import { ReconciliationAuditPanel } from './ReconciliationAuditPanel';
import { FinancialAnalyticsPanel } from './FinancialAnalyticsPanel';

export type FinanceSubView =
  | 'engine'
  | 'ledger'
  | 'wallets'
  | 'settlements'
  | 'tax'
  | 'payouts'
  | 'reconciliation'
  | 'analytics';

interface FinancialHubTabProps {
  initialView?: 'commissions' | 'wallets';
}

const SUB_TABS: Array<{
  id: FinanceSubView;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'engine', label: '8.2 Commission Engine', icon: Calculator },
  { id: 'ledger', label: '8.3 Earnings Ledger', icon: BookOpenCheck },
  { id: 'wallets', label: '8.4 Derived Wallets', icon: Wallet },
  { id: 'settlements', label: '8.5 Approvals & Settlements', icon: ShieldCheck },
  { id: 'tax', label: '8.6 Tax, TDS & GST', icon: FileText },
  { id: 'payouts', label: '8.7 Payouts', icon: Banknote },
  { id: 'reconciliation', label: '8.8 Reconciliation', icon: Scale },
  { id: 'analytics', label: '8.9 Financial Analytics', icon: BarChart3 },
];

export function FinancialHubTab({ initialView = 'commissions' }: FinancialHubTabProps) {
  const { activeRole } = useAjaStore();
  const caps = getFinanceCapabilities(activeRole);
  const [subView, setSubView] = useState<FinanceSubView>(
    initialView === 'wallets' ? 'wallets' : 'engine'
  );

  useEffect(() => {
    setSubView(initialView === 'wallets' ? 'wallets' : 'engine');
  }, [initialView]);

  if (!caps.canAccessFinanceHub) {
    return (
      <div className="rounded-lg border border-[#DC2626]/40 bg-[var(--aja-surface)] p-8 text-center">
        <ShieldAlert className="mx-auto h-8 w-8 text-[#DC2626]" />
        <h1 className="mt-3 font-display text-2xl text-[var(--aja-text)]">
          Restricted Financial Workspace
        </h1>
        <p className="mt-2 text-xs text-[var(--aja-text-muted)]">
          Internal commission calculations, agent wallets, settlements, and payout ledgers are strictly restricted from Customer accounts.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--aja-border)] pb-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--aja-accent)]">
            Chapter 8 · Deterministic Integer-Paise Financial Management
          </p>
          <h1 className="mt-1 font-display text-3xl font-medium text-[var(--aja-text)]">
            Financial Management, Commissions &amp; Earnings
          </h1>
          <p className="mt-1 text-xs text-[var(--aja-text-muted)]">
            Verified differential commission calculation, immutable earnings ledger, ledger-derived wallets, governed settlements, configurable TDS/GST, UTR payouts, and cross-ledger reconciliation.
          </p>
        </div>
        <span className="font-mono text-xs text-[var(--aja-text-subtle)]">
          Active Role Scope: {activeRole}
        </span>
      </div>

      {/* Submodule Navigation Bar */}
      <div
        role="tablist"
        aria-label="Chapter 8 financial management modules"
        className="flex flex-wrap gap-1.5 border-b border-[var(--aja-border)] pb-3"
      >
        {SUB_TABS.map((t) => {
          const Icon = t.icon;
          const active = subView === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubView(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[var(--aja-accent)] text-[var(--aja-accent-fg)]'
                  : 'border border-[var(--aja-border)] bg-[var(--aja-surface)] text-[var(--aja-text-muted)] hover:border-[var(--aja-accent)] hover:text-[var(--aja-text)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Active Submodule Panel */}
      <div>
        {subView === 'engine' && <CommissionEnginePanel />}
        {subView === 'ledger' && <AgentCommissionLedgerPanel />}
        {subView === 'wallets' && <LedgerWalletPanel />}
        {subView === 'settlements' && <SettlementApprovalPanel />}
        {subView === 'tax' && <TaxManagementPanel />}
        {subView === 'payouts' && <PayoutDisbursementPanel />}
        {subView === 'reconciliation' && <ReconciliationAuditPanel />}
        {subView === 'analytics' && <FinancialAnalyticsPanel />}
      </div>
    </div>
  );
}
