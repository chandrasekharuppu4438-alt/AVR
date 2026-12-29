import React, { useState } from 'react';
import { Bot, Rocket, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useReadinessStore } from '../../../context/ReadinessContext';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { SecurityQaPanel } from './SecurityQaPanel';
import { AiRoadmapGuardrailsPanel } from './AiRoadmapGuardrailsPanel';
import { DeploymentBackupPanel } from './DeploymentBackupPanel';
import { ReadinessSubView } from '../../../types/readiness';

export const SecurityLaunchHubTab: React.FC = () => {
  const { activeRole } = useAjaStore();
  const { capabilities } = useReadinessStore();
  const [section, setSection] = useState<ReadinessSubView>('security-qa');

  if (!capabilities.canAccessHub) {
    return (
      <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-8 text-center">
        <ShieldAlert className="mx-auto h-8 w-8 text-amber-500" />
        <h2 className="mt-3 text-base font-semibold text-[var(--aja-text-primary)]">
          Security &amp; Launch Readiness Restricted to Executives
        </h2>
        <p className="mt-1 text-sm text-[var(--aja-text-secondary)]">
          Role <span className="font-mono">{activeRole}</span> cannot access Chapter 12 security
          verification, backup exports, or launch sign-off controls. Switch to Chairman or Senior
          Management.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--aja-border)] pb-4">
        <div>
          <div className="font-mono text-xs uppercase tracking-wider text-[var(--aja-accent)]">
            Chapter 12 · Submodules 12.1 – 12.9
          </div>
          <h2 className="mt-1 text-xl font-semibold text-[var(--aja-text-primary)]">
            Security, QA, AI Guardrails &amp; Launch Readiness
          </h2>
          <p className="mt-1 text-sm text-[var(--aja-text-secondary)]">
            Live 10-point security verification, 5-column QA proof, isolated read-only AI roadmap,
            checksummed backups, Firestore quota efficiency, and honest Go-Live gates.
          </p>
        </div>

        <nav className="flex flex-wrap gap-1 rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-subtle)] p-1">
          {(
            [
              { id: 'security-qa', label: 'Security & QA', icon: ShieldCheck },
              { id: 'ai-roadmap', label: 'AI Guardrails', icon: Bot },
              { id: 'deployment-backup', label: 'Deployment & Go-Live', icon: Rocket },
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

      {section === 'security-qa' && <SecurityQaPanel />}
      {section === 'ai-roadmap' && <AiRoadmapGuardrailsPanel />}
      {section === 'deployment-backup' && <DeploymentBackupPanel />}
    </div>
  );
};
