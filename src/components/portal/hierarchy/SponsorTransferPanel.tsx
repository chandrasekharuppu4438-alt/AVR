import React, { useMemo, useState } from 'react';
import { ArrowRightLeft, CheckCircle2, Lock, ShieldAlert, XCircle } from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { useHierarchyStore } from '../../../context/HierarchyContext';
import { wouldCreateHierarchyCycle } from '../../../lib/hierarchy/hierarchyGraphService';

export function SponsorTransferPanel() {
  const { members, activeRole } = useAjaStore();
  const {
    capabilities,
    visibleMembers,
    transferRequests,
    requestSponsorTransfer,
    decideSponsorTransfer,
  } = useHierarchyStore();

  const transferableMembers = useMemo(
    () => visibleMembers.filter((m) => m.rank !== 'CC'),
    [visibleMembers]
  );

  const [targetMemberId, setTargetMemberId] = useState(transferableMembers[0]?.memberId ?? '');
  const [proposedSponsorId, setProposedSponsorId] = useState(members[0]?.memberId ?? '');
  const [reason, setReason] = useState('');
  const [decisionNotes, setDecisionNotes] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const liveCycleCheck = useMemo(() => {
    if (!targetMemberId || !proposedSponsorId) return { wouldCycle: false };
    return wouldCreateHierarchyCycle(members, targetMemberId, proposedSponsorId);
  }, [members, targetMemberId, proposedSponsorId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = requestSponsorTransfer(targetMemberId, proposedSponsorId, reason);
    if (!res.ok) {
      setFeedback({ tone: 'err', text: res.error ?? 'Could not create transfer request.' });
      return;
    }
    setFeedback({
      tone: 'ok',
      text: `Transfer request ${res.data?.transferId} queued for Chairman / Senior Management approval.`,
    });
    setReason('');
  };

  const handleDecision = (transferId: string, approve: boolean) => {
    const res = decideSponsorTransfer(transferId, approve, decisionNotes[transferId] ?? '');
    if (!res.ok) {
      setFeedback({ tone: 'err', text: res.error ?? 'Decision blocked.' });
      return;
    }
    setFeedback({
      tone: 'ok',
      text: approve
        ? `Transfer ${transferId} approved. Historical booking sponsor chains preserved untouched.`
        : `Transfer ${transferId} rejected and logged.`,
    });
  };

  return (
    <div className="space-y-6">
      {/* Immutability Notice */}
      <div className="flex flex-wrap items-start gap-3 rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4 text-xs">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--aja-accent)]" />
        <div>
          <p className="font-semibold text-[var(--aja-text)]">
            Historical Booking Sponsor Chain Immutability Guarantee
          </p>
          <p className="mt-0.5 text-[var(--aja-text-muted)]">
            Reassigning a member&apos;s sponsor applies strictly to future bookings. All previously
            created bookings retain their locked <code className="font-mono">sponsorChainIds</code>{' '}
            snapshot so verified commission calculations and ledger settlements never drift
            retroactively.
          </p>
        </div>
      </div>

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

      {/* Request Form */}
      {capabilities.canRequestSponsorTransfer ? (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5"
        >
          <div className="flex items-center gap-2">
            <ArrowRightLeft className="h-4 w-4 text-[var(--aja-accent)]" />
            <h3 className="text-sm font-semibold text-[var(--aja-text)]">
              Initiate Governed Sponsor Reassignment
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">
                Target Member
              </label>
              <select
                value={targetMemberId}
                onChange={(e) => setTargetMemberId(e.target.value)}
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
              >
                {transferableMembers.map((m) => (
                  <option key={m.memberId} value={m.memberId}>
                    {m.name} ({m.memberId} · {m.rank}) — curr: {m.parentMemberId ?? 'ROOT'}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">
                Proposed New Sponsor
              </label>
              <select
                value={proposedSponsorId}
                onChange={(e) => setProposedSponsorId(e.target.value)}
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
              >
                {members
                  .filter((m) => m.accountStatus === 'ACTIVE')
                  .map((m) => (
                    <option key={m.memberId} value={m.memberId}>
                      {m.name} ({m.memberId} · {m.rank})
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">
                Governance Justification *
              </label>
              <input
                type="text"
                required
                minLength={8}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Regional branch realignment approved by Zonal Desk"
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)] focus:border-[var(--aja-accent)] focus:outline-none"
              />
            </div>
          </div>

          {liveCycleCheck.wouldCycle && (
            <div className="flex items-center gap-2 rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>{liveCycleCheck.reason}</span>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={liveCycleCheck.wouldCycle || !targetMemberId || !proposedSponsorId}
              className="rounded-md bg-[var(--aja-accent)] px-4 py-2 text-xs font-semibold text-[var(--aja-accent-fg)] disabled:opacity-40"
            >
              Submit Transfer Request
            </button>
          </div>
        </form>
      ) : (
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4 text-xs text-[var(--aja-text-muted)]">
          Sponsor reassignment requests are restricted to Managers, Senior Management, and Chairman
          ({activeRole} has read-only visibility).
        </div>
      )}

      {/* Transfer Queue & Immutable Audit History */}
      <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)]">
        <div className="flex items-center justify-between border-b border-[var(--aja-border)] px-5 py-3.5">
          <h3 className="text-sm font-semibold text-[var(--aja-text)]">
            Sponsor Transfer Governance Queue & History ({transferRequests.length})
          </h3>
          <span className="font-mono text-[11px] text-[var(--aja-text-subtle)]">
            Maker-Checker · Anti-Cycle Enforced
          </span>
        </div>

        {transferRequests.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--aja-text-muted)]">
            No sponsor transfer requests recorded yet. Submitted requests appear here for Chairman or
            Senior Management decision.
          </div>
        ) : (
          <div className="divide-y divide-[var(--aja-border)]">
            {transferRequests.map((req) => (
              <div key={req.id} className="space-y-3 p-4 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold text-[var(--aja-accent)]">
                        {req.transferId}
                      </span>
                      <span className="font-medium text-[var(--aja-text)]">
                        {req.targetMemberName} ({req.targetMemberId} · {req.targetRank})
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
                      Sponsor: <span className="text-[var(--aja-text)]">{req.previousSponsorName}</span>{' '}
                      → <span className="text-[var(--aja-text)]">{req.proposedSponsorName}</span>
                    </p>
                    <p className="mt-1 text-[var(--aja-text-subtle)]">
                      Reason: {req.reason} · Requested by {req.requestedByName} ({req.requestedByRole})
                    </p>
                    {req.decidedAt && (
                      <p className="mt-1 text-[var(--aja-text-subtle)]">
                        Decision by {req.decidedByName} ({req.decidedByRole}): {req.decisionNote}
                      </p>
                    )}
                  </div>

                  {req.status === 'PENDING' && capabilities.canApproveSponsorTransfer && (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={decisionNotes[req.transferId] ?? ''}
                        onChange={(e) =>
                          setDecisionNotes((prev) => ({
                            ...prev,
                            [req.transferId]: e.target.value,
                          }))
                        }
                        placeholder="Approval / rejection note"
                        className="w-48 rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs text-[var(--aja-text)]"
                      />
                      <button
                        type="button"
                        onClick={() => handleDecision(req.transferId, true)}
                        className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDecision(req.transferId, false)}
                        className="inline-flex items-center gap-1 rounded-md border border-rose-500/50 px-3 py-1.5 text-xs font-medium text-rose-400 hover:bg-rose-500/10"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
