import React, { useState } from 'react';
import { CheckCircle2, Package, Plus, ShieldAlert } from 'lucide-react';
import { useOperationsStore } from '../../../context/OperationsContext';
import { ALLOWED_PROCUREMENT_TRANSITIONS } from '../../../lib/operations/vendorProcurementService';
import { ProcurementStatus, SiteMaterialAssetRecord } from '../../../types/operations';

export const ProcurementAssetsPanel: React.FC = () => {
  const {
    capabilities,
    projects,
    vendors,
    procurementRequests,
    siteMaterialAssets,
    createRequisition,
    advanceRequisition,
    addEquipmentAsset,
  } = useOperationsStore();

  const [showCreateReq, setShowCreateReq] = useState(false);
  const [showAddAsset, setShowAddAsset] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [receiptInputs, setReceiptInputs] = useState<Record<string, string>>({});

  // Requisition form
  const [projectId, setProjectId] = useState(projects[0]?.id ?? '');
  const [materialCategory, setMaterialCategory] = useState('Road & Civil Materials');
  const [itemDescription, setItemDescription] = useState('');
  const [quantityOrdered, setQuantityOrdered] = useState('50');
  const [unit, setUnit] = useState('Metric Tons');
  const [requiredByDate, setRequiredByDate] = useState('2026-10-15');
  const [justification, setJustification] = useState('');
  const [preferredVendorId, setPreferredVendorId] = useState('');

  // Equipment form
  const [assetProjectId, setAssetProjectId] = useState(projects[0]?.id ?? '');
  const [assetName, setAssetName] = useState('');
  const [assetQty, setAssetQty] = useState('1');
  const [assetUnit, setAssetUnit] = useState('Units');
  const [assetCondition, setAssetCondition] =
    useState<SiteMaterialAssetRecord['condition']>('GOOD');

  const handleCreateReq = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createRequisition({
      projectId,
      department: 'Site Engineering',
      materialCategory,
      itemDescription,
      quantityOrdered: Number(quantityOrdered),
      unit,
      requiredByDate,
      justification,
      preferredVendorId: preferredVendorId || null,
    });
    if (res.ok && res.data) {
      setFeedback({
        tone: 'ok',
        text: `Created procurement requisition ${res.data.requestRef} in DRAFT status (no financial payout triggered).`,
      });
      setItemDescription('');
      setJustification('');
      setShowCreateReq(false);
    } else {
      setFeedback({ tone: 'err', text: res.error ?? 'Could not create requisition.' });
    }
  };

  const handleAddAsset = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addEquipmentAsset({
      projectId: assetProjectId,
      name: assetName,
      quantityOnHand: Number(assetQty),
      unit: assetUnit,
      condition: assetCondition,
    });
    if (res.ok && res.data) {
      setFeedback({ tone: 'ok', text: `Registered site equipment ${res.data.assetRef}.` });
      setAssetName('');
      setShowAddAsset(false);
    } else {
      setFeedback({ tone: 'err', text: res.error ?? 'Could not register asset.' });
    }
  };

  const handleAdvance = (requestId: string, targetStatus: ProcurementStatus) => {
    const qtyText = receiptInputs[requestId];
    const receivedQuantityIncrement =
      targetStatus === 'PARTIALLY_RECEIVED' || targetStatus === 'RECEIVED'
        ? qtyText
          ? Number(qtyText)
          : undefined
        : undefined;

    const res = advanceRequisition({
      requestId,
      targetStatus,
      decisionNote:
        targetStatus === 'REJECTED'
          ? 'Returned for budget/specification revision.'
          : `Progressed to ${targetStatus}.`,
      receivedQuantityIncrement,
    });
    if (res.ok && res.data) {
      setFeedback({
        tone: 'ok',
        text: `${res.data.requestRef} → ${res.data.status} (Received ${res.data.quantityReceived}/${res.data.quantityOrdered} ${res.data.unit}).`,
      });
    } else {
      setFeedback({ tone: 'err', text: res.error ?? 'Procurement transition blocked.' });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--aja-border)] pb-4">
        <div>
          <h3 className="text-base font-semibold text-[var(--aja-text)]">
            10.6 Procurement, Materials & Site Asset Management
          </h3>
          <p className="text-xs text-[var(--aja-text-muted)]">
            Governed requisition workflow (DRAFT → SUBMITTED → UNDER_REVIEW → APPROVED/REJECTED → ORDERED → PARTIALLY_RECEIVED → RECEIVED → CLOSED) with automatic site stock updates and zero financial ledger disbursement.
          </p>
        </div>
        {capabilities.canSubmitProcurement && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAddAsset((p) => !p)}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--aja-border)] bg-[var(--aja-surface)] px-3 py-1.5 text-xs font-medium text-[var(--aja-text)]"
            >
              <Package className="h-3.5 w-3.5" /> Log Equipment
            </button>
            <button
              type="button"
              onClick={() => setShowCreateReq((p) => !p)}
              className="inline-flex items-center gap-1 rounded-md bg-[var(--aja-primary)] px-3 py-1.5 text-xs font-medium text-white"
            >
              <Plus className="h-3.5 w-3.5" /> New Requisition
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

      {showCreateReq && capabilities.canSubmitProcurement && (
        <form
          onSubmit={handleCreateReq}
          className="grid grid-cols-1 gap-3 rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4 md:grid-cols-3"
        >
          <div>
            <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Project</label>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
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
            <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">
              Item Description
            </label>
            <input
              type="text"
              required
              value={itemDescription}
              onChange={(e) => setItemDescription(e.target.value)}
              placeholder="e.g., 40mm Crushed Granite Aggregate (WMM)"
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">
              Material Category
            </label>
            <input
              type="text"
              value={materialCategory}
              onChange={(e) => setMaterialCategory(e.target.value)}
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs"
            />
          </div>
          <div className="flex gap-2">
            <div className="flex-1">
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Quantity</label>
              <input
                type="number"
                min="1"
                step="0.5"
                required
                value={quantityOrdered}
                onChange={(e) => setQuantityOrdered(e.target.value)}
                className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 font-mono text-xs"
              />
            </div>
            <div className="flex-1">
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Unit</label>
              <input
                type="text"
                required
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Required By</label>
            <input
              type="date"
              required
              value={requiredByDate}
              onChange={(e) => setRequiredByDate(e.target.value)}
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 font-mono text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">
              Preferred Vendor (Optional)
            </label>
            <select
              value={preferredVendorId}
              onChange={(e) => setPreferredVendorId(e.target.value)}
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs"
            >
              <option value="">Open tender / quote</option>
              {vendors
                .filter((v) => v.approvalStatus === 'APPROVED')
                .map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.vendorId} — {v.businessName}
                  </option>
                ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">
              Operational Justification (min 6 chars)
            </label>
            <input
              type="text"
              required
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
              placeholder="Required for Sector A internal BT road formation milestone"
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs"
            />
          </div>
          <div className="flex justify-end md:col-span-3">
            <button
              type="submit"
              className="rounded-md bg-[var(--aja-primary)] px-4 py-1.5 text-xs font-medium text-white"
            >
              Save Draft Requisition
            </button>
          </div>
        </form>
      )}

      {showAddAsset && capabilities.canSubmitProcurement && (
        <form
          onSubmit={handleAddAsset}
          className="grid grid-cols-1 gap-3 rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4 md:grid-cols-4"
        >
          <div>
            <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Project</label>
            <select
              value={assetProjectId}
              onChange={(e) => setAssetProjectId(e.target.value)}
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.projectId}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Equipment Name</label>
            <input
              type="text"
              required
              value={assetName}
              onChange={(e) => setAssetName(e.target.value)}
              placeholder="e.g., 10-Ton Vibratory Road Roller"
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs"
            />
          </div>
          <div className="flex gap-2">
            <div className="flex-1">
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Qty</label>
              <input
                type="number"
                min="1"
                required
                value={assetQty}
                onChange={(e) => setAssetQty(e.target.value)}
                className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2 py-1.5 font-mono text-xs"
              />
            </div>
            <div className="flex-1">
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Unit</label>
              <input
                type="text"
                value={assetUnit}
                onChange={(e) => setAssetUnit(e.target.value)}
                className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2 py-1.5 text-xs"
              />
            </div>
          </div>
          <div className="flex items-end gap-2">
            <select
              value={assetCondition}
              onChange={(e) =>
                setAssetCondition(e.target.value as SiteMaterialAssetRecord['condition'])
              }
              className="flex-1 rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2 py-1.5 text-xs"
            >
              <option value="GOOD">GOOD</option>
              <option value="MAINTENANCE_DUE">MAINTENANCE_DUE</option>
              <option value="DAMAGED">DAMAGED</option>
            </select>
            <button
              type="submit"
              className="rounded-md bg-[var(--aja-primary)] px-3 py-1.5 text-xs font-medium text-white"
            >
              Save
            </button>
          </div>
        </form>
      )}

      {/* Requisitions Table */}
      {procurementRequests.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[var(--aja-border)] bg-[var(--aja-surface)] p-8 text-center text-xs text-[var(--aja-text-muted)]">
          No procurement requisitions logged yet. Draft a material requisition above to track approvals and partial/full site receipts.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--aja-border)] bg-[var(--aja-surface-muted)] text-[11px] uppercase tracking-wide text-[var(--aja-text-muted)]">
              <tr>
                <th className="px-3 py-2">Requisition</th>
                <th className="px-3 py-2">Received / Ordered</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Workflow Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aja-border)]">
              {procurementRequests.map((r) => {
                const nextSteps = ALLOWED_PROCUREMENT_TRANSITIONS[r.status] ?? [];
                const canReceive =
                  nextSteps.includes('PARTIALLY_RECEIVED') || nextSteps.includes('RECEIVED');
                return (
                  <tr key={r.id}>
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-[var(--aja-text)]">{r.itemDescription}</div>
                      <div className="font-mono text-[11px] text-[var(--aja-text-muted)]">
                        {r.requestRef} · {r.materialCategory} · Need by {r.requiredByDate}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] tabular-nums">
                      {r.quantityReceived} / {r.quantityOrdered} {r.unit}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] font-semibold">{r.status}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {canReceive && (
                          <input
                            type="number"
                            min="0.5"
                            step="0.5"
                            placeholder="Recv qty"
                            value={receiptInputs[r.id] ?? ''}
                            onChange={(e) =>
                              setReceiptInputs((prev) => ({ ...prev, [r.id]: e.target.value }))
                            }
                            className="w-20 rounded border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2 py-1 font-mono text-[11px]"
                          />
                        )}
                        {nextSteps.map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => handleAdvance(r.id, st)}
                            className={`rounded px-2.5 py-1 text-[11px] font-medium ${
                              st === 'APPROVED' || st === 'RECEIVED'
                                ? 'bg-emerald-600 text-white'
                                : st === 'REJECTED'
                                ? 'border border-rose-500/40 text-rose-600 dark:text-rose-300'
                                : 'border border-[var(--aja-border)] hover:bg-[var(--aja-surface-muted)]'
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Site Material Stock & Equipment Assets */}
      <div className="overflow-x-auto rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)]">
        <div className="border-b border-[var(--aja-border)] px-3 py-2 text-xs font-semibold text-[var(--aja-text)]">
          Site Material Stock & Equipment Inventory ({siteMaterialAssets.length})
        </div>
        {siteMaterialAssets.length === 0 ? (
          <div className="p-4 text-xs text-[var(--aja-text-muted)]">
            Site inventory updates automatically when procurement shipments are received or equipment is logged.
          </div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--aja-border)] bg-[var(--aja-surface-muted)] text-[11px] uppercase tracking-wide text-[var(--aja-text-muted)]">
              <tr>
                <th className="px-3 py-2">Asset Ref</th>
                <th className="px-3 py-2">Type</th>
                <th className="px-3 py-2 text-right">On Hand</th>
                <th className="px-3 py-2">Condition</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aja-border)]">
              {siteMaterialAssets.map((a) => (
                <tr key={a.id}>
                  <td className="px-3 py-2">
                    <span className="font-mono font-medium">{a.assetRef}</span> · {a.name}
                  </td>
                  <td className="px-3 py-2 font-mono text-[11px]">{a.assetType}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">
                    {a.quantityOnHand} {a.unit}
                  </td>
                  <td className="px-3 py-2 font-mono text-[11px]">{a.condition}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
