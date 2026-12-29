import React, { useMemo, useState } from 'react';
import { CheckCircle2, RotateCcw, ShieldAlert, XCircle } from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { useBookingStore } from '../../../context/BookingContext';
import { formatINR } from '../../../lib/commissionEngine';
import { getBookingCapabilities } from '../../../lib/booking/bookingPermissions';

export function BookingApprovalQueuePanel() {
  const { activeRole, activeMemberId } = useAjaStore();
  const {
    scopedBookings,
    approvals,
    verifyBookingStage,
    managerReviewBooking,
    approveNegotiatedPricing,
    approveBookingStage,
    confirmBookingStage,
    rejectBookingStage,
    returnBookingForCorrection,
  } = useBookingStore();

  const caps = getBookingCapabilities(activeRole);
  const [notesByBooking, setNotesByBooking] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; msg: string } | null>(null);

  const queueBookings = useMemo(
    () =>
      scopedBookings.filter((b) =>
        ['PENDING_VERIFICATION', 'PENDING_APPROVAL', 'APPROVED'].includes(b.meta.extendedStatus)
      ),
    [scopedBookings]
  );

  const runAction = (res: { ok: boolean; error?: string }, successMsg: string) => {
    if (!res.ok) {
      setFeedback({ tone: 'err', msg: res.error ?? 'Action blocked by governance policy.' });
      return;
    }
    setFeedback({ tone: 'ok', msg: successMsg });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4 text-xs">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--aja-accent)]">
            Multi-Stage Verification & Approval Governance
          </p>
          <p className="mt-1 text-[var(--aja-text-muted)]">
            Flow: PENDING_VERIFICATION → (Verify) → PENDING_APPROVAL → (Manager Review / Pricing Approval) → APPROVED → CONFIRMED. Self-approval by booking creator/agent is strictly prohibited.
          </p>
        </div>
        <span className="font-mono text-[11px] text-[var(--aja-text)] tabular-nums">
          Queue: {queueBookings.length} booking(s)
        </span>
      </div>

      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between rounded-md border px-4 py-2.5 text-xs ${
            feedback.tone === 'ok'
              ? 'border-[#1E7E5A]/45 bg-[#1E7E5A]/10 text-[#44B688]'
              : 'border-[#C94C4C]/45 bg-[#C94C4C]/10 text-[#E57373]'
          }`}
        >
          <span>{feedback.msg}</span>
          <button type="button" onClick={() => setFeedback(null)} className="ml-4 underline">
            Dismiss
          </button>
        </div>
      )}

      {queueBookings.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[var(--aja-border)] bg-[var(--aja-surface)] p-8 text-center text-xs text-[var(--aja-text-subtle)]">
          No bookings currently pending verification, approval, or confirmation in your role scope.
        </div>
      ) : (
        <div className="space-y-4">
          {queueBookings.map((b) => {
            const note = notesByBooking[b.bookingId] ?? '';
            const isSelfCreated =
              b.meta.createdByActorId === activeMemberId || b.agentMemberId === activeMemberId;
            return (
              <div
                key={b.bookingId}
                className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-xs text-[var(--aja-accent)]">
                      {b.bookingId} · {b.meta.extendedStatus}
                    </p>
                    <h3 className="mt-1 font-display text-lg font-medium text-[var(--aja-text)]">
                      {b.ventureName} — Plot {b.plotNumber} ({b.customerName})
                    </h3>
                    <p className="mt-1 text-xs text-[var(--aja-text-muted)] tabular-nums">
                      Published: {formatINR(b.meta.publishedPrice)} · Agreed:{' '}
                      <strong>{formatINR(b.meta.agreedPrice)}</strong> (
                      {b.meta.pricingApprovalStatus}) · Agent: {b.agentName}
                    </p>
                  </div>
                  {isSelfCreated && (
                    <span className="inline-flex items-center gap-1 rounded border border-[#C9A45C]/50 bg-[#C9A45C]/10 px-2.5 py-1 font-mono text-[10px] text-[#C9A45C]">
                      <ShieldAlert className="h-3 w-3" /> Self-Approval Guard Active
                    </span>
                  )}
                </div>

                {b.meta.pricingApprovalStatus === 'NEGOTIATION_PENDING' && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-[#C9A45C]/40 bg-[#C9A45C]/5 p-3 text-xs">
                    <div>
                      <p className="font-semibold text-[#C9A45C]">
                        Negotiated Price Approval Required
                      </p>
                      <p className="text-[var(--aja-text-muted)]">
                        Reason: {b.meta.negotiatedDiscountReason ?? 'No justification provided'}
                      </p>
                    </div>
                    {caps.canApproveNegotiatedPrice && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              approveNegotiatedPricing(
                                b.bookingId,
                                true,
                                note || 'Negotiated price approved'
                              ),
                              `Negotiated price approved for ${b.bookingId}.`
                            )
                          }
                          className="rounded bg-[#1E7E5A] px-3 py-1.5 text-[11px] font-semibold text-white"
                        >
                          Approve Price
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              approveNegotiatedPricing(
                                b.bookingId,
                                false,
                                note || 'Negotiated price rejected'
                              ),
                              `Negotiated price rejected for ${b.bookingId}.`
                            )
                          }
                          className="rounded border border-[#C94C4C]/60 px-3 py-1.5 text-[11px] text-[#E57373]"
                        >
                          Reject Price
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={note}
                    onChange={(e) =>
                      setNotesByBooking((prev) => ({ ...prev, [b.bookingId]: e.target.value }))
                    }
                    placeholder="Decision / verification / rejection / return note..."
                    className="min-w-[240px] flex-1 rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
                  />

                  {b.meta.extendedStatus === 'PENDING_VERIFICATION' && caps.canVerifyBooking && (
                    <button
                      type="button"
                      onClick={() =>
                        runAction(
                          verifyBookingStage(b.bookingId, note),
                          `${b.bookingId} verified and moved to PENDING_APPROVAL.`
                        )
                      }
                      className="inline-flex items-center gap-1 rounded bg-[var(--aja-accent)] px-3 py-2 text-xs font-semibold text-[var(--aja-accent-fg)]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Verify Booking
                    </button>
                  )}

                  {b.meta.extendedStatus === 'PENDING_APPROVAL' &&
                    caps.canManagerReviewBooking &&
                    !b.meta.managerReviewedAt && (
                      <button
                        type="button"
                        onClick={() =>
                          runAction(
                            managerReviewBooking(b.bookingId, note),
                            `Manager review logged for ${b.bookingId}.`
                          )
                        }
                        className="rounded border border-[var(--aja-accent)]/60 px-3 py-2 text-xs text-[var(--aja-accent)]"
                      >
                        Log Manager Review
                      </button>
                    )}

                  {b.meta.extendedStatus === 'PENDING_APPROVAL' && caps.canApproveBooking && (
                    <button
                      type="button"
                      onClick={() =>
                        runAction(
                          approveBookingStage(b.bookingId, note),
                          `${b.bookingId} approved by management.`
                        )
                      }
                      className="inline-flex items-center gap-1 rounded bg-[#1E7E5A] px-3 py-2 text-xs font-semibold text-white"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Approve Booking
                    </button>
                  )}

                  {b.meta.extendedStatus === 'APPROVED' && caps.canConfirmBooking && (
                    <button
                      type="button"
                      onClick={() =>
                        runAction(
                          confirmBookingStage(b.bookingId, note),
                          `${b.bookingId} CONFIRMED and plot marked SOLD/BOOKED.`
                        )
                      }
                      className="inline-flex items-center gap-1 rounded bg-[var(--aja-accent)] px-3 py-2 text-xs font-semibold text-[var(--aja-accent-fg)]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Confirm Plot Booking
                    </button>
                  )}

                  {(caps.canVerifyBooking || caps.canApproveBooking) &&
                    b.meta.extendedStatus !== 'APPROVED' && (
                      <button
                        type="button"
                        onClick={() =>
                          runAction(
                            returnBookingForCorrection(b.bookingId, note),
                            `${b.bookingId} returned to DRAFT for correction.`
                          )
                        }
                        className="inline-flex items-center gap-1 rounded border border-[var(--aja-border-strong)] px-3 py-2 text-xs text-[var(--aja-text-muted)]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> Return
                      </button>
                    )}

                  {(caps.canVerifyBooking || caps.canApproveBooking) && (
                    <button
                      type="button"
                      onClick={() =>
                        runAction(
                          rejectBookingStage(b.bookingId, note),
                          `${b.bookingId} rejected and plot released.`
                        )
                      }
                      className="inline-flex items-center gap-1 rounded border border-[#C94C4C]/60 px-3 py-2 text-xs text-[#E57373]"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Reject
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Approval Audit History Table */}
      <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5 space-y-3">
        <h3 className="font-display text-lg font-medium text-[var(--aja-text)]">
          Approval & Verification Decision History ({approvals.length})
        </h3>
        {approvals.length === 0 ? (
          <p className="text-xs text-[var(--aja-text-subtle)]">
            No approval decisions recorded in this session yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--aja-border)] font-mono text-[10px] uppercase text-[var(--aja-text-subtle)]">
                  <th className="py-2 pr-3">Ref</th>
                  <th className="py-2 pr-3">Booking</th>
                  <th className="py-2 pr-3">Stage</th>
                  <th className="py-2 pr-3">Transition</th>
                  <th className="py-2 pr-3">Actor</th>
                  <th className="py-2 pr-3">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--aja-border)]">
                {approvals.map((a) => (
                  <tr key={a.id}>
                    <td className="py-2 pr-3 font-mono text-[var(--aja-accent)]">{a.approvalRef}</td>
                    <td className="py-2 pr-3 font-mono">{a.bookingId}</td>
                    <td className="py-2 pr-3 font-mono">{a.stage}</td>
                    <td className="py-2 pr-3 font-mono text-[11px]">
                      {a.previousStatus} → {a.nextStatus}
                    </td>
                    <td className="py-2 pr-3 text-[var(--aja-text-muted)]">
                      {a.actorName} ({a.actorRole})
                    </td>
                    <td className="py-2 text-[var(--aja-text-muted)]">{a.notes}</td>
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
