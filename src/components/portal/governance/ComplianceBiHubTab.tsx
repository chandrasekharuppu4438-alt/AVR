import React, { useState } from 'react';
import { BarChart3, Lock, Scale, ShieldAlert } from 'lucide-react';
import { useGovernanceStore } from '../../../context/GovernanceContext';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { LegalCompliancePanel } from './LegalCompliancePanel';
import { PrivacyNotificationsPanel } from './PrivacyNotificationsPanel';
import { ExecutiveBiAuditPanel } from './ExecutiveBiAuditPanel';

type HubSection = 'compliance' | 'privacy' | 'bi-audit';

export const ComplianceBiHubTab: React.FC = () => {
  const { activeRole } = useAjaStore();
  const { capabilities } = useGovernanceStore();
  const [section, setSection] = useState<HubSection>('compliance');

  if (!capabilities.canViewGovernanceHub) {
    return (
      <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-8 text-center">
        <ShieldAlert className="mx-auto h-8 w-8 text-amber-500" />
        <h2 className="mt-3 text-base font-semibold text-[var(--aja-text-primary)]">
          Governance &amp; Executive BI Access Restricted
        </h2>
        <p className="mt-1 text-sm text-[var(--aja-text-secondary)]">
          Role <span className="font-mono">{activeRole}</span> does not have permission to view
          enterprise compliance registers or executive BI. Switch to Manager, Senior Management, or
          Chairman.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--aja-border)] pb-4">
        <div>
          <div className="font-mono text-xs uppercase tracking-wider text-[var(--aja-accent)]">
            Chapter 11 · Submodules 11.1 – 11.9
          </div>
          <h2 className="mt-1 text-xl font-semibold text-[var(--aja-text-primary)]">
            Compliance, Governance &amp; Executive BI
          </h2>
          <p className="mt-1 text-sm text-[var(--aja-text-secondary)]">
            AP RERA &amp; direct-selling register, DPDP privacy governance, omnichannel readiness,
            cross-domain BI synthesis, and immutable audit forensics.
          </p>
        </div>

        <nav className="flex flex-wrap gap-1 rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-subtle)] p-1">
          {(
            [
              { id: 'compliance', label: 'Compliance & Policy', icon: Scale },
              { id: 'privacy', label: 'Privacy & Channels', icon: Lock },
              { id: 'bi-audit', label: 'Executive BI & Audit', icon: BarChart3 },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'bg-[var(--aja-surface-card)] text-[var(--aja-text-primary)] shadow-xs'
                    : 'text-[var(--aja-text-secondary)] hover:text-[var(--aja-text-primary)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      {section === 'compliance' && <LegalCompliancePanel />}
      {section === 'privacy' && <PrivacyNotificationsPanel />}
      {section === 'bi-audit' && <ExecutiveBiAuditPanel />}
    </div>
  );
};
