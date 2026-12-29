import React, { useState } from 'react';
import { Bell, Lock, ShieldCheck, AlertTriangle } from 'lucide-react';
import { useGovernanceStore } from '../../../context/GovernanceContext';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { PrivacyRequestType } from '../../../types/governance';

export const PrivacyNotificationsPanel: React.FC = () => {
  const {
    capabilities,
    privacyRequests,
    approvedTemplates,
    omnichannelStatuses,
    submitPrivacyRequest,
    resolvePrivacyRequestAction,
  } = useGovernanceStore();
  const { channelPrefs, updateChannelPrefs } = useAjaStore();

  const [subjectName, setSubjectName] = useState('');
  const [subjectContact, setSubjectContact] = useState('');
  const [requestType, setRequestType] = useState<PrivacyRequestType>('ACCESS_EXPORT');
  const [reason, setReason] = useState('');
  const [statusMessage, setStatusMessage] = useState<{ tone: 'ok' | 'err'; text: string } | null>(
    null
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = submitPrivacyRequest({
      subjectName,
      subjectContact,
      requestType,
      reason,
    });
    if (!res.ok) {
      setStatusMessage({ tone: 'err', text: res.error ?? 'Could not submit DPDP request.' });
      return;
    }
    setStatusMessage({
      tone: 'ok',
      text: `Logged ${res.data?.requestId} (${res.data?.requestType}). Erasure requests retain statutory ledgers by law.`,
    });
    setSubjectName('');
    setSubjectContact('');
    setReason('');
  };

  const handleResolve = (requestId: string, outcome: 'COMPLETED' | 'RETAINED_BY_LAW') => {
    const res = resolvePrivacyRequestAction({
      requestId,
      outcome,
      resolutionNote:
        outcome === 'RETAINED_BY_LAW'
          ? 'Marketing contact suppressed; statutory booking, payment, and tax ledgers retained under Indian law.'
          : 'Data-subject access/correction fulfilled and logged to immutable audit trail.',
    });
    if (!res.ok) {
      setStatusMessage({ tone: 'err', text: res.error ?? 'Unable to resolve request.' });
      return;
    }
    setStatusMessage({
      tone: 'ok',
      text: `${res.data?.requestId} closed as ${res.data?.status}.`,
    });
  };

  return (
    <div className="space-y-6">
      {statusMessage && (
        <div
          className={`flex items-center gap-2 rounded-lg border px-4 py-3 text-sm ${
            statusMessage.tone === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
          }`}
        >
          {statusMessage.tone === 'ok' ? (
            <ShieldCheck className="h-4 w-4" />
          ) : (
            <AlertTriangle className="h-4 w-4" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-5">
          <h3 className="flex items-center gap-2 text-base font-semibold text-[var(--aja-text-primary)]">
            <Lock className="h-4 w-4 text-[var(--aja-accent)]" />
            DPDP Data-Subject Request Intake (11.4)
          </h3>
          <p className="mt-1 text-xs text-[var(--aja-text-secondary)]">
            Log access, correction, consent withdrawal, or erasure requests. Financial, RERA, and tax
            records automatically enforce <span className="font-mono">RETAINED_BY_LAW</span>.
          </p>

          <form onSubmit={handleSubmit} className="mt-4 space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-[var(--aja-text-secondary)]">
                  Data Subject Name
                </label>
                <input
                  type="text"
                  required
                  value={subjectName}
                  onChange={(e) => setSubjectName(e.target.value)}
                  placeholder="Full name"
                  className="mt-1 w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg-primary)] px-3 py-2 text-sm text-[var(--aja-text-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--aja-text-secondary)]">
                  Contact (Email or Mobile)
                </label>
                <input
                  type="text"
                  required
                  value={subjectContact}
                  onChange={(e) => setSubjectContact(e.target.value)}
                  placeholder="user@domain.com or +91..."
                  className="mt-1 w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg-primary)] px-3 py-2 text-sm text-[var(--aja-text-primary)]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--aja-text-secondary)]">
                Request Category
              </label>
              <select
                value={requestType}
                onChange={(e) => setRequestType(e.target.value as PrivacyRequestType)}
                className="mt-1 w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg-primary)] px-3 py-2 text-sm text-[var(--aja-text-primary)]"
              >
                <option value="ACCESS_EXPORT">Data Access / Portability Export</option>
                <option value="CORRECTION">Profile Data Correction</option>
                <option value="CONSENT_WITHDRAWAL">Marketing Consent Withdrawal</option>
                <option value="ERASURE">Erasure Request (Statutory Retention Guarded)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--aja-text-secondary)]">
                Request Details
              </label>
              <textarea
                required
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Describe scope of access, correction, or consent update..."
                className="mt-1 w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg-primary)] px-3 py-2 text-sm text-[var(--aja-text-primary)]"
              />
            </div>

            <button
              type="submit"
              className="rounded-md bg-[var(--aja-accent)] px-4 py-2 text-xs font-medium text-white transition hover:opacity-90"
            >
              Log DPDP Privacy Request
            </button>
          </form>
        </section>

        <section className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-5">
          <h3 className="flex items-center gap-2 text-base font-semibold text-[var(--aja-text-primary)]">
            <Bell className="h-4 w-4 text-[var(--aja-accent)]" />
            Omnichannel Governance &amp; Consent Preferences (11.5)
          </h3>
          <p className="mt-1 text-xs text-[var(--aja-text-secondary)]">
            Workspace consent toggles govern outbound eligibility. External delivery channels report
            honest provider readiness without simulating dispatch.
          </p>

          <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
            {(
              [
                ['autoReceiptEnabled', 'Auto Receipt Notices'],
                ['emailEnabled', 'Email Receipts (Opt-In)'],
                ['smsEnabled', 'DLT SMS Alerts (Opt-In)'],
                ['whatsappConsent', 'WhatsApp Updates (Opt-In)'],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex cursor-pointer items-center justify-between rounded-md border border-[var(--aja-border)] px-3 py-2"
              >
                <span className="text-[var(--aja-text-primary)]">{label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(channelPrefs[key])}
                  onChange={(e) => updateChannelPrefs({ [key]: e.target.checked })}
                  className="h-4 w-4 accent-[var(--aja-accent)]"
                />
              </label>
            ))}
          </div>

          <div className="mt-4 divide-y divide-[var(--aja-border)] border-t border-[var(--aja-border)] text-xs">
            {omnichannelStatuses.map((adapter) => (
              <div key={adapter.channel} className="py-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold text-[var(--aja-text-primary)]">
                    {adapter.channel}
                  </span>
                  <span className="font-mono text-[11px] text-amber-600 dark:text-amber-400">
                    {adapter.status}
                  </span>
                </div>
                <p className="mt-0.5 text-[var(--aja-text-secondary)]">{adapter.detail}</p>
                <div className="mt-1 font-mono text-[11px] text-[var(--aja-text-muted)]">
                  Required env: {adapter.requiredEnvVars.join(', ')}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)]">
        <div className="border-b border-[var(--aja-border)] px-5 py-3.5">
          <h4 className="text-sm font-semibold text-[var(--aja-text-primary)]">
            Active DPDP Privacy Request Queue ({privacyRequests.length})
          </h4>
        </div>
        {privacyRequests.length === 0 ? (
          <div className="px-5 py-6 text-xs text-[var(--aja-text-muted)]">
            No DPDP data-subject requests logged yet. Submit a request above to verify statutory
            retention protection and anti-self-resolution controls.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--aja-border)] bg-[var(--aja-surface-subtle)] uppercase text-[var(--aja-text-muted)]">
                  <th className="px-4 py-2.5">Request ID</th>
                  <th className="px-4 py-2.5">Subject</th>
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Notes</th>
                  <th className="px-4 py-2.5 text-right">Resolution</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--aja-border)]">
                {privacyRequests.map((req) => (
                  <tr key={req.id}>
                    <td className="px-4 py-2.5 font-mono text-[var(--aja-text-primary)]">
                      {req.requestId}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-[var(--aja-text-primary)]">{req.subjectName}</div>
                      <div className="text-[var(--aja-text-muted)]">{req.subjectContact}</div>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[var(--aja-text-secondary)]">
                      {req.requestType}
                    </td>
                    <td className="px-4 py-2.5 font-mono font-semibold text-[var(--aja-text-primary)]">
                      {req.status}
                    </td>
                    <td className="max-w-xs px-4 py-2.5 text-[var(--aja-text-secondary)]">
                      <div>{req.reason}</div>
                      {req.resolutionNote && (
                        <div className="mt-1 text-[11px] text-[var(--aja-text-muted)]">
                          Resolution: {req.resolutionNote} ({req.resolvedBy})
                        </div>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right">
                      {req.status === 'SUBMITTED' || req.status === 'IN_REVIEW' ? (
                        capabilities.canProcessPrivacyRequests ? (
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleResolve(req.requestId, 'COMPLETED')}
                              className="rounded border border-[var(--aja-border)] px-2 py-1 text-[11px] font-medium text-[var(--aja-text-primary)] hover:bg-[var(--aja-surface-hover)]"
                            >
                              {req.requestType === 'ERASURE' ? 'Apply Statutory Rule' : 'Complete'}
                            </button>
                          </div>
                        ) : (
                          <span className="text-[var(--aja-text-muted)]">Executive only</span>
                        )
                      ) : (
                        <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                          Closed {req.resolvedAt}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)]">
        <div className="border-b border-[var(--aja-border)] px-5 py-3.5">
          <h4 className="text-sm font-semibold text-[var(--aja-text-primary)]">
            Approved Governance Notification Templates ({approvedTemplates.length})
          </h4>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--aja-border)] bg-[var(--aja-surface-subtle)] uppercase text-[var(--aja-text-muted)]">
                <th className="px-4 py-2.5">Template ID</th>
                <th className="px-4 py-2.5">Channel</th>
                <th className="px-4 py-2.5">Title</th>
                <th className="px-4 py-2.5">Consent Gate</th>
                <th className="px-4 py-2.5">Preview</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aja-border)]">
              {approvedTemplates.map((tpl) => (
                <tr key={tpl.templateId}>
                  <td className="px-4 py-2.5 font-mono text-[var(--aja-text-primary)]">
                    {tpl.templateId}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[var(--aja-text-secondary)]">
                    {tpl.channel}
                  </td>
                  <td className="px-4 py-2.5 font-medium text-[var(--aja-text-primary)]">
                    {tpl.title}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[var(--aja-text-secondary)]">
                    {tpl.requiresExplicitConsent ? 'OPT_IN_REQUIRED' : 'TRANSACTIONAL'}
                  </td>
                  <td className="px-4 py-2.5 text-[var(--aja-text-secondary)]">{tpl.bodyPreview}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
