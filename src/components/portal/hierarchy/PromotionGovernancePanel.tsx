import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, TrendingUp, XCircle } from 'lucide-react';
import { PROMOTION_RULES } from '../../../lib/businessRules';
import { useHierarchyStore } from '../../../context/HierarchyContext';

export function PromotionGovernancePanel() {
  const {
    capabilities,
    promotionEvaluations,
    promotionRequests,
    submitPromotionRequest,
    decidePromotion,
  } = useHierarchyStore();

  const [ccAckByMember, setCcAckByMember] = useState<Record<string, boolean>>({});
  const [notesByReq, setNotesByReq] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const handleRequest = (memberId: string, needsCcAck: boolean) => {
    const res = submitPromotionRequest(memberId, needsCcAck ? Boolean(ccAckByMember[memberId]) : false);
    if (!res.ok) {
      setFeedback({ tone: 'err', text: res.error ?? 'Could not submit promotion request.' });
      return;
    }
    setFeedback({
      tone: 'ok',
      text: `Promotion request ${res.data?.requestId} submitted for executive review.`,
    });
  };

  const handleDecision = (requestId: string, approve: boolean, isCcTarget: boolean) => {
    const res = decidePromotion(requestId, approve, notesByReq[requestId] ?? '', isCcTarget);
    if (!res.ok) {
      setFeedback({ tone: 'err', text: res.error ?? 'Promotion decision blocked.' });
      return;
    }
    setFeedback({
      tone: 'ok',
      text: approve
        ? `Promotion ${requestId} approved and member cadre upgraded.`
        : `Promotion ${requestId} declined and logged.`,
    });
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          role="status"
          className={`rounded-md border px-4 py-2.5 text-xs ${
            feedback.tone === 'ok'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
              : 'border-rose-500/40 bg-rose-500/10 text-rose-400'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Official 8-Step AJA Cadre Progression Matrix */}
      <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--aja-border)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-[var(--aja-accent)]" />
            <h3 className="text-sm font-semibold text-[var(--aja-text)]">
              AJA Deterministic Cadre Progression Rules ({PROMOTION_RULES.length} Transitions)
            </h3>
          </div>
          <span className="font-mono text-[11px] text-[var(--aja-text-subtle)]">
            No Recruitment-Only Rewards · KYC Mandatory · Admin Approval
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--aja-border)] font-mono text-[10px] uppercase text-[var(--aja-text-subtle)]">
              <tr>
                <th className="px-4 py-2.5">Transition</th>
                <th className="px-4 py-2.5">Qualification Criteria</th>
                <th className="px-4 py-2.5">Governance Policy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aja-border)]">
              {PROMOTION_RULES.map((rule) => (
                <tr key={`${rule.fromRank}-${rule.toRank}`}>
                  <td className="px-4 py-2.5 font-mono font-semibold text-[var(--aja-accent)]">
                    {rule.fromRank} → {rule.toRank}
                  </td>
                  <td className="px-4 py-2.5 text-[var(--aja-text)]">{rule.summary}</td>
                  <td className="px-4 py-2.5 text-[var(--aja-text-muted)]">
                    {rule.toRank === 'CC'
                      ? 'Locks commission to 0% permanently · Chairman / Sr Mgmt approval'
                      : 'Verified real estate sales backing required · KYC verified'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Live Eligibility Table */}
      <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)]">
        <div className="flex items-center justify-between border-b border-[var(--aja-border)] px-5 py-3.5">
          <h3 className="text-sm font-semibold text-[var(--aja-text)]">
            Live Member Promotion Eligibility ({promotionEvaluations.length})
          </h3>
          <span className="font-mono text-[11px] text-[var(--aja-text-subtle)]">
            Computed from Verified Bookings & Active Downlines
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--aja-border)] font-mono text-[10px] uppercase text-[var(--aja-text-subtle)]">
              <tr>
                <th className="px-4 py-2.5">Member</th>
                <th className="px-4 py-2.5">Path</th>
                <th className="px-4 py-2.5">Verified Progress</th>
                <th className="px-4 py-2.5">Status / Gates</th>
                <th className="px-4 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aja-border)]">
              {promotionEvaluations.map((ev) => {
                const hasPending = promotionRequests.some(
                  (r) => r.memberId === ev.memberId && r.status === 'PENDING'
                );
                return (
                  <tr key={ev.memberId}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[var(--aja-text)]">{ev.memberName}</p>
                      <p className="font-mono text-[11px] text-[var(--aja-text-subtle)]">
                        {ev.memberId} · KYC {ev.kycVerified ? 'VERIFIED' : 'INCOMPLETE'}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono">
                      <span className="font-semibold text-[var(--aja-accent)]">
                        {ev.currentRank}
                      </span>{' '}
                      →{' '}
                      <span className="text-[var(--aja-text)]">{ev.nextRank ?? 'MAX'}</span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2 font-mono tabular-nums">
                        <span>
                          {ev.requiredUnitType === 'MAX_RANK'
                            ? 'Apex'
                            : `${ev.actualCount} / ${ev.requiredCount}`}
                        </span>
                        <span className="text-[var(--aja-text-subtle)]">
                          ({ev.progressPercent}%)
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[var(--aja-text-muted)]">
                        {ev.ruleSummary}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      {ev.isEligible ? (
                        <span className="font-mono font-semibold text-emerald-500">
                          ELIGIBLE FOR REVIEW
                        </span>
                      ) : (
                        <span className="text-[11px] text-[var(--aja-text-muted)]">
                          {ev.blockingReasons[0]}
                        </span>
                      )}
                      {ev.zeroCommissionTransitionNotice && ev.isEligible && (
                        <label className="mt-1.5 flex items-center gap-1.5 text-[11px] text-amber-500">
                          <input
                            type="checkbox"
                            checked={Boolean(ccAckByMember[ev.memberId])}
                            onChange={(e) =>
                              setCcAckByMember((prev) => ({
                                ...prev,
                                [ev.memberId]: e.target.checked,
                              }))
                            }
                          />
                          Confirm CC 0% commission lock
                        </label>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {hasPending ? (
                        <span className="font-mono text-[11px] text-amber-500">
                          PENDING APPROVAL
                        </span>
                      ) : ev.isEligible && capabilities.canRequestPromotion ? (
                        <button
                          type="button"
                          onClick={() =>
                            handleRequest(ev.memberId, ev.zeroCommissionTransitionNotice)
                          }
                          className="rounded-md bg-[var(--aja-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--aja-accent-fg)]"
                        >
                          Request Upgrade
                        </button>
                      ) : (
                        <span className="font-mono text-[11px] text-[var(--aja-text-subtle)]">
                          —
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Promotion Approval Queue */}
      <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)]">
        <div className="flex items-center justify-between border-b border-[var(--aja-border)] px-5 py-3.5">
          <h3 className="text-sm font-semibold text-[var(--aja-text)]">
            Promotion Approval Queue ({promotionRequests.length})
          </h3>
          <span className="font-mono text-[11px] text-[var(--aja-text-subtle)]">
            Anti-Self-Promotion · Chairman / Senior Mgmt Decision
          </span>
        </div>

        {promotionRequests.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--aja-text-muted)]">
            No promotion requests queued yet. Eligible members can submit a governed request above.
          </div>
        ) : (
          <div className="divide-y divide-[var(--aja-border)]">
            {promotionRequests.map((req) => (
              <div key={req.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-[var(--aja-accent)]">
                      {req.requestId}
                    </span>
                    <span className="font-medium text-[var(--aja-text)]">
                      {req.memberName} ({req.memberId})
                    </span>
                    <span className="font-mono text-[var(--aja-text)]">
                      {req.fromRank} → {req.toRank}
                    </span>
                    <span
                      className={`font-mono text-[11px] font-semibold ${
                        req.status === 'APPROVED'
                          ? 'text-emerald-500'
                          : req.status === 'REJECTED'
                          ? 'text-rose-500'
                          : 'text-amber-500'
                      }`}
                    >
                      {req.status}
                    </span>
                  </div>
                  <p className="mt-1 text-[var(--aja-text-muted)]">
                    Verified metric: {req.verifiedMetricCount}/{req.requiredMetricCount} ({req.ruleSummary}) ·
                    Submitted by {req.requestedByName}
                  </p>
                  {req.toRank === 'CC' && (
                    <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-amber-500">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Chairman Club (CC) permanently locks differential commission to 0%.
                    </p>
                  )}
                  {req.decidedAt && (
                    <p className="mt-1 text-[var(--aja-text-subtle)]">
                      Decided by {req.decidedByName} ({req.decidedByRole}): {req.decisionNote}
                    </p>
                  )}
                </div>

                {req.status === 'PENDING' && capabilities.canApprovePromotion && (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={notesByReq[req.requestId] ?? ''}
                      onChange={(e) =>
                        setNotesByReq((prev) => ({ ...prev, [req.requestId]: e.target.value }))
                      }
                      placeholder="Review note"
                      className="w-44 rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs text-[var(--aja-text)]"
                    />
                    <button
                      type="button"
                      onClick={() => handleDecision(req.requestId, true, req.toRank === 'CC')}
                      className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDecision(req.requestId, false, req.toRank === 'CC')}
                      className="inline-flex items-center gap-1 rounded-md border border-rose-500/50 px-3 py-1.5 text-xs font-medium text-rose-400 hover:bg-rose-500/10"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
