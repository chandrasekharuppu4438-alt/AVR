import React, { useState } from 'react';
import { AlertTriangle, FileText, Save } from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { useFinancialStore } from '../../../context/FinancialContext';
import { getFinanceCapabilities } from '../../../lib/finance/financePermissions';
import { formatPaiseINR, paiseToRupees } from '../../../lib/finance/moneyMath';
import type { GstSupplyType } from '../../../types/finance';

export function TaxManagementPanel() {
  const { activeRole } = useAjaStore();
  const {
    activeTaxConfig,
    taxConfigs,
    scopedTaxDeductions,
    updateTaxConfiguration,
    saveTaxFilingMetadata,
  } = useFinancialStore();
  const caps = getFinanceCapabilities(activeRole);

  const [tdsApplicable, setTdsApplicable] = useState(activeTaxConfig.tdsApplicable);
  const [tdsSectionRef, setTdsSectionRef] = useState(activeTaxConfig.tdsSectionRef);
  const [tdsRatePercent, setTdsRatePercent] = useState(activeTaxConfig.tdsRateBps / 100);
  const [tdsThresholdInr, setTdsThresholdInr] = useState(
    paiseToRupees(activeTaxConfig.tdsThresholdAnnualPaise)
  );
  const [gstRegistered, setGstRegistered] = useState(activeTaxConfig.gstRegistered);
  const [gstSupplyType, setGstSupplyType] = useState<GstSupplyType>(activeTaxConfig.gstSupplyType);
  const [gstRatePercent, setGstRatePercent] = useState(activeTaxConfig.gstTotalRateBps / 100);
  const [companyGstin, setCompanyGstin] = useState(activeTaxConfig.companyGstinConfigured ?? '');
  const [caApproved, setCaApproved] = useState(activeTaxConfig.isOfficialCaApproved);
  const [caNote, setCaNote] = useState(activeTaxConfig.caConfirmationNote);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const [editingTaxId, setEditingTaxId] = useState<string | null>(null);
  const [challanRef, setChallanRef] = useState('');
  const [certificateRef, setCertificateRef] = useState('');

  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    const res = updateTaxConfiguration({
      tdsApplicable,
      tdsSectionRef,
      tdsRatePercent,
      tdsThresholdAnnualInr: tdsThresholdInr,
      gstRegistered,
      gstSupplyType,
      gstTotalRatePercent: gstRatePercent,
      isOfficialCaApproved: caApproved,
      caConfirmationNote: caNote,
      companyGstinConfigured: companyGstin.trim() || null,
    });
    if (!res.ok) {
      setFeedback({ tone: 'error', text: res.error ?? 'Failed to publish tax configuration.' });
    } else if (res.data) {
      setFeedback({
        tone: 'success',
        text: `Published versioned tax rule ${res.data.version}.`,
      });
    }
  };

  const handleSaveChallan = () => {
    if (!editingTaxId) return;
    const res = saveTaxFilingMetadata({
      taxRecordId: editingTaxId,
      challanRef,
      certificateRef,
    });
    if (!res.ok) {
      setFeedback({ tone: 'error', text: res.error ?? 'Could not save filing metadata.' });
    } else {
      setFeedback({ tone: 'success', text: 'TDS challan / certificate metadata saved.' });
      setEditingTaxId(null);
      setChallanRef('');
      setCertificateRef('');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-medium text-[var(--aja-text)]">
          Configurable Tax, TDS & GST Management (8.6)
        </h2>
        <p className="mt-1 text-xs text-[var(--aja-text-muted)]">
          Versioned tax rules separating provisional estimates from CA-approved configurations. Never hardcodes statutory percentages, never assumes GST registration, and never fabricates GSTIN or PAN numbers.
        </p>
      </div>

      {/* Governance Disclosure Banner */}
      <div className="flex items-start gap-2.5 rounded-lg border border-[#D97706]/40 bg-[#D97706]/10 p-4 text-xs text-[var(--aja-text)]">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
        <div>
          <span className="font-semibold">
            Active Rule: {activeTaxConfig.version} ({activeTaxConfig.isOfficialCaApproved ? 'CA-APPROVED' : 'PROVISIONAL ESTIMATE — DEC-03 OPEN'})
          </span>
          <p className="mt-0.5 text-[var(--aja-text-muted)]">
            {activeTaxConfig.caConfirmationNote} Statutory tax invoices are never auto-issued without verified CA &amp; company GST configuration.
          </p>
        </div>
      </div>

      {/* Configurable Versioned Tax Rule Editor */}
      {caps.canManageTaxConfig && (
        <form
          onSubmit={handleSaveConfig}
          className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--aja-text-muted)]">
              Publish New Versioned Tax Rule ({taxConfigs.length} version(s) stored)
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="flex items-center gap-2 text-xs text-[var(--aja-text)]">
              <input
                type="checkbox"
                checked={tdsApplicable}
                onChange={(e) => setTdsApplicable(e.target.checked)}
              />
              TDS Applicable
            </label>
            <div>
              <label className="mb-1 block text-[11px] text-[var(--aja-text-muted)]">TDS Section Ref</label>
              <input
                type="text"
                value={tdsSectionRef}
                onChange={(e) => setTdsSectionRef(e.target.value)}
                className="w-full rounded border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs text-[var(--aja-text)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[var(--aja-text-muted)]">TDS Rate (%)</label>
              <input
                type="number"
                min={0}
                max={30}
                step={0.1}
                value={tdsRatePercent}
                onChange={(e) => setTdsRatePercent(Number(e.target.value))}
                className="w-full rounded border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2.5 py-1.5 font-mono text-xs text-[var(--aja-text)] tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[var(--aja-text-muted)]">
                Annual TDS Threshold (INR)
              </label>
              <input
                type="number"
                min={0}
                step={500}
                value={tdsThresholdInr}
                onChange={(e) => setTdsThresholdInr(Number(e.target.value))}
                className="w-full rounded border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2.5 py-1.5 font-mono text-xs text-[var(--aja-text)] tabular-nums"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-[var(--aja-text)]">
              <input
                type="checkbox"
                checked={gstRegistered}
                onChange={(e) => setGstRegistered(e.target.checked)}
              />
              GST Registered (explicitly confirmed)
            </label>
            <div>
              <label className="mb-1 block text-[11px] text-[var(--aja-text-muted)]">GST Supply Type</label>
              <select
                value={gstSupplyType}
                disabled={!gstRegistered}
                onChange={(e) => setGstSupplyType(e.target.value as GstSupplyType)}
                className="w-full rounded border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs text-[var(--aja-text)] disabled:opacity-40"
              >
                <option value="NOT_APPLICABLE">NOT_APPLICABLE</option>
                <option value="INTRA_STATE_CGST_SGST">INTRA_STATE (CGST + SGST)</option>
                <option value="INTER_STATE_IGST">INTER_STATE (IGST)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[var(--aja-text-muted)]">GST Rate (%)</label>
              <input
                type="number"
                min={0}
                max={28}
                step={0.5}
                disabled={!gstRegistered}
                value={gstRatePercent}
                onChange={(e) => setGstRatePercent(Number(e.target.value))}
                className="w-full rounded border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2.5 py-1.5 font-mono text-xs text-[var(--aja-text)] disabled:opacity-40"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[var(--aja-text-muted)]">
                Verified Company GSTIN (optional)
              </label>
              <input
                type="text"
                disabled={!gstRegistered}
                value={companyGstin}
                onChange={(e) => setCompanyGstin(e.target.value.toUpperCase())}
                placeholder="Leave blank if unregistered"
                className="w-full rounded border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2.5 py-1.5 font-mono text-xs text-[var(--aja-text)] disabled:opacity-40"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="flex items-center gap-2 text-xs text-[var(--aja-text)]">
              <input
                type="checkbox"
                checked={caApproved}
                onChange={(e) => setCaApproved(e.target.checked)}
              />
              Mark as CA-Approved Official Configuration
            </label>
            <input
              type="text"
              value={caNote}
              onChange={(e) => setCaNote(e.target.value)}
              placeholder="CA sign-off / governance note"
              className="sm:col-span-2 rounded border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-1.5 text-xs text-[var(--aja-text)]"
            />
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--aja-accent)] px-4 py-2 text-xs font-semibold text-[var(--aja-accent-fg)]"
          >
            <Save className="h-3.5 w-3.5" />
            Save Versioned Tax Rule
          </button>

          {feedback && (
            <div
              role="status"
              className={`rounded-md border px-3 py-2 text-xs ${
                feedback.tone === 'success'
                  ? 'border-[#16A34A]/40 bg-[#16A34A]/10 text-[#16A34A]'
                  : 'border-[#DC2626]/40 bg-[#DC2626]/10 text-[#DC2626]'
              }`}
            >
              {feedback.text}
            </div>
          )}
        </form>
      )}

      {/* Tax Deduction & Challan/Certificate Register */}
      <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)]">
        <div className="border-b border-[var(--aja-border)] px-5 py-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--aja-text-muted)]">
            <FileText className="h-3.5 w-3.5 text-[var(--aja-accent)]" />
            TDS & GST Deduction Register ({scopedTaxDeductions.length})
          </h3>
        </div>

        {editingTaxId && (
          <div className="mx-5 mt-3 flex flex-wrap items-center gap-2 rounded border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] p-3">
            <input
              type="text"
              value={challanRef}
              onChange={(e) => setChallanRef(e.target.value)}
              placeholder="TDS Challan Ref (e.g. CHL-281-...)"
              className="rounded border border-[var(--aja-border-strong)] bg-[var(--aja-surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--aja-text)]"
            />
            <input
              type="text"
              value={certificateRef}
              onChange={(e) => setCertificateRef(e.target.value)}
              placeholder="Form 16A Certificate Ref"
              className="rounded border border-[var(--aja-border-strong)] bg-[var(--aja-surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--aja-text)]"
            />
            <button
              type="button"
              onClick={handleSaveChallan}
              className="rounded bg-[var(--aja-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--aja-accent-fg)]"
            >
              Save Filing Refs
            </button>
            <button
              type="button"
              onClick={() => setEditingTaxId(null)}
              className="rounded border border-[var(--aja-border-strong)] px-3 py-1.5 text-xs text-[var(--aja-text-muted)]"
            >
              Cancel
            </button>
          </div>
        )}

        {scopedTaxDeductions.length === 0 ? (
          <div className="p-6 text-center text-xs text-[var(--aja-text-muted)]">
            No TDS or GST deduction records generated yet. Create a settlement or payout to record tax deductions.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-[var(--aja-border)] text-[11px] text-[var(--aja-text-subtle)]">
                  <th className="px-4 py-2.5">Tax Ref</th>
                  <th className="px-4 py-2.5">FY</th>
                  <th className="px-4 py-2.5">Member</th>
                  <th className="px-4 py-2.5 text-right">Gross</th>
                  <th className="px-4 py-2.5 text-right">TDS</th>
                  <th className="px-4 py-2.5 text-right">GST</th>
                  <th className="px-4 py-2.5 text-right">Net Payable</th>
                  <th className="px-4 py-2.5">Classification</th>
                  <th className="px-4 py-2.5">Challan / Cert</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--aja-border)]/60">
                {scopedTaxDeductions.map((t) => (
                  <tr key={t.id}>
                    <td className="px-4 py-2.5 font-mono text-[var(--aja-accent)]">{t.taxRecordRef}</td>
                    <td className="px-4 py-2.5 font-mono">{t.financialYear}</td>
                    <td className="px-4 py-2.5 font-medium">{t.memberName}</td>
                    <td className="px-4 py-2.5 text-right font-mono">
                      {formatPaiseINR(t.grossCommissionPaise, true)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-[#D97706]">
                      {formatPaiseINR(t.tdsAmountPaise, true)} ({(t.tdsRateBps / 100).toFixed(1)}%)
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono">
                      {formatPaiseINR(t.totalGstPaise, true)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-[#16A34A]">
                      {formatPaiseINR(t.netPayablePaise, true)}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px]">
                      {t.isEstimate ? (
                        <span className="text-[#D97706]">ESTIMATE</span>
                      ) : (
                        <span className="text-[#16A34A]">CA_APPROVED</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px]">
                      {t.challanRef || t.certificateRef ? (
                        <span>
                          {[t.challanRef, t.certificateRef].filter(Boolean).join(' · ')}
                        </span>
                      ) : caps.canManageTaxConfig ? (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTaxId(t.id);
                            setChallanRef(t.challanRef ?? '');
                            setCertificateRef(t.certificateRef ?? '');
                          }}
                          className="text-[var(--aja-accent)] underline"
                        >
                          Add Refs
                        </button>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
