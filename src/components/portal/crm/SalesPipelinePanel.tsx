import React, { useMemo, useState } from 'react';
import { AlertCircle, Clock, Download, GripVertical, Info, Sliders } from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { useCrmStore } from '../../../context/CrmContext';
import { CrmPipelineStage, EnrichedCrmLead } from '../../../types/crm';
import {
  ALLOWED_STAGE_TRANSITIONS,
  CRM_PIPELINE_STAGES,
  calculateLeadAgeing,
  calculateLeadPriority,
} from '../../../lib/crm/crmPipeline';
import { filterLeadsForRole, getCrmCapabilities } from '../../../lib/crm/crmPermissions';
import { exportToCsv } from '../../../lib/exportUtils';
import { formatINR } from '../../../lib/commissionEngine';
import { Button, FilterBar, Input, ModalDialog, Select } from '../../ui';

export function SalesPipelinePanel({ globalSearch }: { globalSearch: string }) {
  const { activeRole, activeMemberId, members, ventures, bookings } = useAjaStore();
  const {
    enrichedLeads,
    followUps,
    siteVisits,
    slaConfig,
    transitionLeadStage,
    updateSlaConfig,
  } = useCrmStore();

  const caps = getCrmCapabilities(activeRole);
  const roleScoped = useMemo(
    () => filterLeadsForRole(enrichedLeads, activeRole, activeMemberId, members),
    [enrichedLeads, activeRole, activeMemberId, members]
  );

  const [ventureFilter, setVentureFilter] = useState('ALL');
  const [agentFilter, setAgentFilter] = useState('ALL');
  const [dragLeadId, setDragLeadId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  // Modal state for transitions that require extra input (LOST reason, CONVERTED booking ref, reopen reason)
  const [pendingTransition, setPendingTransition] = useState<{
    lead: EnrichedCrmLead;
    targetStage: CrmPipelineStage;
    via: 'STAGE_ACTION' | 'DRAG_AND_DROP';
  } | null>(null);
  const [reasonInput, setReasonInput] = useState('');
  const [bookingRefInput, setBookingRefInput] = useState(bookings[0]?.bookingId ?? '');

  // Priority explanation & SLA modal
  const [priorityLead, setPriorityLead] = useState<EnrichedCrmLead | null>(null);
  const [showSlaModal, setShowSlaModal] = useState(false);
  const [slaFirstContact, setSlaFirstContact] = useState(slaConfig.firstContactHours);
  const [slaUnassigned, setSlaUnassigned] = useState(slaConfig.unassignedHours);
  const [slaStageStale, setSlaStageStale] = useState(slaConfig.stageStaleDays);

  const filtered = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return roleScoped.filter((l) => {
      if (ventureFilter !== 'ALL' && l.ventureId !== ventureFilter) return false;
      if (agentFilter !== 'ALL' && l.assignedAgentId !== agentFilter) return false;
      if (q) {
        const hay = `${l.leadId} ${l.customerName} ${l.mobile} ${l.plotNumber ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [roleScoped, ventureFilter, agentFilter, globalSearch]);

  const requestStageChange = (
    lead: EnrichedCrmLead,
    targetStage: CrmPipelineStage,
    via: 'STAGE_ACTION' | 'DRAG_AND_DROP'
  ) => {
    if (lead.meta.crmStage === targetStage) return;

    // Require modal inputs for LOST, CONVERTED, or reopening LOST
    if (targetStage === 'LOST' || targetStage === 'CONVERTED' || lead.meta.crmStage === 'LOST') {
      setReasonInput('');
      setBookingRefInput(bookings[0]?.bookingId ?? '');
      setPendingTransition({ lead, targetStage, via });
      return;
    }

    const res = transitionLeadStage({ leadId: lead.leadId, targetStage, via });
    if (!res.ok) {
      setFeedback({ tone: 'error', text: res.error ?? 'Stage transition blocked.' });
    } else {
      setFeedback({
        tone: 'success',
        text: `${lead.leadId} moved to ${targetStage.replace(/_/g, ' ')} via ${via === 'DRAG_AND_DROP' ? 'validated drag-and-drop' : 'stage action'}.`,
      });
    }
  };

  const confirmPendingTransition = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingTransition) return;
    const { lead, targetStage, via } = pendingTransition;
    const res = transitionLeadStage({
      leadId: lead.leadId,
      targetStage,
      via,
      lostReason: targetStage === 'LOST' ? reasonInput : undefined,
      convertedBookingId: targetStage === 'CONVERTED' ? bookingRefInput : undefined,
      reopenReason: lead.meta.crmStage === 'LOST' ? reasonInput : undefined,
    });
    if (!res.ok) {
      setFeedback({ tone: 'error', text: res.error ?? 'Transition blocked.' });
      return;
    }
    setFeedback({
      tone: 'success',
      text: `${lead.leadId} moved to ${targetStage.replace(/_/g, ' ')}.`,
    });
    setPendingTransition(null);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-medium text-[var(--aja-text)]">
            Advanced 12-Stage Sales Pipeline
          </h2>
          <p className="mt-0.5 text-xs text-[var(--aja-text-muted)]">
            Drag-and-drop and stage controls invoke the exact same transition &amp; permission validator. Hover or click priority scores for rule explanations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {caps.canConfigureSla && (
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Sliders className="h-3.5 w-3.5" />}
              onClick={() => setShowSlaModal(true)}
            >
              SLA Thresholds
            </Button>
          )}
          {caps.canImportExportCsv && (
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Download className="h-3.5 w-3.5" />}
              onClick={() =>
                exportToCsv(
                  'aja-crm-pipeline.csv',
                  ['Lead ID', 'Customer', 'Stage', 'Age (Days)', 'Stage Days', 'Priority Score', 'Priority Level', 'Owner'],
                  filtered.map((l) => {
                    const age = calculateLeadAgeing({ lead: l, followUps, sla: slaConfig });
                    const prio = calculateLeadPriority({ lead: l, followUps, siteVisits });
                    return [
                      l.leadId,
                      l.customerName,
                      l.meta.crmStage,
                      age.daysSinceEnquiry,
                      age.daysInCurrentStage,
                      prio.score,
                      prio.level,
                      l.assignedAgentId || 'Unassigned',
                    ];
                  })
                )
              }
            >
              Export Pipeline CSV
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
        <select
          aria-label="Filter pipeline by venture"
          value={ventureFilter}
          onChange={(e) => setVentureFilter(e.target.value)}
          className="h-9 rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 text-xs text-[var(--aja-text)]"
        >
          <option value="ALL">All Ventures</option>
          {ventures.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter pipeline by assigned agent"
          value={agentFilter}
          onChange={(e) => setAgentFilter(e.target.value)}
          className="h-9 rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 text-xs text-[var(--aja-text)]"
        >
          <option value="ALL">All Authorized Agents</option>
          {members
            .filter((m) => m.role !== 'CUSTOMER' && m.rank !== 'CC')
            .map((m) => (
              <option key={m.memberId} value={m.memberId}>
                {m.name} ({m.rank})
              </option>
            ))}
        </select>
        <span className="ml-auto font-mono text-[11px] text-[var(--aja-text-subtle)]">
          SLA Config: First Contact {slaConfig.firstContactHours}h · Stage Stale {slaConfig.stageStaleDays}d (Configurable)
        </span>
      </FilterBar>

      {/* Horizontal 12-Stage Kanban Board */}
      <div className="flex gap-3 overflow-x-auto pb-3">
        {CRM_PIPELINE_STAGES.map((stage) => {
          const stageLeads = filtered.filter((l) => l.meta.crmStage === stage.id);
          return (
            <section
              key={stage.id}
              aria-label={`${stage.label} stage column`}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const droppedId = e.dataTransfer.getData('text/plain') || dragLeadId;
                setDragLeadId(null);
                if (!droppedId) return;
                const lead = filtered.find((l) => l.leadId === droppedId);
                if (lead) requestStageChange(lead, stage.id, 'DRAG_AND_DROP');
              }}
              className="flex w-[264px] shrink-0 flex-col rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)]"
            >
              <div className="border-b border-[var(--aja-border)] px-3.5 py-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-[var(--aja-text)]">{stage.label}</h3>
                  <span className="font-mono text-xs text-[var(--aja-accent)] tabular-nums">
                    {stageLeads.length}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-[var(--aja-text-subtle)]">{stage.description}</p>
              </div>

              <div className="flex-1 space-y-2.5 p-2.5">
                {stageLeads.length === 0 ? (
                  <p className="py-6 text-center text-[11px] text-[var(--aja-text-subtle)]">
                    No leads in stage
                  </p>
                ) : (
                  stageLeads.map((lead) => {
                    const age = calculateLeadAgeing({ lead, followUps, sla: slaConfig });
                    const priority = calculateLeadPriority({ lead, followUps, siteVisits });
                    const allowedNext = ALLOWED_STAGE_TRANSITIONS[lead.meta.crmStage];
                    const venture = ventures.find((v) => v.id === lead.ventureId);
                    const hasSlaAlert =
                      age.isFirstContactBreach || age.isUnassignedBreach || age.isStageStale || age.isFollowUpOverdue;

                    return (
                      <div
                        key={lead.id}
                        draggable={!stage.terminal}
                        onDragStart={(e) => {
                          setDragLeadId(lead.leadId);
                          e.dataTransfer.setData('text/plain', lead.leadId);
                        }}
                        className="rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] p-3 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-1.5">
                          <div className="min-w-0">
                            <p className="font-mono text-[11px] text-[var(--aja-accent)]">{lead.leadId}</p>
                            <p className="truncate text-xs font-medium text-[var(--aja-text)]">{lead.customerName}</p>
                          </div>
                          {!stage.terminal && (
                            <GripVertical className="h-3.5 w-3.5 shrink-0 text-[var(--aja-text-subtle)] cursor-grab" aria-hidden="true" />
                          )}
                        </div>

                        <p className="truncate text-[11px] text-[var(--aja-text-muted)]">
                          {venture?.name ?? lead.ventureId}
                          {lead.plotNumber ? ` · ${lead.plotNumber}` : ''}
                        </p>

                        <div className="flex items-center justify-between text-[11px] tabular-nums">
                          <span className="font-mono text-[var(--aja-text)]">
                            {lead.budget > 0 ? formatINR(lead.budget) : 'Budget TBD'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setPriorityLead(lead)}
                            className="inline-flex items-center gap-1 font-mono text-[10px] text-[var(--aja-accent)] hover:underline"
                          >
                            <Info className="h-3 w-3" />
                            {priority.level} ({priority.score})
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-[10px] text-[var(--aja-text-subtle)] font-mono tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" /> {age.daysSinceEnquiry}d age · {age.daysInCurrentStage}d stage
                          </span>
                          {hasSlaAlert && (
                            <span className="inline-flex items-center gap-1 text-[var(--aja-error)]">
                              <AlertCircle className="h-3 w-3" />
                              {age.isFollowUpOverdue ? 'F/U Overdue' : age.isStageStale ? 'Stale' : 'SLA Alert'}
                            </span>
                          )}
                        </div>

                        {allowedNext.length > 0 && (
                          <select
                            aria-label={`Move ${lead.leadId} to stage`}
                            value=""
                            onChange={(e) => {
                              if (e.target.value) {
                                requestStageChange(lead, e.target.value as CrmPipelineStage, 'STAGE_ACTION');
                              }
                            }}
                            className="w-full rounded border border-[var(--aja-border-strong)] bg-[var(--aja-surface)] px-2 py-1 text-[11px] text-[var(--aja-text)]"
                          >
                            <option value="">Move stage...</option>
                            {allowedNext.map((nextId) => (
                              <option key={nextId} value={nextId}>
                                → {CRM_PIPELINE_STAGES.find((s) => s.id === nextId)?.label ?? nextId}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          );
        })}
      </div>

      {/* Transition Reason / Verified Booking Modal */}
      <ModalDialog
        open={Boolean(pendingTransition)}
        title={
          pendingTransition
            ? `Confirm Transition: ${pendingTransition.lead.leadId} → ${pendingTransition.targetStage.replace(/_/g, ' ')}`
            : 'Confirm Transition'
        }
        onClose={() => setPendingTransition(null)}
      >
        {pendingTransition && (
          <form onSubmit={confirmPendingTransition} className="space-y-4">
            {pendingTransition.targetStage === 'LOST' && (
              <Input
                label="Lost Lead Reason"
                required
                value={reasonInput}
                onChange={(e) => setReasonInput(e.target.value)}
                placeholder="e.g. Budget mismatch, chose competing corridor, postponed"
              />
            )}
            {pendingTransition.targetStage === 'CONVERTED' && (
              <Select
                label="Verified Booking Reference Required"
                value={bookingRefInput}
                onChange={(e) => setBookingRefInput(e.target.value)}
                options={
                  bookings.length > 0
                    ? bookings.map((b) => ({
                        value: b.bookingId,
                        label: `${b.bookingId} · Plot ${b.plotNumber} (${b.customerName})`,
                      }))
                    : [{ value: '', label: 'No verified booking found' }]
                }
              />
            )}
            {pendingTransition.lead.meta.crmStage === 'LOST' && (
              <Input
                label="Management Reopen Reason"
                required
                value={reasonInput}
                onChange={(e) => setReasonInput(e.target.value)}
                placeholder="e.g. Customer returned with revised plot requirement"
              />
            )}
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setPendingTransition(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Confirm Stage Update
              </Button>
            </div>
          </form>
        )}
      </ModalDialog>

      {/* Explainable Priority Score Modal */}
      <ModalDialog
        open={Boolean(priorityLead)}
        title={priorityLead ? `Priority Score Breakdown — ${priorityLead.leadId}` : 'Priority Score'}
        description="Deterministic business-rule scoring. Protected or sensitive personal characteristics are strictly excluded."
        onClose={() => setPriorityLead(null)}
      >
        {priorityLead && (() => {
          const assessment = calculateLeadPriority({ lead: priorityLead, followUps, siteVisits });
          return (
            <div className="space-y-3 text-xs tabular-nums">
              <div className="flex items-center justify-between border-b border-[var(--aja-border)] pb-3">
                <span className="text-[var(--aja-text-muted)]">Calculated Priority</span>
                <span className="font-mono text-base font-semibold text-[var(--aja-accent)]">
                  {assessment.level} · {assessment.score} / 100
                </span>
              </div>
              <ul className="space-y-2">
                {assessment.reasons.map((r, idx) => (
                  <li key={idx} className="flex items-start justify-between gap-3 border-b border-[var(--aja-border)]/50 pb-2">
                    <div>
                      <p className="font-medium text-[var(--aja-text)]">{r.rule}</p>
                      <p className="text-[11px] text-[var(--aja-text-muted)]">{r.explanation}</p>
                    </div>
                    <span className="font-mono font-semibold text-[var(--aja-accent)]">+{r.points}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })()}
      </ModalDialog>

      {/* Configurable SLA Modal */}
      <ModalDialog
        open={showSlaModal}
        title="Configure Workspace SLA Targets"
        description="Management-configurable monitoring thresholds. These are workspace targets, not fabricated official legal SLAs."
        onClose={() => setShowSlaModal(false)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateSlaConfig({
              firstContactHours: slaFirstContact,
              unassignedHours: slaUnassigned,
              stageStaleDays: slaStageStale,
            });
            setShowSlaModal(false);
          }}
          className="space-y-3"
        >
          <Input
            label="First Contact Target (Hours)"
            type="number"
            min={1}
            value={slaFirstContact}
            onChange={(e) => setSlaFirstContact(Number(e.target.value))}
          />
          <Input
            label="Max Unassigned Duration (Hours)"
            type="number"
            min={1}
            value={slaUnassigned}
            onChange={(e) => setSlaUnassigned(Number(e.target.value))}
          />
          <Input
            label="Stage Stale Alert (Days)"
            type="number"
            min={1}
            value={slaStageStale}
            onChange={(e) => setSlaStageStale(Number(e.target.value))}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setShowSlaModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Save SLA Targets
            </Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
