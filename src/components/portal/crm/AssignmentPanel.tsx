import React, { useMemo, useState } from 'react';
import { Check, Shuffle, UserCheck, Users, X } from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { useCrmStore } from '../../../context/CrmContext';
import { AllocationMode } from '../../../types/crm';
import {
  computeTeamWorkloads,
  selectRoundRobinAgent,
  selectWorkloadBalancedAgent,
} from '../../../lib/crm/crmAssignment';
import { filterLeadsForRole, getCrmCapabilities } from '../../../lib/crm/crmPermissions';
import { Button, Checkbox, EmptyState, Input, Select } from '../../ui';

export function AssignmentPanel() {
  const { activeRole, activeMemberId, members } = useAjaStore();
  const {
    enrichedLeads,
    assignments,
    availabilityByMemberId,
    assignLeadToAgent,
    approvePendingAssignment,
    updateAgentAvailability,
  } = useCrmStore();

  const caps = getCrmCapabilities(activeRole);
  const roleScopedLeads = useMemo(
    () => filterLeadsForRole(enrichedLeads, activeRole, activeMemberId, members),
    [enrichedLeads, activeRole, activeMemberId, members]
  );

  const workloads = useMemo(
    () => computeTeamWorkloads(members, enrichedLeads, availabilityByMemberId, activeRole, activeMemberId),
    [members, enrichedLeads, availabilityByMemberId, activeRole, activeMemberId]
  );

  const eligibleAgents = useMemo(
    () => workloads.filter((w) => w.eligibleForNewAssignment),
    [workloads]
  );

  const unassignedLeads = useMemo(
    () => roleScopedLeads.filter((l) => !l.assignedAgentId),
    [roleScopedLeads]
  );

  const pendingApprovals = useMemo(
    () => assignments.filter((a) => a.approvalStatus === 'PENDING_APPROVAL'),
    [assignments]
  );

  const [selectedLeadId, setSelectedLeadId] = useState(roleScopedLeads[0]?.leadId ?? '');
  const [targetAgentId, setTargetAgentId] = useState(eligibleAgents[0]?.memberId ?? '');
  const [mode, setMode] = useState<AllocationMode>('MANUAL');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const handleAssign = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLeadId) {
      setFeedback({ tone: 'error', text: 'Select a lead to assign.' });
      return;
    }

    let resolvedAgent = targetAgentId;
    if (mode === 'WORKLOAD') {
      const picked = selectWorkloadBalancedAgent(workloads);
      if (!picked) {
        setFeedback({ tone: 'error', text: 'No eligible available agent has spare lead capacity.' });
        return;
      }
      resolvedAgent = picked.memberId;
    } else if (mode === 'ROUND_ROBIN') {
      const picked = selectRoundRobinAgent(workloads, availabilityByMemberId);
      if (!picked) {
        setFeedback({ tone: 'error', text: 'No eligible available agent for round-robin assignment.' });
        return;
      }
      resolvedAgent = picked.memberId;
    }

    const res = assignLeadToAgent({
      leadId: selectedLeadId,
      targetAgentId: resolvedAgent,
      mode,
      reason: reason || (mode === 'MANUAL' ? 'Manual team allocation' : `${mode} auto-selection`),
      notes,
    });
    if (!res.ok) {
      setFeedback({ tone: 'error', text: res.error ?? 'Assignment blocked.' });
      return;
    }
    setFeedback({
      tone: 'success',
      text: `${res.data?.assignmentId}: ${selectedLeadId} assigned to ${resolvedAgent} (${res.data?.approvalStatus.replace(/_/g, ' ')}). Zero commission awarded for assignment.`,
    });
    setReason('');
    setNotes('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-medium text-[var(--aja-text)]">
          Lead Assignment &amp; Hierarchy Allocation
        </h2>
        <p className="mt-0.5 text-xs text-[var(--aja-text-muted)]">
          Chairman → Senior Management → Managers → Agents allocation controls. Inactive agents, Chairman Club (CC), and unauthorized cross-team assignments are blocked. Lead assignment never awards commission.
        </p>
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

      {/* Assignment Execution Panel */}
      {caps.canAssignLeads ? (
        <form
          onSubmit={handleAssign}
          className="grid grid-cols-1 gap-4 rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5 md:grid-cols-6"
        >
          <div className="md:col-span-2">
            <Select
              label="Lead to Assign / Reassign"
              value={selectedLeadId}
              onChange={(e) => setSelectedLeadId(e.target.value)}
              options={roleScopedLeads.map((l) => ({
                value: l.leadId,
                label: `${l.leadId} · ${l.customerName} (${l.assignedAgentId || 'Unassigned'})`,
              }))}
            />
          </div>
          <div>
            <Select
              label="Allocation Mode"
              value={mode}
              onChange={(e) => setMode(e.target.value as AllocationMode)}
              options={[
                { value: 'MANUAL', label: 'Manual Selection' },
                { value: 'WORKLOAD', label: 'Workload Balanced' },
                { value: 'ROUND_ROBIN', label: 'Round-Robin' },
              ]}
            />
          </div>
          <div>
            <Select
              label="Target Eligible Agent"
              disabled={mode !== 'MANUAL'}
              value={targetAgentId}
              onChange={(e) => setTargetAgentId(e.target.value)}
              options={workloads.map((w) => ({
                value: w.memberId,
                label: `${w.name} (${w.rank}) · ${w.activeLeadCount}/${w.maxActiveLeads}${w.eligibleForNewAssignment ? '' : ' [Unavailable]'}`,
              }))}
            />
          </div>
          <div className="md:col-span-2">
            <Input
              label="Assignment / Reassignment Reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Required when reassigning an existing lead"
            />
          </div>
          <div className="md:col-span-4">
            <Input
              label="Assignment Notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional handover instructions for the assigned agent"
            />
          </div>
          <div className="flex items-end md:col-span-2">
            <Button
              type="submit"
              variant="primary"
              className="w-full"
              leftIcon={mode === 'MANUAL' ? <UserCheck className="h-3.5 w-3.5" /> : <Shuffle className="h-3.5 w-3.5" />}
            >
              Execute Allocation
            </Button>
          </div>
        </form>
      ) : (
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4 text-xs text-[var(--aja-text-muted)]">
          Role <strong className="text-[var(--aja-text)]">{activeRole}</strong> has read-only access to assigned leads. Lead assignment requires Manager, Senior Management, or Chairman authorization.
        </div>
      )}

      {/* Pending Late-Stage Reassignment Approvals */}
      {pendingApprovals.length > 0 && (activeRole === 'CHAIRMAN' || activeRole === 'SENIOR_MANAGEMENT') && (
        <div className="rounded-lg border border-[var(--aja-warning)]/40 bg-[var(--aja-surface)] p-5 space-y-3">
          <h3 className="font-display text-lg text-[var(--aja-text)]">
            Pending Late-Stage Reassignment Approvals ({pendingApprovals.length})
          </h3>
          {pendingApprovals.map((a) => (
            <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--aja-border)] pt-3 text-xs">
              <div>
                <p className="font-mono text-[var(--aja-accent)]">
                  {a.assignmentId} · {a.leadId} ({a.previousAgentId} → {a.newAgentId})
                </p>
                <p className="text-[var(--aja-text-muted)]">
                  Requested by {a.assignedByName} · Reason: {a.reason}
                </p>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="primary" leftIcon={<Check className="h-3 w-3" />} onClick={() => approvePendingAssignment(a.assignmentId, true)}>
                  Approve
                </Button>
                <Button size="sm" variant="outline" leftIcon={<X className="h-3 w-3" />} onClick={() => approvePendingAssignment(a.assignmentId, false)}>
                  Reject
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Unassigned Queue + Team Workload Monitoring */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5 lg:col-span-5">
          <h3 className="font-display text-xl text-[var(--aja-text)]">
            Unassigned Lead Queue ({unassignedLeads.length})
          </h3>
          <p className="mt-0.5 text-xs text-[var(--aja-text-muted)]">
            Leads awaiting single active agent ownership.
          </p>
          {unassignedLeads.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                title="Queue Clear"
                description="All visible leads currently have an assigned active owner."
              />
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-[var(--aja-border)] text-xs">
              {unassignedLeads.map((l) => (
                <li key={l.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="font-mono text-[var(--aja-accent)]">{l.leadId}</p>
                    <p className="text-[var(--aja-text)]">{l.customerName}</p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setSelectedLeadId(l.leadId)}
                  >
                    Select
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5 lg:col-span-7">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-xl text-[var(--aja-text)]">
                Team Workload &amp; Agent Availability
              </h3>
              <p className="mt-0.5 text-xs text-[var(--aja-text-muted)]">
                Configure active lead capacity and toggle intake availability per advisor.
              </p>
            </div>
            <Users className="h-4 w-4 text-[var(--aja-accent)]" aria-hidden="true" />
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[540px] text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-[var(--aja-border)] text-[var(--aja-text-muted)]">
                  <th className="py-2 pr-3 font-medium">Advisor</th>
                  <th className="py-2 px-2 font-medium">Rank</th>
                  <th className="py-2 px-2 text-right font-medium">Active</th>
                  <th className="py-2 px-2 text-right font-medium">Max Cap</th>
                  <th className="py-2 pl-2 font-medium">Available</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--aja-border)]/70">
                {workloads.map((w) => (
                  <tr key={w.memberId}>
                    <td className="py-2.5 pr-3">
                      <p className="font-medium text-[var(--aja-text)]">{w.name}</p>
                      <p className="font-mono text-[10px] text-[var(--aja-text-subtle)]">{w.memberId}</p>
                    </td>
                    <td className="py-2.5 px-2 font-mono text-[var(--aja-accent)]">{w.rank}</td>
                    <td className="py-2.5 px-2 text-right font-mono text-[var(--aja-text)]">
                      {w.activeLeadCount} ({w.utilizationPercent}%)
                    </td>
                    <td className="py-2.5 px-2 text-right">
                      <input
                        type="number"
                        aria-label={`Max active leads for ${w.name}`}
                        min={1}
                        max={100}
                        disabled={!caps.canAssignLeads}
                        value={w.maxActiveLeads}
                        onChange={(e) =>
                          updateAgentAvailability(w.memberId, { maxActiveLeads: Number(e.target.value) })
                        }
                        className="w-16 rounded border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2 py-1 text-right font-mono text-xs text-[var(--aja-text)]"
                      />
                    </td>
                    <td className="py-2.5 pl-2">
                      <Checkbox
                        label={w.availableForLeads ? 'Yes' : 'Paused'}
                        disabled={!caps.canAssignLeads && activeMemberId !== w.memberId}
                        checked={w.availableForLeads}
                        onChange={(e) =>
                          updateAgentAvailability(w.memberId, { availableForLeads: e.target.checked })
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Immutable Assignment History */}
      <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5">
        <h3 className="font-display text-xl text-[var(--aja-text)]">
          Immutable Lead Assignment History ({assignments.length})
        </h3>
        {assignments.length === 0 ? (
          <p className="mt-2 text-xs text-[var(--aja-text-muted)]">
            No lead assignment or reassignment events have been executed in this workspace yet.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-[var(--aja-border)] text-[var(--aja-text-muted)]">
                  <th className="py-2 pr-3 font-medium">Assignment ID</th>
                  <th className="py-2 px-2 font-medium">Lead</th>
                  <th className="py-2 px-2 font-medium">Transfer</th>
                  <th className="py-2 px-2 font-medium">Mode</th>
                  <th className="py-2 px-2 font-medium">Reason</th>
                  <th className="py-2 px-2 font-medium">Approval</th>
                  <th className="py-2 pl-2 font-medium">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--aja-border)]/70">
                {assignments.map((a) => (
                  <tr key={a.id}>
                    <td className="py-2.5 pr-3 font-mono text-[var(--aja-accent)]">{a.assignmentId}</td>
                    <td className="py-2.5 px-2 font-mono text-[var(--aja-text)]">{a.leadId}</td>
                    <td className="py-2.5 px-2 font-mono text-[var(--aja-text)]">
                      {a.previousAgentId ?? 'Unassigned'} → {a.newAgentId}
                    </td>
                    <td className="py-2.5 px-2 text-[var(--aja-text-muted)]">{a.allocationMode}</td>
                    <td className="py-2.5 px-2 text-[var(--aja-text)]">{a.reason}</td>
                    <td className="py-2.5 px-2 font-mono text-[11px] text-[var(--aja-text-muted)]">{a.approvalStatus}</td>
                    <td className="py-2.5 pl-2 font-mono text-[11px] text-[var(--aja-text-subtle)]">
                      {a.timestamp.slice(0, 16).replace('T', ' ')}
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
