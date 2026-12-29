import React, { useMemo, useState } from 'react';
import { CheckCircle2, Layers, Plus, ShieldAlert } from 'lucide-react';
import { useOperationsStore } from '../../../context/OperationsContext';
import { PlotMasterRecord } from '../../../types/operations';

export const LayoutPlotMasterPanel: React.FC = () => {
  const {
    capabilities,
    projects,
    layouts,
    plotMasters,
    reconciliationReport,
    registerLayout,
    updateLayoutApproval,
    registerPlotMaster,
  } = useOperationsStore();

  const [selectedLayoutId, setSelectedLayoutId] = useState<string>(layouts[0]?.id ?? '');
  const [showAddLayout, setShowAddLayout] = useState(false);
  const [showAddPlot, setShowAddPlot] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [approvalDocRefs, setApprovalDocRefs] = useState<Record<string, string>>({});

  // Layout form
  const [layoutProjectId, setLayoutProjectId] = useState(projects[0]?.id ?? '');
  const [layoutName, setLayoutName] = useState('');
  const [layoutDocRef, setLayoutDocRef] = useState('');
  const [layoutArea, setLayoutArea] = useState('18');
  const [layoutSummary, setLayoutSummary] = useState('');

  // Plot master form
  const [plotNumber, setPlotNumber] = useState('');
  const [widthFt, setWidthFt] = useState('30');
  const [lengthFt, setLengthFt] = useState('60');
  const [areaSqYd, setAreaSqYd] = useState('200');
  const [orientation, setOrientation] = useState<PlotMasterRecord['orientation']>('East');
  const [plotCategory, setPlotCategory] = useState<PlotMasterRecord['plotCategory']>('STANDARD');
  const [approvedPricePerSqYd, setApprovedPricePerSqYd] = useState('22000');

  const activeLayout = layouts.find((l) => l.id === selectedLayoutId) ?? layouts[0] ?? null;
  const layoutPlots = useMemo(
    () => (activeLayout ? plotMasters.filter((p) => p.layoutId === activeLayout.id) : []),
    [plotMasters, activeLayout]
  );

  const handleRegisterLayout = (e: React.FormEvent) => {
    e.preventDefault();
    const project = projects.find((p) => p.id === layoutProjectId);
    if (!project) return;
    const res = registerLayout({
      ventureId: project.ventureId,
      projectId: project.id,
      name: layoutName,
      documentRef: layoutDocRef,
      totalArea: Number(layoutArea),
      measurementUnit: 'ACRES',
      summary: layoutSummary,
    });
    if (res.ok && res.data) {
      setFeedback({
        tone: 'ok',
        text: `Registered draft layout ${res.data.layoutRef} (v${res.data.version}). Publishable flag remains blocked until executive approval.`,
      });
      setSelectedLayoutId(res.data.id);
      setLayoutName('');
      setLayoutDocRef('');
      setLayoutSummary('');
      setShowAddLayout(false);
    } else {
      setFeedback({ tone: 'err', text: res.error ?? 'Failed to register layout.' });
    }
  };

  const handleAddPlot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLayout) return;
    const res = registerPlotMaster({
      ventureId: activeLayout.ventureId,
      projectId: activeLayout.projectId,
      layoutId: activeLayout.id,
      plotNumber,
      plotCategory,
      widthFt: Number(widthFt),
      lengthFt: Number(lengthFt),
      areaSqYd: Number(areaSqYd),
      roadFacingDetails: plotCategory === 'CORNER' ? '60-ft & 40-ft Corner Junction' : '40-ft Internal Avenue',
      isCorner: plotCategory === 'CORNER',
      orientation,
      approvedPricePerSqYd: Number(approvedPricePerSqYd),
    });
    if (res.ok && res.data) {
      setFeedback({
        tone: 'ok',
        text: `Registered operational plot master ${res.data.plotRef}. Coordinates remain null until survey-verified.`,
      });
      setPlotNumber('');
      setShowAddPlot(false);
    } else {
      setFeedback({ tone: 'err', text: res.error ?? 'Failed to register plot master.' });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--aja-border)] pb-4">
        <div>
          <h3 className="text-base font-semibold text-[var(--aja-text)]">
            10.3 Layout Planning, Plot Master & Live Inventory Reconciliation
          </h3>
          <p className="text-xs text-[var(--aja-text-muted)]">
            Versioned layout approvals prevent unapproved publishing. Operational plot masters sync read-only with Chapter 7 bookings and never invent GPS coordinates.
          </p>
        </div>
        {capabilities.canManageLayoutsAndPlots && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAddLayout((p) => !p)}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--aja-border)] bg-[var(--aja-surface)] px-3 py-1.5 text-xs font-medium text-[var(--aja-text)] hover:bg-[var(--aja-surface-muted)]"
            >
              <Plus className="h-3.5 w-3.5" /> Register Layout
            </button>
            <button
              type="button"
              onClick={() => setShowAddPlot((p) => !p)}
              className="inline-flex items-center gap-1 rounded-md bg-[var(--aja-primary)] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" /> Add Plot Master
            </button>
          </div>
        )}
      </div>

      {feedback && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-md border px-3 py-2 text-xs ${
            feedback.tone === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
          }`}
        >
          {feedback.tone === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <ShieldAlert className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Live Inventory Reconciliation Health Banner */}
      <div
        className={`rounded-lg border p-3 text-xs ${
          reconciliationReport.healthy
            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
            : 'border-rose-500/30 bg-rose-500/10 text-rose-800 dark:text-rose-200'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-semibold">
            Inventory Reconciliation Engine:{' '}
            {reconciliationReport.healthy
              ? 'HEALTHY (0 discrepancies)'
              : `${reconciliationReport.issueCount} issue(s) flagged`}
          </div>
          <div className="font-mono text-[11px] tabular-nums">
            Checked {reconciliationReport.totalLayoutsChecked} layouts ·{' '}
            {reconciliationReport.totalPlotsChecked} plot masters
          </div>
        </div>
        {reconciliationReport.findings.length > 0 && (
          <ul className="mt-2 list-disc space-y-1 pl-4 font-mono text-[11px]">
            {reconciliationReport.findings.map((f) => (
              <li key={f.id}>
                [{f.severity}] {f.issueType} ({f.entityRef}): {f.detail}
              </li>
            ))}
          </ul>
        )}
      </div>

      {showAddLayout && capabilities.canManageLayoutsAndPlots && (
        <form
          onSubmit={handleRegisterLayout}
          className="grid grid-cols-1 gap-3 rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4 md:grid-cols-3"
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
              Project
            </label>
            <select
              value={layoutProjectId}
              onChange={(e) => setLayoutProjectId(e.target.value)}
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.projectId} — {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
              Layout Title
            </label>
            <input
              type="text"
              required
              value={layoutName}
              onChange={(e) => setLayoutName(e.target.value)}
              placeholder="e.g., Phase 2 Revised LP Layout"
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
              Total Area (Acres)
            </label>
            <input
              type="number"
              step="0.1"
              min="0.5"
              required
              value={layoutArea}
              onChange={(e) => setLayoutArea(e.target.value)}
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 font-mono text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
              Draft CAD / PDF Ref
            </label>
            <input
              type="text"
              value={layoutDocRef}
              onChange={(e) => setLayoutDocRef(e.target.value)}
              placeholder="private/layouts/draft-v2.pdf"
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 font-mono text-xs"
            />
          </div>
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
              Revision Summary
            </label>
            <input
              type="text"
              value={layoutSummary}
              onChange={(e) => setLayoutSummary(e.target.value)}
              placeholder="Notes on park allocation, road width, or authority submission"
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs"
            />
          </div>
          <div className="flex justify-end md:col-span-3">
            <button
              type="submit"
              className="rounded-md bg-[var(--aja-primary)] px-4 py-1.5 text-xs font-medium text-white"
            >
              Register Draft Layout
            </button>
          </div>
        </form>
      )}

      {showAddPlot && activeLayout && capabilities.canManageLayoutsAndPlots && (
        <form
          onSubmit={handleAddPlot}
          className="grid grid-cols-2 gap-3 rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4 md:grid-cols-4"
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
              Plot Number ({activeLayout.layoutRef})
            </label>
            <input
              type="text"
              required
              value={plotNumber}
              onChange={(e) => setPlotNumber(e.target.value)}
              placeholder="e.g., E-109"
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 font-mono text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
              Width × Length (ft)
            </label>
            <div className="flex gap-1">
              <input
                type="number"
                required
                min="10"
                value={widthFt}
                onChange={(e) => setWidthFt(e.target.value)}
                className="w-1/2 rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2 py-1.5 font-mono text-xs"
              />
              <input
                type="number"
                required
                min="10"
                value={lengthFt}
                onChange={(e) => setLengthFt(e.target.value)}
                className="w-1/2 rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2 py-1.5 font-mono text-xs"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
              Area (Sq.Yd)
            </label>
            <input
              type="number"
              required
              min="50"
              value={areaSqYd}
              onChange={(e) => setAreaSqYd(e.target.value)}
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 font-mono text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
              Rate / Sq.Yd (₹)
            </label>
            <input
              type="number"
              required
              min="1000"
              value={approvedPricePerSqYd}
              onChange={(e) => setApprovedPricePerSqYd(e.target.value)}
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 font-mono text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
              Orientation
            </label>
            <select
              value={orientation}
              onChange={(e) => setOrientation(e.target.value as PlotMasterRecord['orientation'])}
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs"
            >
              <option value="East">East</option>
              <option value="North">North</option>
              <option value="North-East">North-East</option>
              <option value="West">West</option>
              <option value="South">South</option>
              <option value="Corner">Corner</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
              Category
            </label>
            <select
              value={plotCategory}
              onChange={(e) => setPlotCategory(e.target.value as PlotMasterRecord['plotCategory'])}
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs"
            >
              <option value="STANDARD">STANDARD</option>
              <option value="CORNER">CORNER</option>
              <option value="PREMIUM_AVENUE">PREMIUM_AVENUE</option>
              <option value="COMMERCIAL_FRONT">COMMERCIAL_FRONT</option>
            </select>
          </div>
          <div className="col-span-2 flex items-end justify-end">
            <button
              type="submit"
              className="rounded-md bg-[var(--aja-primary)] px-4 py-1.5 text-xs font-medium text-white"
            >
              Add Operational Plot Master
            </button>
          </div>
        </form>
      )}

      {/* Layouts Register */}
      <div className="overflow-x-auto rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)]">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[var(--aja-border)] bg-[var(--aja-surface-muted)] text-[11px] uppercase tracking-wide text-[var(--aja-text-muted)]">
            <tr>
              <th className="px-3 py-2">Layout</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Discovery Publishable</th>
              <th className="px-3 py-2">Approved Doc Ref</th>
              <th className="px-3 py-2">Governance Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--aja-border)]">
            {layouts.map((l) => (
              <tr
                key={l.id}
                onClick={() => setSelectedLayoutId(l.id)}
                className={`cursor-pointer ${
                  activeLayout?.id === l.id
                    ? 'bg-[var(--aja-primary)]/10'
                    : 'hover:bg-[var(--aja-surface-muted)]/60'
                }`}
              >
                <td className="px-3 py-2.5">
                  <div className="flex items-center gap-1.5 font-medium text-[var(--aja-text)]">
                    <Layers className="h-3.5 w-3.5 text-[var(--aja-primary)]" />
                    <span>{l.name}</span>
                  </div>
                  <div className="font-mono text-[11px] text-[var(--aja-text-muted)]">
                    {l.layoutRef} · v{l.version} · {l.totalArea} {l.measurementUnit}
                  </div>
                </td>
                <td className="px-3 py-2.5 font-mono text-[11px]">{l.approvalStatus}</td>
                <td className="px-3 py-2.5 font-mono text-[11px]">
                  {l.publishableToDiscovery ? 'YES (APPROVED)' : 'BLOCKED'}
                </td>
                <td className="px-3 py-2.5 font-mono text-[11px] text-[var(--aja-text-muted)]">
                  {l.approvedDocumentRef ?? 'Pending Approval'}
                </td>
                <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                  {l.approvalStatus === 'DRAFT' && capabilities.canManageLayoutsAndPlots && (
                    <button
                      type="button"
                      onClick={() => {
                        const res = updateLayoutApproval({
                          layoutId: l.id,
                          nextStatus: 'SUBMITTED',
                        });
                        setFeedback(
                          res.ok
                            ? { tone: 'ok', text: `${l.layoutRef} submitted for executive approval.` }
                            : { tone: 'err', text: res.error ?? 'Submission failed.' }
                        );
                      }}
                      className="rounded border border-[var(--aja-border)] px-2.5 py-1 text-[11px] font-medium hover:bg-[var(--aja-surface-muted)]"
                    >
                      Submit
                    </button>
                  )}
                  {(l.approvalStatus === 'SUBMITTED' || l.approvalStatus === 'DRAFT') &&
                    capabilities.canApproveLayouts && (
                      <div className="mt-1 flex items-center gap-1.5">
                        <input
                          type="text"
                          value={approvalDocRefs[l.id] ?? ''}
                          onChange={(e) =>
                            setApprovalDocRefs((prev) => ({ ...prev, [l.id]: e.target.value }))
                          }
                          placeholder="DTCP/RERA approval ref"
                          className="w-36 rounded border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2 py-1 font-mono text-[11px]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const res = updateLayoutApproval({
                              layoutId: l.id,
                              nextStatus: 'APPROVED',
                              approvedDocumentRef: approvalDocRefs[l.id],
                            });
                            setFeedback(
                              res.ok
                                ? { tone: 'ok', text: `${l.layoutRef} approved and publishable.` }
                                : { tone: 'err', text: res.error ?? 'Approval blocked.' }
                            );
                          }}
                          className="rounded bg-[var(--aja-primary)] px-2.5 py-1 text-[11px] font-medium text-white"
                        >
                          Approve
                        </button>
                      </div>
                    )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Operational Plot Masters for Active Layout */}
      {activeLayout && (
        <div className="overflow-x-auto rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)]">
          <div className="flex items-center justify-between border-b border-[var(--aja-border)] px-3 py-2 text-xs">
            <span className="font-semibold text-[var(--aja-text)]">
              Plot Master Register — {activeLayout.name} ({layoutPlots.length} plots)
            </span>
            <span className="font-mono text-[11px] text-[var(--aja-text-muted)]">
              GPS Coordinates: Survey-Verified Only (never auto-invented)
            </span>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--aja-border)] bg-[var(--aja-surface-muted)] text-[11px] uppercase tracking-wide text-[var(--aja-text-muted)]">
              <tr>
                <th className="px-3 py-2">Plot Ref</th>
                <th className="px-3 py-2">Dimensions</th>
                <th className="px-3 py-2">Orientation</th>
                <th className="px-3 py-2 text-right">Rate / Sq.Yd</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">GPS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aja-border)]">
              {layoutPlots.slice(0, 15).map((pm) => (
                <tr key={pm.id}>
                  <td className="px-3 py-2 font-mono font-medium text-[var(--aja-text)]">
                    {pm.plotNumber}{' '}
                    <span className="text-[10px] text-[var(--aja-text-muted)]">({pm.plotRef})</span>
                  </td>
                  <td className="px-3 py-2 font-mono text-[11px] tabular-nums text-[var(--aja-text-muted)]">
                    {pm.widthFt}×{pm.lengthFt} ft · {pm.areaSqYd} sq yd
                  </td>
                  <td className="px-3 py-2 text-[var(--aja-text-muted)]">
                    {pm.orientation} · {pm.plotCategory}
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">
                    ₹{pm.approvedPricePerSqYd.toLocaleString('en-IN')}
                  </td>
                  <td className="px-3 py-2 font-mono text-[11px]">{pm.operationalStatus}</td>
                  <td className="px-3 py-2 font-mono text-[11px] text-[var(--aja-text-muted)]">
                    {pm.verifiedCoordinates
                      ? `${pm.verifiedCoordinates.lat}, ${pm.verifiedCoordinates.lng}`
                      : 'Unverified'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {layoutPlots.length > 15 && (
            <div className="border-t border-[var(--aja-border)] px-3 py-2 text-right font-mono text-[11px] text-[var(--aja-text-muted)]">
              Showing first 15 of {layoutPlots.length} operational plot masters in this layout.
            </div>
          )}
        </div>
      )}
    </div>
  );
};
