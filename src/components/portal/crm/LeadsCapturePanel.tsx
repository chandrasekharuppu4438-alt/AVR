import React, { useMemo, useState } from 'react';
import { Download, Paperclip, Plus, Upload } from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { useCrmStore } from '../../../context/CrmContext';
import { useFirebaseAuth } from '../../../context/FirebaseAuthContext';
import { CrmLeadSource, LeadPriorityLevel, PurchaseTimeframe } from '../../../types/crm';
import { CRM_LEAD_SOURCE_LABELS, calculateLeadPriority } from '../../../lib/crm/crmPipeline';
import { filterLeadsForRole, getCrmCapabilities } from '../../../lib/crm/crmPermissions';
import { findLeadDuplicates } from '../../../lib/crm/crmValidation';
import { exportToCsv } from '../../../lib/exportUtils';
import { formatINR } from '../../../lib/commissionEngine';
import { Button, EmptyState, FilterBar, Input, ModalDialog, SearchInput, Select, Textarea } from '../../ui';

const ALL_SOURCES = Object.keys(CRM_LEAD_SOURCE_LABELS) as CrmLeadSource[];

export function LeadsCapturePanel({
  globalSearch,
  onOpenCsvImport,
}: {
  globalSearch: string;
  onOpenCsvImport: (entity: 'CUSTOMER' | 'LEAD') => void;
}) {
  const { activeRole, activeMemberId, members, ventures } = useAjaStore();
  const { user } = useFirebaseAuth();
  const {
    enrichedLeads,
    followUps,
    siteVisits,
    captureCrmLead,
    addLeadAttachmentMeta,
    setLeadPriorityOverride,
  } = useCrmStore();

  const caps = getCrmCapabilities(activeRole);
  const roleScoped = useMemo(
    () => filterLeadsForRole(enrichedLeads, activeRole, activeMemberId, members),
    [enrichedLeads, activeRole, activeMemberId, members]
  );

  const [query, setQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<string>('ALL');
  const [showNewModal, setShowNewModal] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  // Lead Capture form state
  const [customerName, setCustomerName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [ventureId, setVentureId] = useState(ventures[0]?.id ?? '');
  const [plotNumber, setPlotNumber] = useState('');
  const [budget, setBudget] = useState(4000000);
  const [crmSource, setCrmSource] = useState<CrmLeadSource>('WALK_IN');
  const [timeframe, setTimeframe] = useState<PurchaseTimeframe>('SHORT_1_3_MONTHS');
  const [requirementSummary, setRequirementSummary] = useState('');
  const [notes, setNotes] = useState('');
  const [referrerName, setReferrerName] = useState('');

  // Attachment quick modal state
  const [attachLeadId, setAttachLeadId] = useState<string | null>(null);
  const [attLabel, setAttLabel] = useState('');
  const [attFile, setAttFile] = useState('');

  const dupCandidates = useMemo(() => {
    if (!customerName.trim() && !mobile.trim() && !email.trim()) return [];
    return findLeadDuplicates({ customerName, mobile, email, ventureId }, enrichedLeads);
  }, [customerName, mobile, email, ventureId, enrichedLeads]);

  const filtered = useMemo(() => {
    const q = `${globalSearch} ${query}`.trim().toLowerCase();
    return roleScoped.filter((l) => {
      if (sourceFilter !== 'ALL' && l.meta.crmSource !== sourceFilter) return false;
      if (q) {
        const venture = ventures.find((v) => v.id === l.ventureId)?.name ?? '';
        const agent = members.find((m) => m.memberId === l.assignedAgentId)?.name ?? '';
        const hay = `${l.leadId} ${l.meta.customerId} ${l.customerName} ${l.mobile} ${venture} ${l.plotNumber ?? ''} ${agent}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [roleScoped, globalSearch, query, sourceFilter, ventures, members]);

  const handleCreateLead = (e: React.FormEvent) => {
    e.preventDefault();
    const res = captureCrmLead({
      customerName,
      mobile,
      email,
      ventureId,
      plotNumber,
      budget,
      crmSource,
      requirementSummary: requirementSummary || notes,
      notes,
      purchaseTimeframe: timeframe,
      assignedAgentId: activeRole === 'AGENT' ? activeMemberId : '',
      referralSourceType:
        crmSource === 'AGENT_REFERRAL'
          ? 'AGENT_REFERRAL'
          : crmSource === 'CUSTOMER_REFERRAL'
          ? 'CUSTOMER_REFERRAL'
          : 'NONE',
      referrerName: referrerName.trim() || undefined,
      submissionState: user ? 'PENDING' : 'LOCAL_QUEUE_ONLY',
    });
    if (!res.ok) {
      setFeedback({ tone: 'error', text: res.error ?? 'Failed to capture lead.' });
      return;
    }
    setFeedback({
      tone: 'success',
      text: `Lead ${res.data?.leadId} captured (${res.data?.meta.submissionState.replace(/_/g, ' ')}).`,
    });
    setCustomerName('');
    setMobile('');
    setEmail('');
    setPlotNumber('');
    setRequirementSummary('');
    setNotes('');
    setReferrerName('');
    setShowNewModal(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-medium text-[var(--aja-text)]">
            Lead Capture &amp; Enquiry Management
          </h2>
          <p className="mt-0.5 text-xs text-[var(--aja-text-muted)]">
            12 acquisition channels with idempotency keys, duplicate enquiry detection, and honest local vs Firestore sync status.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {caps.canImportExportCsv && (
            <>
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Upload className="h-3.5 w-3.5" />}
                onClick={() => onOpenCsvImport('LEAD')}
              >
                Import Leads CSV
              </Button>
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Download className="h-3.5 w-3.5" />}
                onClick={() =>
                  exportToCsv(
                    'aja-crm-leads.csv',
                    ['Lead ID', 'Customer ID', 'Customer', 'Mobile', 'Venture', 'Plot', 'Source', 'Stage', 'Budget', 'Assigned Agent', 'Submission State'],
                    filtered.map((l) => [
                      l.leadId,
                      l.meta.customerId,
                      l.customerName,
                      l.mobile,
                      ventures.find((v) => v.id === l.ventureId)?.name ?? l.ventureId,
                      l.plotNumber ?? '',
                      CRM_LEAD_SOURCE_LABELS[l.meta.crmSource],
                      l.meta.crmStage,
                      l.budget,
                      l.assignedAgentId || 'Unassigned',
                      l.meta.submissionState,
                    ])
                  )
                }
              >
                Export CSV
              </Button>
            </>
          )}
          {activeRole !== 'CUSTOMER' && (
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => setShowNewModal(true)}
            >
              Capture New Lead
            </Button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-md border px-3.5 py-2 text-xs ${
            feedback.tone === 'error'
              ? 'border-[var(--aja-error)]/40 bg-[var(--aja-error)]/10 text-[var(--aja-error)]'
              : 'border-[var(--aja-success)]/40 bg-[var(--aja-success)]/10 text-[var(--aja-success)]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <FilterBar>
        <SearchInput
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onClear={() => setQuery('')}
          placeholder="Search Lead ID, customer, mobile, venture, plot..."
          className="min-w-[220px] flex-1"
        />
        <select
          aria-label="Filter by lead source"
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value)}
          className="h-9 rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 text-xs text-[var(--aja-text)]"
        >
          <option value="ALL">All 12 Lead Sources</option>
          {ALL_SOURCES.map((src) => (
            <option key={src} value={src}>
              {CRM_LEAD_SOURCE_LABELS[src]}
            </option>
          ))}
        </select>
      </FilterBar>

      {filtered.length === 0 ? (
        <EmptyState
          title="No Leads in Current View"
          description="Capture a new enquiry or adjust filters to inspect leads within your authorized role scope."
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)]">
          <table className="w-full min-w-[900px] text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b border-[var(--aja-border)] text-[var(--aja-text-muted)]">
                <th className="px-4 py-3 font-medium">Lead / Customer</th>
                <th className="px-4 py-3 font-medium">Source &amp; Sync State</th>
                <th className="px-4 py-3 font-medium">Venture / Plot</th>
                <th className="px-4 py-3 text-right font-medium">Budget</th>
                <th className="px-4 py-3 font-medium">Priority</th>
                <th className="px-4 py-3 font-medium">Stage</th>
                <th className="px-4 py-3 font-medium">Owner</th>
                <th className="px-4 py-3 text-right font-medium">Attachments</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aja-border)]/70">
              {filtered.map((lead) => {
                const venture = ventures.find((v) => v.id === lead.ventureId);
                const agent = members.find((m) => m.memberId === lead.assignedAgentId);
                const priority = calculateLeadPriority({ lead, followUps, siteVisits });
                return (
                  <tr key={lead.id} className="hover:bg-[var(--aja-surface-elevated)]/60">
                    <td className="px-4 py-3">
                      <p className="font-mono text-[var(--aja-accent)]">
                        {lead.leadId}{' '}
                        <span className="text-[10px] text-[var(--aja-text-subtle)]">· {lead.meta.customerId}</span>
                      </p>
                      <p className="font-medium text-[var(--aja-text)]">{lead.customerName}</p>
                      <p className="font-mono text-[11px] text-[var(--aja-text-muted)]">{lead.mobile}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-[var(--aja-text)]">{CRM_LEAD_SOURCE_LABELS[lead.meta.crmSource]}</p>
                      <p className="font-mono text-[10px] text-[var(--aja-text-subtle)]">
                        {lead.meta.submissionState === 'LOCAL_QUEUE_ONLY'
                          ? 'Local browser queue (not pushed to Firestore)'
                          : lead.meta.submissionState.replace(/_/g, ' ')}
                      </p>
                      {lead.meta.referralAttribution.sourceType !== 'NONE' && (
                        <p className="text-[10px] text-[var(--aja-text-muted)]">
                          Referral: {lead.meta.referralAttribution.referrerName ?? 'Recorded'} (No commission assumed)
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-[var(--aja-text)]">
                      {venture?.name ?? lead.ventureId}
                      {lead.plotNumber ? ` · Plot ${lead.plotNumber}` : ''}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[var(--aja-text)]">
                      {lead.budget > 0 ? formatINR(lead.budget) : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        aria-label={`Priority for ${lead.leadId}`}
                        value={lead.meta.priorityOverride ?? 'AUTO'}
                        onChange={(e) => {
                          const val = e.target.value;
                          setLeadPriorityOverride(
                            lead.leadId,
                            val === 'AUTO' ? undefined : (val as LeadPriorityLevel)
                          );
                        }}
                        className="rounded border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2 py-1 font-mono text-[11px] text-[var(--aja-text)]"
                      >
                        <option value="AUTO">Auto: {priority.level} ({priority.score})</option>
                        <option value="LOW">Manual: LOW</option>
                        <option value="MEDIUM">Manual: MEDIUM</option>
                        <option value="HIGH">Manual: HIGH</option>
                        <option value="CRITICAL">Manual: CRITICAL</option>
                      </select>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-[var(--aja-text)]">
                      {lead.meta.crmStage.replace(/_/g, ' ')}
                      {lead.meta.lostReason && (
                        <p className="font-sans text-[10px] text-[var(--aja-error)]">{lead.meta.lostReason}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-[var(--aja-text-muted)]">
                      {agent?.name ?? (lead.assignedAgentId || 'Unassigned')}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        leftIcon={<Paperclip className="h-3 w-3" />}
                        onClick={() => setAttachLeadId(lead.leadId)}
                      >
                        {lead.meta.attachments.length}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Capture New Lead Modal */}
      <ModalDialog
        open={showNewModal}
        title="Capture New CRM Lead"
        description="Referral attribution records the referring source strictly without assuming commission entitlement."
        onClose={() => setShowNewModal(false)}
      >
        <form onSubmit={handleCreateLead} className="max-h-[70vh] space-y-3 overflow-y-auto pr-1">
          {dupCandidates.length > 0 && (
            <div className="rounded-md border border-[var(--aja-warning)]/40 bg-[var(--aja-warning)]/10 p-3 text-xs">
              <p className="font-semibold text-[var(--aja-warning)]">
                Potential Duplicate Enquiry Match ({dupCandidates.length})
              </p>
              {dupCandidates.map((d) => (
                <p key={d.recordId} className="mt-1 font-mono text-[11px] text-[var(--aja-text)]">
                  {d.recordId} · {d.displayName} · {d.mobile} ({d.matchedFields.join(', ')})
                </p>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input label="Customer Name" required value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
            <Input label="Mobile Number" required value={mobile} onChange={(e) => setMobile(e.target.value)} />
            <Input label="Email Address" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <Select
              label="Lead Acquisition Source"
              value={crmSource}
              onChange={(e) => setCrmSource(e.target.value as CrmLeadSource)}
              options={ALL_SOURCES.map((s) => ({ value: s, label: CRM_LEAD_SOURCE_LABELS[s] }))}
            />
            <Select
              label="Interested Venture"
              value={ventureId}
              onChange={(e) => setVentureId(e.target.value)}
              options={ventures.map((v) => ({ value: v.id, label: v.name }))}
            />
            <Input label="Interested Plot Number" value={plotNumber} onChange={(e) => setPlotNumber(e.target.value)} placeholder="Optional e.g. B-12" />
            <Input label="Stated Budget (₹)" type="number" min={0} step={100000} value={budget} onChange={(e) => setBudget(Number(e.target.value))} />
            <Select
              label="Purchase Timeframe"
              value={timeframe}
              onChange={(e) => setTimeframe(e.target.value as PurchaseTimeframe)}
              options={[
                { value: 'IMMEDIATE_0_30_DAYS', label: 'Immediate (0–30 days)' },
                { value: 'SHORT_1_3_MONTHS', label: '1–3 Months' },
                { value: 'MEDIUM_3_6_MONTHS', label: '3–6 Months' },
                { value: 'LONG_6_PLUS_MONTHS', label: '6+ Months' },
                { value: 'EXPLORING', label: 'Exploring' },
              ]}
            />
          </div>

          {(crmSource === 'AGENT_REFERRAL' || crmSource === 'CUSTOMER_REFERRAL') && (
            <Input
              label="Referrer Name / Member ID (Attribution Only — No Commission Entitlement Assumed)"
              value={referrerName}
              onChange={(e) => setReferrerName(e.target.value)}
              placeholder="e.g. AJA000009 or Customer Name"
            />
          )}

          <Input
            label="Requirement Summary"
            value={requirementSummary}
            onChange={(e) => setRequirementSummary(e.target.value)}
            placeholder="e.g. 200 sq yd East-facing plot near clubhouse"
          />

          <Textarea
            label="Enquiry Notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={500}
            rows={2}
          />

          <p className="text-[11px] text-[var(--aja-text-subtle)]">
            {user
              ? 'Signed-in session: marked PENDING until pushed via Cloud Sync.'
              : 'Not signed in: recorded in local browser queue only (not submitted to Firestore).'}
          </p>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setShowNewModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Record Lead
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* Private Attachment Metadata Modal */}
      <ModalDialog
        open={Boolean(attachLeadId)}
        title={`Private Lead Attachment Metadata (${attachLeadId ?? ''})`}
        description="Metadata-only references scoped to PRIVATE_CRM_STAFF. Binary file upload is unavailable on Firebase Spark — no file is uploaded to cloud storage."
        onClose={() => setAttachLeadId(null)}
      >
        {attachLeadId && (
          <div className="space-y-3 text-xs">
            {(enrichedLeads.find((l) => l.leadId === attachLeadId)?.meta.attachments ?? []).map((att) => (
              <div key={att.id} className="flex items-center justify-between rounded border border-[var(--aja-border)] px-3 py-2">
                <span>
                  {att.label} · <span className="font-mono text-[var(--aja-text-muted)]">{att.fileName}</span>
                </span>
                <span className="font-mono text-[10px] text-[var(--aja-text-subtle)]">{att.addedAt}</span>
              </div>
            ))}
            <Input label="Attachment Label" value={attLabel} onChange={(e) => setAttLabel(e.target.value)} placeholder="e.g. Requirement Sheet" />
            <Input label="Filename" value={attFile} onChange={(e) => setAttFile(e.target.value)} placeholder="e.g. req-a04.pdf" />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setAttachLeadId(null)}>
                Close
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  const res = addLeadAttachmentMeta(attachLeadId, attLabel, attFile);
                  if (res.ok) {
                    setAttLabel('');
                    setAttFile('');
                  }
                }}
              >
                Add Reference
              </Button>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
