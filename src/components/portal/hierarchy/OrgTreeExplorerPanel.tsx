import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  GitBranch,
  Search,
  AlertTriangle,
  Users,
} from 'lucide-react';
import { CadreRank, Member } from '../../../types/aja';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { useHierarchyStore } from '../../../context/HierarchyContext';
import { DEFAULT_CADRE_CONFIG, formatINR } from '../../../lib/commissionEngine';
import { CADRE_RANK_ORDER } from '../../../lib/hierarchy/hierarchyFirestoreConfig';
import { getDirectChildren, getUplineChain } from '../../../lib/hierarchy/hierarchyGraphService';

interface TreeNodeRowProps {
  member: Member;
  allVisibleMembers: Member[];
  depth: number;
  expandedIds: Set<string>;
  selectedMemberId: string | null;
  onToggle: (memberId: string) => void;
  onSelect: (memberId: string) => void;
}

function TreeNodeRow({
  member,
  allVisibleMembers,
  depth,
  expandedIds,
  selectedMemberId,
  onToggle,
  onSelect,
}: TreeNodeRowProps) {
  const { visibleGraphReport } = useHierarchyStore();
  const children = useMemo(
    () => getDirectChildren(allVisibleMembers, member.memberId),
    [allVisibleMembers, member.memberId]
  );
  const metrics = visibleGraphReport.nodesByMemberId[member.memberId];
  const isExpanded = expandedIds.has(member.memberId);
  const isSelected = selectedMemberId === member.memberId;

  return (
    <div className="space-y-1.5">
      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded-md border px-3.5 py-2.5 transition-colors ${
          isSelected
            ? 'border-[var(--aja-accent)] bg-[var(--aja-surface-elevated)]'
            : 'border-[var(--aja-border)] bg-[var(--aja-surface)] hover:border-[var(--aja-border-strong)]'
        }`}
        style={{ marginLeft: `${Math.min(depth, 7) * 20}px` }}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          {children.length > 0 ? (
            <button
              type="button"
              onClick={() => onToggle(member.memberId)}
              className="rounded p-1 text-[var(--aja-text-muted)] hover:bg-[var(--aja-surface-elevated)] hover:text-[var(--aja-text)]"
              aria-label={isExpanded ? `Collapse ${member.name}` : `Expand ${member.name}`}
            >
              {isExpanded ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
            </button>
          ) : (
            <span className="inline-block w-5 text-center font-mono text-[10px] text-[var(--aja-text-subtle)]">
              ·
            </span>
          )}

          <button
            type="button"
            onClick={() => onSelect(member.memberId)}
            className="min-w-0 text-left"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold text-[var(--aja-accent)]">
                {member.rank}
              </span>
              <span className="text-sm font-medium text-[var(--aja-text)]">{member.name}</span>
              <span className="font-mono text-[11px] text-[var(--aja-text-subtle)]">
                {member.memberId}
              </span>
              {member.rank === 'CC' && (
                <span className="font-mono text-[10px] text-[var(--aja-text-muted)]">
                  0% Executive Council
                </span>
              )}
              {metrics?.missingCadreGap && (
                <span
                  className="inline-flex items-center gap-1 font-mono text-[10px] text-amber-500"
                  title={metrics.missingCadreGap.rollupExplanation}
                >
                  <AlertTriangle className="h-3 w-3" />
                  Skips {metrics.missingCadreGap.skippedCadres.join(', ')}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-[11px] text-[var(--aja-text-muted)]">
              {DEFAULT_CADRE_CONFIG[member.rank].title} · {member.city} · KYC {member.kycStatus} ·{' '}
              {member.accountStatus}
            </p>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-5 font-mono text-xs tabular-nums">
          <div className="text-right">
            <span className="block text-[10px] text-[var(--aja-text-subtle)]">Direct / Team</span>
            <span className="text-[var(--aja-text)]">
              {metrics?.directDownlineCount ?? 0} / {metrics?.totalDownlineCount ?? 0}
            </span>
          </div>
          <div className="text-right">
            <span className="block text-[10px] text-[var(--aja-text-subtle)]">Personal Sales</span>
            <span className="text-[var(--aja-text)]">{formatINR(member.personalSalesValue)}</span>
          </div>
        </div>
      </div>

      {isExpanded && children.length > 0 && (
        <div className="space-y-1.5">
          {children.map((child) => (
            <TreeNodeRow
              key={child.memberId}
              member={child}
              allVisibleMembers={allVisibleMembers}
              depth={depth + 1}
              expandedIds={expandedIds}
              selectedMemberId={selectedMemberId}
              onToggle={onToggle}
              onSelect={onSelect}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function OrgTreeExplorerPanel() {
  const { members, activeRole } = useAjaStore();
  const { visibleMembers, visibleGraphReport } = useHierarchyStore();

  const [search, setSearch] = useState('');
  const [rankFilter, setRankFilter] = useState<'ALL' | CadreRank>('ALL');
  const [kycFilter, setKycFilter] = useState<'ALL' | Member['kycStatus']>('ALL');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(
    () => new Set(visibleMembers.map((m) => m.memberId))
  );
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(
    visibleMembers[0]?.memberId ?? null
  );

  const visibleIds = useMemo(() => new Set(visibleMembers.map((m) => m.memberId)), [visibleMembers]);

  // Roots inside the current role-scoped visibility set
  const scopedRoots = useMemo(() => {
    return visibleMembers.filter(
      (m) => !m.parentMemberId || !visibleIds.has(m.parentMemberId)
    );
  }, [visibleMembers, visibleIds]);

  const isFiltered = search.trim().length > 0 || rankFilter !== 'ALL' || kycFilter !== 'ALL';

  const filteredFlat = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visibleMembers.filter((m) => {
      if (rankFilter !== 'ALL' && m.rank !== rankFilter) return false;
      if (kycFilter !== 'ALL' && m.kycStatus !== kycFilter) return false;
      if (q) {
        return (
          m.name.toLowerCase().includes(q) ||
          m.memberId.toLowerCase().includes(q) ||
          m.city.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [visibleMembers, search, rankFilter, kycFilter]);

  const selectedMember = useMemo(
    () => visibleMembers.find((m) => m.memberId === selectedMemberId) ?? visibleMembers[0] ?? null,
    [visibleMembers, selectedMemberId]
  );

  const selectedUpline = useMemo(() => {
    if (!selectedMember) return [];
    return getUplineChain(members, selectedMember.memberId).chain;
  }, [members, selectedMember]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="space-y-6">
      {/* KPI strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
          <p className="font-mono text-[11px] uppercase text-[var(--aja-text-subtle)]">
            Visible Network
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[var(--aja-text)] tabular-nums">
            {visibleMembers.length}
          </p>
        </div>
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
          <p className="font-mono text-[11px] uppercase text-[var(--aja-text-subtle)]">
            Max Tree Depth
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[var(--aja-text)] tabular-nums">
            {visibleGraphReport.maxDepth}
          </p>
        </div>
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
          <p className="font-mono text-[11px] uppercase text-[var(--aja-text-subtle)]">
            Missing-Cadre Gaps
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[var(--aja-accent)] tabular-nums">
            {visibleGraphReport.missingCadreGaps.length}
          </p>
        </div>
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
          <p className="font-mono text-[11px] uppercase text-[var(--aja-text-subtle)]">
            Graph Integrity
          </p>
          <p
            className={`mt-1 font-mono text-sm font-semibold ${
              visibleGraphReport.hasCycles ? 'text-rose-500' : 'text-emerald-500'
            }`}
          >
            {visibleGraphReport.hasCycles ? 'CYCLE DETECTED' : 'STRICTLY ACYCLIC'}
          </p>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-[var(--aja-text-subtle)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, AJA ID, or city..."
              className="w-56 rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] py-1.5 pr-3 pl-8 text-xs text-[var(--aja-text)] focus:border-[var(--aja-accent)] focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by cadre rank"
            value={rankFilter}
            onChange={(e) => setRankFilter(e.target.value as 'ALL' | CadreRank)}
            className="rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs text-[var(--aja-text)]"
          >
            <option value="ALL">All Cadres</option>
            {CADRE_RANK_ORDER.map((r) => (
              <option key={r} value={r}>
                {r} — {DEFAULT_CADRE_CONFIG[r].title}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by KYC status"
            value={kycFilter}
            onChange={(e) => setKycFilter(e.target.value as 'ALL' | Member['kycStatus'])}
            className="rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs text-[var(--aja-text)]"
          >
            <option value="ALL">All KYC Statuses</option>
            <option value="VERIFIED">KYC Verified</option>
            <option value="PENDING">KYC Pending</option>
            <option value="REJECTED">KYC Rejected</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setExpandedIds(new Set(visibleMembers.map((m) => m.memberId)))}
            className="rounded-md border border-[var(--aja-border-strong)] px-2.5 py-1.5 text-xs text-[var(--aja-text-muted)] hover:border-[var(--aja-accent)] hover:text-[var(--aja-text)]"
          >
            Expand All
          </button>
          <button
            type="button"
            onClick={() => setExpandedIds(new Set(scopedRoots.map((m) => m.memberId)))}
            className="rounded-md border border-[var(--aja-border-strong)] px-2.5 py-1.5 text-xs text-[var(--aja-text-muted)] hover:border-[var(--aja-accent)] hover:text-[var(--aja-text)]"
          >
            Collapse
          </button>
        </div>
      </div>

      {/* Tree + Upline Inspector Split */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="space-y-2 lg:col-span-2">
          {visibleMembers.length === 0 ? (
            <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-8 text-center text-sm text-[var(--aja-text-muted)]">
              No hierarchy records are visible for the active role ({activeRole}).
            </div>
          ) : isFiltered ? (
            filteredFlat.length === 0 ? (
              <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-8 text-center text-sm text-[var(--aja-text-muted)]">
                No members match the active filters.
              </div>
            ) : (
              filteredFlat.map((m) => (
                <TreeNodeRow
                  key={m.memberId}
                  member={m}
                  allVisibleMembers={visibleMembers}
                  depth={0}
                  expandedIds={new Set()}
                  selectedMemberId={selectedMember?.memberId ?? null}
                  onToggle={toggleExpand}
                  onSelect={setSelectedMemberId}
                />
              ))
            )
          ) : (
            scopedRoots.map((root) => (
              <TreeNodeRow
                key={root.memberId}
                member={root}
                allVisibleMembers={visibleMembers}
                depth={0}
                expandedIds={expandedIds}
                selectedMemberId={selectedMember?.memberId ?? null}
                onToggle={toggleExpand}
                onSelect={setSelectedMemberId}
              />
            ))
          )}
        </div>

        {/* Selected Node & Upline Chain Inspector */}
        <div className="space-y-4 rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5">
          <div className="flex items-center gap-2 border-b border-[var(--aja-border)] pb-3">
            <GitBranch className="h-4 w-4 text-[var(--aja-accent)]" />
            <h3 className="text-sm font-semibold text-[var(--aja-text)]">
              Upline Chain & Roll-Up Inspector
            </h3>
          </div>

          {selectedMember ? (
            <div className="space-y-4 text-xs">
              <div>
                <p className="font-mono text-[11px] text-[var(--aja-accent)]">
                  {selectedMember.memberId} · {selectedMember.rank}
                </p>
                <p className="mt-0.5 text-base font-medium text-[var(--aja-text)]">
                  {selectedMember.name}
                </p>
                <p className="text-[var(--aja-text-muted)]">
                  {DEFAULT_CADRE_CONFIG[selectedMember.rank].title} · {selectedMember.city}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5 border-y border-[var(--aja-border)] py-3 font-mono tabular-nums">
                <div>
                  <span className="text-[10px] text-[var(--aja-text-subtle)]">Direct Team</span>
                  <p className="text-sm font-semibold text-[var(--aja-text)]">
                    {visibleGraphReport.nodesByMemberId[selectedMember.memberId]
                      ?.directDownlineCount ?? 0}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] text-[var(--aja-text-subtle)]">Indirect Team</span>
                  <p className="text-sm font-semibold text-[var(--aja-text)]">
                    {visibleGraphReport.nodesByMemberId[selectedMember.memberId]
                      ?.indirectDownlineCount ?? 0}
                  </p>
                </div>
              </div>

              <div>
                <p className="mb-2 font-mono text-[10px] uppercase tracking-wider text-[var(--aja-text-subtle)]">
                  Commission & Reporting Upline ({selectedUpline.length} levels)
                </p>
                <ol className="space-y-1.5">
                  {selectedUpline.map((node, idx) => (
                    <li
                      key={node.memberId}
                      className="flex items-center justify-between rounded border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5"
                    >
                      <span className="truncate text-[var(--aja-text)]">
                        <span className="mr-1.5 font-mono text-[10px] text-[var(--aja-text-subtle)]">
                          L{idx}
                        </span>
                        {node.name}
                      </span>
                      <span className="ml-2 shrink-0 font-mono text-[11px] text-[var(--aja-accent)]">
                        {node.rank}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>

              {visibleGraphReport.nodesByMemberId[selectedMember.memberId]?.missingCadreGap && (
                <div className="rounded-md border border-amber-500/30 bg-amber-500/5 p-3 text-[11px] text-[var(--aja-text)]">
                  <p className="font-semibold text-amber-500">Missing-Cadre Roll-Up Note</p>
                  <p className="mt-1 text-[var(--aja-text-muted)]">
                    {
                      visibleGraphReport.nodesByMemberId[selectedMember.memberId]?.missingCadreGap
                        ?.rollupExplanation
                    }
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs text-[var(--aja-text-muted)]">
              <Users className="h-4 w-4" />
              Select a member in the tree to inspect their sponsor chain.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
