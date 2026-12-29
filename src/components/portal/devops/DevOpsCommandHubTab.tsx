import React, { useState } from 'react';
import {
  Activity,
  GitCommit,
  HardDrive,
  Server,
  ShieldAlert,
  TerminalSquare,
} from 'lucide-react';
import { useDevOpsStore } from '../../../context/DevOpsContext';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { DevOpsHubSubView } from '../../../types/devops';
import { CommandCentreOverviewPanel } from './CommandCentreOverviewPanel';
import { InfraCicdPanel } from './InfraCicdPanel';
import { FirebaseObservabilityPanel } from './FirebaseObservabilityPanel';
import { ContinuityIncidentsPanel } from './ContinuityIncidentsPanel';
import { ReleasesPerformancePanel } from './ReleasesPerformancePanel';

export const DevOpsCommandHubTab: React.FC = () => {
  const { activeRole } = useAjaStore();
  const { capabilities } = useDevOpsStore();
  const [subView, setSubView] = useState<DevOpsHubSubView>('command-centre');

  if (!capabilities.canAccessCommandCentre) {
    return (
      <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-8 text-center">
        <ShieldAlert className="mx-auto h-8 w-8 text-amber-500" />
        <h2 className="mt-3 text-base font-semibold text-[var(--aja-text-primary)]">
          Enterprise Operations Command Centre Restricted
        </h2>
        <p className="mt-1 text-sm text-[var(--aja-text-secondary)]">
          Role <span className="font-mono">{activeRole}</span> cannot access Chapter 13 DevOps,
          observability, disaster recovery, or release controls. Switch to Manager, Senior
          Management, or Chairman.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--aja-border)] pb-4">
        <div>
          <div className="font-mono text-xs uppercase tracking-wider text-[var(--aja-accent)]">
            Chapter 13 · Submodules 13.1 – 13.9
          </div>
          <h2 className="mt-1 text-xl font-semibold text-[var(--aja-text-primary)]">
            Enterprise Deployment, DevOps &amp; Continuity Command Centre
          </h2>
          <p className="mt-1 text-sm text-[var(--aja-text-secondary)]">
            Production environment boundaries, 11-stage CI/CD, Firebase reliability, PII-redacted
            observability, bundle scalability, backup/DR, incident response, and release governance.
          </p>
        </div>

        <nav className="flex flex-wrap gap-1 rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-subtle)] p-1">
          {(
            [
              { id: 'command-centre', label: 'Command Centre', icon: TerminalSquare },
              { id: 'infra-cicd', label: 'Infra & CI/CD', icon: Server },
              { id: 'firebase-observability', label: 'Firebase & Logs', icon: Activity },
              { id: 'continuity-incidents', label: 'DR & Incidents', icon: HardDrive },
              { id: 'releases-performance', label: 'Releases & Perf', icon: GitCommit },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = subView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSubView(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition ${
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

      {subView === 'command-centre' && <CommandCentreOverviewPanel />}
      {subView === 'infra-cicd' && <InfraCicdPanel />}
      {subView === 'firebase-observability' && <FirebaseObservabilityPanel />}
      {subView === 'continuity-incidents' && <ContinuityIncidentsPanel />}
      {subView === 'releases-performance' && <ReleasesPerformancePanel />}
    </div>
  );
};
