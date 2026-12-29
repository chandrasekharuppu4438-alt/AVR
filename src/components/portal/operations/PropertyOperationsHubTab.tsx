import React, { useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { useOperationsStore } from '../../../context/OperationsContext';
import { OperationsSubView } from '../../../types/operations';
import { ProjectPortfolioPanel } from './ProjectPortfolioPanel';
import { LandDueDiligencePanel } from './LandDueDiligencePanel';
import { LayoutPlotMasterPanel } from './LayoutPlotMasterPanel';
import { MilestoneTrackerPanel } from './MilestoneTrackerPanel';
import { VendorContractorPanel } from './VendorContractorPanel';
import { ProcurementAssetsPanel } from './ProcurementAssetsPanel';
import { QualityHandoverPanel } from './QualityHandoverPanel';
import { OperationsAnalyticsPanel } from './OperationsAnalyticsPanel';

const SUB_TABS: { id: OperationsSubView; label: string }[] = [
  { id: 'portfolio', label: '10.1 Portfolio' },
  { id: 'due-diligence', label: '10.2 Land & DD' },
  { id: 'layouts', label: '10.3 Layouts & Plots' },
  { id: 'milestones', label: '10.4 Milestones' },
  { id: 'vendors', label: '10.5 Vendors' },
  { id: 'procurement', label: '10.6 Procurement' },
  { id: 'quality', label: '10.7 Quality & Snags' },
  { id: 'handover', label: '10.8 Maint & Handover' },
  { id: 'analytics', label: '10.9 Intelligence' },
];

export const PropertyOperationsHubTab: React.FC<{ initialView?: OperationsSubView }> = ({
  initialView = 'portfolio',
}) => {
  const { capabilities } = useOperationsStore();
  const [subView, setSubView] = useState<OperationsSubView>(initialView);

  if (!capabilities.canAccessOperationsHub) {
    return (
      <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-6 text-sm text-rose-700 dark:text-rose-200">
        <div className="flex items-center gap-2 font-semibold">
          <ShieldAlert className="h-4 w-4" />
          Internal Operations Access Restricted
        </div>
        <p className="mt-1 text-xs">
          Property Operations, Land Due Diligence, Layout Management, and Procurement modules are restricted to authorized AJA Real Estate internal staff and leadership roles.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-medium text-[var(--aja-text)] sm:text-3xl">
          Property Operations & Project Lifecycle
        </h1>
        <p className="mt-1 text-xs text-[var(--aja-text-muted)]">
          Chapter 10 end-to-end site onboarding, due diligence, approved layouts, weighted milestones, vendor governance, procurement, QA inspections, handover readiness, and inventory intelligence.
        </p>
      </div>

      {/* 9-Submodule Navigation Bar */}
      <div
        role="tablist"
        aria-label="Property Operations submodules"
        className="flex flex-wrap gap-1.5 border-b border-[var(--aja-border)] pb-3"
      >
        {SUB_TABS.map((t) => {
          const active = subView === t.id;
          return (
            <button
              key={t.id}
              role="tab"
              aria-selected={active}
              type="button"
              onClick={() => setSubView(t.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[var(--aja-primary)] text-white'
                  : 'border border-[var(--aja-border)] bg-[var(--aja-surface)] text-[var(--aja-text-muted)] hover:text-[var(--aja-text)]'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      <div>
        {subView === 'portfolio' && <ProjectPortfolioPanel />}
        {subView === 'due-diligence' && <LandDueDiligencePanel />}
        {subView === 'layouts' && <LayoutPlotMasterPanel />}
        {subView === 'milestones' && <MilestoneTrackerPanel />}
        {subView === 'vendors' && <VendorContractorPanel />}
        {subView === 'procurement' && <ProcurementAssetsPanel />}
        {subView === 'quality' && <QualityHandoverPanel mode="quality" />}
        {subView === 'handover' && <QualityHandoverPanel mode="handover" />}
        {subView === 'analytics' && <OperationsAnalyticsPanel />}
      </div>
    </div>
  );
};
