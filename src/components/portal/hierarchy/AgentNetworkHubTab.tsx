import React, { useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  Award,
  BarChart3,
  GitBranch,
  ShieldAlert,
  TrendingUp,
  UserCheck,
} from 'lucide-react';
import { HierarchySubView } from '../../../types/hierarchy';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { useHierarchyStore } from '../../../context/HierarchyContext';
import { MemberOnboardingKycPanel } from './MemberOnboardingKycPanel';
import { OrgTreeExplorerPanel } from './OrgTreeExplorerPanel';
import { SponsorTransferPanel } from './SponsorTransferPanel';
import { PromotionGovernancePanel } from './PromotionGovernancePanel';
import { TeamTargetsRewardsPanel } from './TeamTargetsRewardsPanel';
import { NetworkComplianceAnalyticsPanel } from './NetworkComplianceAnalyticsPanel';

interface AgentNetworkHubTabProps {
  initialView?: HierarchySubView;
}

const SUB_VIEWS: {
  id: HierarchySubView;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'members', label: 'Members & KYC', icon: UserCheck },
  { id: 'hierarchy', label: 'Org Tree', icon: GitBranch },
  { id: 'transfers', label: 'Sponsor Transfers', icon: ArrowRightLeft },
  { id: 'promotions', label: 'Promotions', icon: TrendingUp },
  { id: 'targets', label: 'Team & Targets', icon: Award },
  { id: 'analytics', label: 'Compliance & Analytics', icon: BarChart3 },
];

export function AgentNetworkHubTab({ initialView = 'members' }: AgentNetworkHubTabProps) {
  const { activeRole } = useAjaStore();
  const { capabilities, analyticsSnapshot } = useHierarchyStore();
  const [view, setView] = useState<HierarchySubView>(initialView);

  useEffect(() => {
    setView(initialView);
  }, [initialView]);

  if (!capabilities.canViewAgentNetwork) {
    return (
      <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-10 text-center">
        <ShieldAlert className="mx-auto h-8 w-8 text-amber-500" />
        <h2 className="mt-3 font-display text-2xl font-medium text-[var(--aja-text)]">
          Agent Network Access Restricted
        </h2>
        <p className="mx-auto mt-2 max-w-md text-xs text-[var(--aja-text-muted)]">
          Organizational hierarchy, KYC governance, sponsor transfers, and promotion workflows are
          restricted to authorized AJA sales agents, managers, and leadership ({activeRole} accounts
          cannot access internal network records).
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--aja-border)] pb-5">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--aja-accent)]">
            Chapter 9 · Agent Network & Organizational Governance
          </p>
          <h1 className="mt-1 font-display text-3xl font-medium text-[var(--aja-text)]">
            Agent Network, Hierarchy & Promotions
          </h1>
          <p className="mt-1 text-sm text-[var(--aja-text-muted)]">
            {analyticsSnapshot.scopeLabel} · {analyticsSnapshot.visibleMemberCount} visible members
            · Acyclic sponsor graph · Deterministic 8-tier progression.
          </p>
        </div>

        <nav
          aria-label="Agent network sections"
          className="flex flex-wrap gap-1 rounded-md border border-[var(--aja-border)] bg-[var(--aja-surface)] p-1"
        >
          {SUB_VIEWS.map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[var(--aja-accent)] text-[var(--aja-accent-fg)]'
                    : 'text-[var(--aja-text-muted)] hover:text-[var(--aja-text)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>
      </div>

      {view === 'members' && <MemberOnboardingKycPanel />}
      {view === 'hierarchy' && <OrgTreeExplorerPanel />}
      {view === 'transfers' && <SponsorTransferPanel />}
      {view === 'promotions' && <PromotionGovernancePanel />}
      {view === 'targets' && <TeamTargetsRewardsPanel />}
      {view === 'analytics' && <NetworkComplianceAnalyticsPanel />}
    </div>
  );
}
