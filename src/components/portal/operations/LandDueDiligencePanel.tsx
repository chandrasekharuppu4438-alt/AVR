import React, { useState } from 'react';
import { CheckCircle2, Eye, FileWarning, Lock, Plus, ShieldAlert } from 'lucide-react';
import { useOperationsStore } from '../../../context/OperationsContext';
import {
  AcquisitionStatus,
  DueDiligenceStatus,
  LandSiteRecord,
} from '../../../types/operations';

const DD_STATUS_OPTIONS: DueDiligenceStatus[] = [
  'NOT_STARTED',
  'IN_PROGRESS',
  'DOCUMENTS_PENDING',
  'UNDER_REVIEW',
  'VERIFIED',
  'REJECTED',
  'EXPIRED',
  'NOT_APPLICABLE',
];

export const LandDueDiligencePanel: React.FC = () => {
  const {
    capabilities,
    projects,
    visibleSites,
    documentAccessLogs,
    createLandSite,
    updateChecklistItem,
    approveDueDiligence,
    logSiteDocumentView,
  } = useOperationsStore();

  const [selectedSiteId, setSelectedSiteId] = useState<string>(visibleSites[0]?.id ?? '');
  const [showAddSite, setShowAddSite] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  // Add site form
  const [projectId, setProjectId] = useState(projects[0]?.id ?? '');
  const [siteName, setSiteName] = useState('');
  const [location, setLocation] = useState('');
  const [surveyNumber, setSurveyNumber] = useState('');
  const [surveyNumberVerified, setSurveyNumberVerified] = useState(false);
  const [landExtent, setLandExtent] = useState('12.5');
  const [measurementUnit, setMeasurementUnit] =
    useState<LandSiteRecord['measurementUnit']>('ACRES');
  const [landClassification, setLandClassification] =
    useState<LandSiteRecord['landClassification']>('RESIDENTIAL');
  const [acquisitionStatus, setAcquisitionStatus] =
    useState<AcquisitionStatus>('UNDER_NEGOTIATION');
  const [ownershipSummary, setOwnershipSummary] = useState('');

  // Inline checklist edit draft per item
  const [itemDrafts, setItemDrafts] = useState<
    Record<string, { status: DueDiligenceStatus; documentRef: string; remarks: string; rejectionReason: string }>
  >({});

  const activeSite =
    visibleSites.find((s) => s.id === selectedSiteId) ?? visibleSites[0] ?? null;

  const handleOnboardSite = (e: React.FormEvent) => {
    e.preventDefault();
    const project = projects.find((p) => p.id === projectId);
    if (!project) return;

    const res = createLandSite({
      ventureId: project.ventureId,
      projectId: project.id,
      siteName,
      location: location || project.location,
      surveyNumber: surveyNumber.trim() || null,
      surveyNumberVerified,
      landExtent: Number(landExtent),
      measurementUnit,
      landClassification,
      ownershipSummary,
      acquisitionStatus,
      boundaryReferences: 'Survey peg demarcation schedule',
      supportingDocumentRefs: [],
    });

    if (res.ok && res.data) {
      setFeedback({
        tone: 'ok',
        text: `Onboarded site ${res.data.siteRef} with 11-item operational due-diligence checklist.`,
      });
      setSelectedSiteId(res.data.id);
      setSiteName('');
      setSurveyNumber('');
      setOwnershipSummary('');
      setShowAddSite(false);
    } else {
      setFeedback({ tone: 'err', text: res.error ?? 'Could not onboard site.' });
    }
  };

  const handleSaveItem = (siteId: string, itemId: string, fallbackStatus: DueDiligenceStatus) => {
    const draft = itemDrafts[itemId] ?? {
      status: fallbackStatus,
      documentRef: '',
      remarks: 'Operational review recorded.',
      rejectionReason: '',
    };
    const res = updateChecklistItem({
      siteId,
      itemId,
      newStatus: draft.status,
      documentRef: draft.documentRef || undefined,
      remarks: draft.remarks || 'Operational review updated.',
      rejectionReason: draft.rejectionReason || undefined,
    });
    if (res.ok) {
      setFeedback({ tone: 'ok', text: `Checklist item updated to ${draft.status}.` });
    } else {
      setFeedback({ tone: 'err', text: res.error ?? 'Checklist update blocked.' });
    }
  };

  const handleApproveReview = (siteId: string) => {
    const res = approveDueDiligence(siteId);
    if (res.ok) {
      setFeedback({
        tone: 'ok',
        text: 'Internal due-diligence checklist completion authorized. Note: this is operational tracking and does not constitute legal title certification.',
      });
    } else {
      setFeedback({ tone: 'err', text: res.error ?? 'Authorization rejected.' });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--aja-border)] pb-4">
        <div>
          <h3 className="text-base font-semibold text-[var(--aja-text)]">
            10.2 Land Acquisition, Site Onboarding & Due Diligence
          </h3>
          <p className="text-xs text-[var(--aja-text-muted)]">
            11-item due-diligence register across 8 controlled statuses. Restricted ownership deeds are masked for non-leadership roles.
          </p>
        </div>
        {capabilities.canManageLandSite && (
          <button
            type="button"
            onClick={() => setShowAddSite((p) => !p)}
            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--aja-primary)] px-3 py-2 text-xs font-medium text-white hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" />
            {showAddSite ? 'Close Form' : 'Onboard Land Site'}
          </button>
        )}
      </div>

      {/* Explicit Non-Legal-Certification Notice */}
      <div className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
        <FileWarning className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          <strong>Governance Notice:</strong> Completing this internal due-diligence checklist tracks document readiness for operational governance only and never replaces independent legal title clearance or statutory authority certification.
        </span>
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

      {showAddSite && capabilities.canManageLandSite && (
        <form
          onSubmit={handleOnboardSite}
          className="grid grid-cols-1 gap-3 rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4 md:grid-cols-3"
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
              Linked Project
            </label>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs text-[var(--aja-text)]"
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
              Site Parcel Name
            </label>
            <input
              type="text"
              required
              value={siteName}
              onChange={(e) => setSiteName(e.target.value)}
              placeholder="e.g., Thullur North Parcel Block A"
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs text-[var(--aja-text)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
              Location / Mandal
            </label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Village, Mandal, District"
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs text-[var(--aja-text)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
              Survey Number (Optional until verified)
            </label>
            <input
              type="text"
              value={surveyNumber}
              onChange={(e) => setSurveyNumber(e.target.value)}
              placeholder="e.g., Sy.No. 142/2A"
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 font-mono text-xs text-[var(--aja-text)]"
            />
          </div>
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
                Land Extent
              </label>
              <input
                type="number"
                step="0.01"
                min="0.1"
                required
                value={landExtent}
                onChange={(e) => setLandExtent(e.target.value)}
                className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 font-mono text-xs text-[var(--aja-text)]"
              />
            </div>
            <select
              value={measurementUnit}
              onChange={(e) =>
                setMeasurementUnit(e.target.value as LandSiteRecord['measurementUnit'])
              }
              className="rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2 py-1.5 text-xs text-[var(--aja-text)]"
            >
              <option value="ACRES">ACRES</option>
              <option value="SQ_YARDS">SQ_YARDS</option>
              <option value="HECTARES">HECTARES</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
              Acquisition Status
            </label>
            <select
              value={acquisitionStatus}
              onChange={(e) => setAcquisitionStatus(e.target.value as AcquisitionStatus)}
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs text-[var(--aja-text)]"
            >
              <option value="IDENTIFIED">IDENTIFIED</option>
              <option value="UNDER_NEGOTIATION">UNDER_NEGOTIATION</option>
              <option value="AGREEMENT_SIGNED">AGREEMENT_SIGNED</option>
              <option value="ACQUIRED">ACQUIRED</option>
              <option value="ON_HOLD">ON_HOLD</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
              Land Classification
            </label>
            <select
              value={landClassification}
              onChange={(e) =>
                setLandClassification(e.target.value as LandSiteRecord['landClassification'])
              }
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs text-[var(--aja-text)]"
            >
              <option value="RESIDENTIAL">RESIDENTIAL</option>
              <option value="AGRICULTURAL_CONVERTED">AGRICULTURAL_CONVERTED</option>
              <option value="MIXED_USE">MIXED_USE</option>
              <option value="COMMERCIAL">COMMERCIAL</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-medium text-[var(--aja-text-muted)]">
              Ownership Summary (Leadership Restricted)
            </label>
            <input
              type="text"
              value={ownershipSummary}
              onChange={(e) => setOwnershipSummary(e.target.value)}
              placeholder="Title holder summary for Chairman/Senior Management review"
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs text-[var(--aja-text)]"
            />
          </div>
          <div className="flex items-center justify-between md:col-span-3">
            <label className="inline-flex items-center gap-2 text-xs text-[var(--aja-text-muted)]">
              <input
                type="checkbox"
                checked={surveyNumberVerified}
                onChange={(e) => setSurveyNumberVerified(e.target.checked)}
              />
              Survey number physically verified against revenue map
            </label>
            <button
              type="submit"
              className="rounded-md bg-[var(--aja-primary)] px-4 py-1.5 text-xs font-medium text-white hover:opacity-90"
            >
              Save Site & Initialize Checklist
            </button>
          </div>
        </form>
      )}

      {visibleSites.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[var(--aja-border)] bg-[var(--aja-surface)] p-8 text-center">
          <p className="text-sm font-medium text-[var(--aja-text)]">
            No land parcels onboarded yet
          </p>
          <p className="mt-1 text-xs text-[var(--aja-text-muted)]">
            Onboard a land site above to initialize the 11-item due-diligence checklist and document access log. No unverified survey records are fabricated.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {visibleSites.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSelectedSiteId(s.id)}
                className={`rounded-md border px-3 py-1.5 text-xs font-medium ${
                  activeSite?.id === s.id
                    ? 'border-[var(--aja-primary)] bg-[var(--aja-primary)] text-white'
                    : 'border-[var(--aja-border)] bg-[var(--aja-surface)] text-[var(--aja-text)]'
                }`}
              >
                {s.siteRef} · {s.siteName}
              </button>
            ))}
          </div>

          {activeSite && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4 text-xs">
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-[var(--aja-text)]">
                    {activeSite.siteName}{' '}
                    <span className="font-mono text-xs text-[var(--aja-text-muted)]">
                      ({activeSite.siteRef})
                    </span>
                  </div>
                  <div className="text-[var(--aja-text-muted)]">
                    Extent:{' '}
                    <span className="font-mono tabular-nums text-[var(--aja-text)]">
                      {activeSite.landExtent} {activeSite.measurementUnit}
                    </span>{' '}
                    · Survey:{' '}
                    <span className="font-mono text-[var(--aja-text)]">
                      {activeSite.surveyNumber ?? 'Unrecorded'}
                    </span>{' '}
                    · Acquisition:{' '}
                    <span className="font-mono text-[var(--aja-text)]">
                      {activeSite.acquisitionStatus}
                    </span>
                  </div>
                  <div className="text-[var(--aja-text-muted)]">
                    Ownership Summary: <span className="text-[var(--aja-text)]">{activeSite.ownershipSummary}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-[var(--aja-text)]">
                    Review: {activeSite.dueDiligenceApproved ? 'AUTHORIZED' : 'PENDING'}
                  </span>
                  {capabilities.canApproveDueDiligence && !activeSite.dueDiligenceApproved && (
                    <button
                      type="button"
                      onClick={() => handleApproveReview(activeSite.id)}
                      className="rounded-md bg-[var(--aja-primary)] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
                    >
                      Authorize Checklist Completion
                    </button>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[var(--aja-border)] bg-[var(--aja-surface-muted)] text-[11px] uppercase tracking-wide text-[var(--aja-text-muted)]">
                    <tr>
                      <th className="px-3 py-2">Checklist Item</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2">Document Ref</th>
                      <th className="px-3 py-2">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--aja-border)]">
                    {activeSite.checklist.map((item) => {
                      const draft = itemDrafts[item.id] ?? {
                        status: item.status,
                        documentRef: item.documentRef ?? '',
                        remarks: item.remarks,
                        rejectionReason: item.rejectionReason ?? '',
                      };
                      const locked =
                        item.restrictedOwnershipDoc && !capabilities.canViewRestrictedOwnershipDocs;

                      return (
                        <tr key={item.id}>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-1.5 font-medium text-[var(--aja-text)]">
                              {item.restrictedOwnershipDoc && (
                                <Lock className="h-3 w-3 text-amber-500" />
                              )}
                              <span>{item.label}</span>
                            </div>
                            <div className="text-[11px] text-[var(--aja-text-muted)]">
                              {item.remarks}
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            {locked || !capabilities.canManageLandSite ? (
                              <span className="font-mono text-[11px]">{item.status}</span>
                            ) : (
                              <select
                                value={draft.status}
                                onChange={(e) =>
                                  setItemDrafts((prev) => ({
                                    ...prev,
                                    [item.id]: {
                                      ...draft,
                                      status: e.target.value as DueDiligenceStatus,
                                    },
                                  }))
                                }
                                className="rounded border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2 py-1 font-mono text-[11px]"
                              >
                                {DD_STATUS_OPTIONS.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            {locked ? (
                              <span className="font-mono text-[11px] text-amber-600 dark:text-amber-300">
                                [RESTRICTED_OWNERSHIP_DOC]
                              </span>
                            ) : capabilities.canManageLandSite ? (
                              <div className="space-y-1">
                                <input
                                  type="text"
                                  value={draft.documentRef}
                                  onChange={(e) =>
                                    setItemDrafts((prev) => ({
                                      ...prev,
                                      [item.id]: { ...draft, documentRef: e.target.value },
                                    }))
                                  }
                                  placeholder="doc-ref (required for VERIFIED)"
                                  className="w-48 rounded border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2 py-1 font-mono text-[11px]"
                                />
                                {draft.status === 'REJECTED' && (
                                  <input
                                    type="text"
                                    value={draft.rejectionReason}
                                    onChange={(e) =>
                                      setItemDrafts((prev) => ({
                                        ...prev,
                                        [item.id]: { ...draft, rejectionReason: e.target.value },
                                      }))
                                    }
                                    placeholder="Rejection reason (min 6 chars)"
                                    className="block w-48 rounded border border-rose-400/50 bg-[var(--aja-bg)] px-2 py-1 text-[11px]"
                                  />
                                )}
                              </div>
                            ) : (
                              <span className="font-mono text-[11px] text-[var(--aja-text-muted)]">
                                {item.documentRef ?? '—'}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-1.5">
                              {!locked && capabilities.canManageLandSite && (
                                <button
                                  type="button"
                                  onClick={() => handleSaveItem(activeSite.id, item.id, item.status)}
                                  className="rounded border border-[var(--aja-border)] px-2.5 py-1 text-[11px] font-medium hover:bg-[var(--aja-surface-muted)]"
                                >
                                  Save
                                </button>
                              )}
                              {!locked && item.documentRef && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    logSiteDocumentView(activeSite.id, item.documentRef!);
                                    setFeedback({
                                      tone: 'ok',
                                      text: `Document access logged for ${item.documentRef}.`,
                                    });
                                  }}
                                  className="inline-flex items-center gap-1 rounded border border-[var(--aja-border)] px-2 py-1 text-[11px] text-[var(--aja-text-muted)] hover:text-[var(--aja-text)]"
                                >
                                  <Eye className="h-3 w-3" /> Log View
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {documentAccessLogs.length > 0 && (
                <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-3 text-xs">
                  <div className="font-semibold text-[var(--aja-text)]">
                    Recent Site Document Access Audit ({documentAccessLogs.length})
                  </div>
                  <div className="mt-2 space-y-1 font-mono text-[11px] text-[var(--aja-text-muted)]">
                    {documentAccessLogs.slice(0, 5).map((log) => (
                      <div key={log.id}>
                        {log.accessedAt.slice(0, 19).replace('T', ' ')} · {log.actorName} ({log.actorRole}) viewed {log.documentRef}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
