import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Printer,
  Search,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { CadreRank, Member } from '../../../types/aja';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { useHierarchyStore } from '../../../context/HierarchyContext';
import { formatINR } from '../../../lib/commissionEngine';
import { CADRE_RANK_ORDER } from '../../../lib/hierarchy/hierarchyFirestoreConfig';
import { buildMemberDirectoryCsv } from '../../../lib/hierarchy/networkPerformanceService';
import { DocumentPrintModal, PrintableDocPayload } from '../../shared/DocumentPrintModal';

export function MemberOnboardingKycPanel() {
  const { commissions, activeMemberId } = useAjaStore();
  const {
    capabilities,
    visibleMembers,
    nextMemberIdPreview,
    walletRupeesByMemberId,
    kycReviews,
    onboardMember,
    reviewMemberKyc,
    changeMemberAccountStatus,
  } = useHierarchyStore();

  const [showOnboard, setShowOnboard] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [city, setCity] = useState('Vijayawada');
  const [rank, setRank] = useState<CadreRank>('MM');
  const [sponsorId, setSponsorId] = useState(visibleMembers[0]?.memberId ?? 'AJA000006');
  const [bankMasked, setBankMasked] = useState('HDFC •••• 4321');

  const [search, setSearch] = useState('');
  const [kycFilter, setKycFilter] = useState<'ALL' | Member['kycStatus']>('ALL');
  const [remarksByMember, setRemarksByMember] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [printDoc, setPrintDoc] = useState<PrintableDocPayload | null>(null);

  const activeSponsors = useMemo(
    () => visibleMembers.filter((m) => m.accountStatus === 'ACTIVE'),
    [visibleMembers]
  );

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visibleMembers.filter((m) => {
      if (kycFilter !== 'ALL' && m.kycStatus !== kycFilter) return false;
      if (q) {
        return (
          m.name.toLowerCase().includes(q) ||
          m.memberId.toLowerCase().includes(q) ||
          m.city.toLowerCase().includes(q) ||
          m.rank.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [visibleMembers, search, kycFilter]);

  const handleOnboard = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onboardMember({
      name,
      email,
      mobile,
      city,
      rank,
      sponsorId,
      bankMasked,
    });
    if (!res.ok) {
      setFeedback({ tone: 'err', text: res.error ?? 'Could not register member.' });
      return;
    }
    setFeedback({
      tone: 'ok',
      text: `Onboarded ${res.data?.name} (${res.data?.memberId}) with PENDING KYC awaiting compliance verification.`,
    });
    setName('');
    setEmail('');
    setMobile('');
    setShowOnboard(false);
  };

  const handleKycDecision = (memberId: string, status: Member['kycStatus']) => {
    const res = reviewMemberKyc(memberId, status, remarksByMember[memberId] ?? '');
    if (!res.ok) {
      setFeedback({ tone: 'err', text: res.error ?? 'KYC review blocked.' });
      return;
    }
    setFeedback({
      tone: 'ok',
      text: `${memberId} KYC marked ${status} (${res.data?.reviewId}).`,
    });
  };

  const handleStatusToggle = (member: Member) => {
    const nextStatus: Member['accountStatus'] =
      member.accountStatus === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    const res = changeMemberAccountStatus(
      member.memberId,
      nextStatus,
      `Account toggled to ${nextStatus} via Member & KYC governance panel.`
    );
    if (!res.ok) {
      setFeedback({ tone: 'err', text: res.error ?? 'Status change blocked.' });
      return;
    }
    setFeedback({
      tone: 'ok',
      text: `${member.memberId} account status updated to ${nextStatus}.`,
    });
  };

  const handleExportCsv = () => {
    const csv = buildMemberDirectoryCsv(filteredMembers);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aja-member-directory-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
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

      {/* Action & Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-[var(--aja-text-subtle)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search member, ID, city..."
              className="w-56 rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] py-1.5 pr-3 pl-8 text-xs text-[var(--aja-text)] focus:border-[var(--aja-accent)] focus:outline-none"
            />
          </div>
          <select
            aria-label="Filter directory by KYC status"
            value={kycFilter}
            onChange={(e) => setKycFilter(e.target.value as 'ALL' | Member['kycStatus'])}
            className="rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs text-[var(--aja-text)]"
          >
            <option value="ALL">All KYC ({visibleMembers.length})</option>
            <option value="VERIFIED">Verified</option>
            <option value="PENDING">Pending Review</option>
            <option value="REJECTED">Rejected</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {capabilities.canExportDirectoryCsv && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--aja-border-strong)] px-3 py-1.5 text-xs font-medium text-[var(--aja-text-muted)] hover:border-[var(--aja-accent)] hover:text-[var(--aja-text)]"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          )}
          {capabilities.canOnboardMember && (
            <button
              type="button"
              onClick={() => setShowOnboard((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--aja-accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--aja-accent-fg)]"
            >
              <UserPlus className="h-3.5 w-3.5" />
              {showOnboard ? 'Close Onboarding' : `Onboard Member (${nextMemberIdPreview})`}
            </button>
          )}
        </div>
      </div>

      {/* Onboarding Form */}
      {showOnboard && capabilities.canOnboardMember && (
        <form
          onSubmit={handleOnboard}
          className="space-y-4 rounded-lg border border-[var(--aja-accent)]/40 bg-[var(--aja-surface)] p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[var(--aja-text)]">
              Validated Member Onboarding · Next ID:{' '}
              <span className="font-mono text-[var(--aja-accent)]">{nextMemberIdPreview}</span>
            </h3>
            <span className="font-mono text-[11px] text-[var(--aja-text-subtle)]">
              Unique Mobile/Email · Active Sponsor · Initial KYC = PENDING
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Full Name *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Srinivas Rao K."
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Email *</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="member@ajarealestate.in"
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">
                10-Digit Mobile *
              </label>
              <input
                type="tel"
                required
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="9848011999"
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 font-mono text-xs text-[var(--aja-text)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">City *</label>
              <input
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Starting Cadre</label>
              <select
                value={rank}
                onChange={(e) => setRank(e.target.value as CadreRank)}
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 font-mono text-xs text-[var(--aja-text)]"
              >
                {CADRE_RANK_ORDER.filter((r) => r !== 'CC').map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">
                Sponsor (Active)
              </label>
              <select
                value={sponsorId}
                onChange={(e) => setSponsorId(e.target.value)}
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
              >
                {activeSponsors.map((s) => (
                  <option key={s.memberId} value={s.memberId}>
                    {s.name} ({s.memberId} · {s.rank})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">
                Masked Bank Account
              </label>
              <input
                type="text"
                value={bankMasked}
                onChange={(e) => setBankMasked(e.target.value)}
                placeholder="HDFC •••• 4321"
                className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 font-mono text-xs text-[var(--aja-text)]"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                className="w-full rounded-md bg-[var(--aja-accent)] py-2 text-xs font-semibold text-[var(--aja-accent-fg)]"
              >
                Register Member
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Member Directory Table */}
      <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)]">
        <div className="flex items-center justify-between border-b border-[var(--aja-border)] px-5 py-3.5">
          <h3 className="text-sm font-semibold text-[var(--aja-text)]">
            Agent & Member Directory ({filteredMembers.length})
          </h3>
          <span className="font-mono text-[11px] text-[var(--aja-text-subtle)]">
            Ledger-Derived Wallets · Anti-Self-KYC Guard
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--aja-border)] font-mono text-[10px] uppercase text-[var(--aja-text-subtle)]">
              <tr>
                <th className="px-4 py-2.5">Member</th>
                <th className="px-4 py-2.5">Cadre & Sponsor</th>
                <th className="px-4 py-2.5">KYC & Account</th>
                <th className="px-4 py-2.5 text-right">Ledger Wallet (Avail)</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aja-border)]">
              {filteredMembers.map((m) => {
                const derivedWallet = walletRupeesByMemberId[m.memberId];
                const avail = derivedWallet ? derivedWallet.availableRupees : m.walletAvailable;
                const isSelf = m.memberId === activeMemberId;
                return (
                  <tr key={m.memberId}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[var(--aja-text)]">{m.name}</p>
                      <p className="font-mono text-[11px] text-[var(--aja-text-subtle)]">
                        {m.memberId} · {m.city} · {m.mobile}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono">
                      <p className="font-semibold text-[var(--aja-accent)]">{m.rank}</p>
                      <p className="text-[11px] text-[var(--aja-text-muted)]">
                        Sponsor: {m.parentMemberId ?? 'ROOT'}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p
                        className={`font-mono text-[11px] font-semibold ${
                          m.kycStatus === 'VERIFIED'
                            ? 'text-emerald-500'
                            : m.kycStatus === 'REJECTED'
                            ? 'text-rose-500'
                            : 'text-amber-500'
                        }`}
                      >
                        KYC {m.kycStatus}
                      </p>
                      <p className="font-mono text-[11px] text-[var(--aja-text-subtle)]">
                        {m.accountStatus} · {m.bankMasked}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      <p className="font-semibold text-[var(--aja-text)]">{formatINR(avail)}</p>
                      <p className="text-[10px] text-[var(--aja-text-subtle)]">
                        Plots: {m.directPlotsSold}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        {capabilities.canReviewKyc && !isSelf && m.kycStatus !== 'VERIFIED' && (
                          <>
                            <input
                              type="text"
                              value={remarksByMember[m.memberId] ?? ''}
                              onChange={(e) =>
                                setRemarksByMember((prev) => ({
                                  ...prev,
                                  [m.memberId]: e.target.value,
                                }))
                              }
                              placeholder="KYC note"
                              className="w-28 rounded border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2 py-1 text-[11px] text-[var(--aja-text)]"
                            />
                            <button
                              type="button"
                              onClick={() => handleKycDecision(m.memberId, 'VERIFIED')}
                              className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-emerald-700"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              Verify
                            </button>
                            <button
                              type="button"
                              onClick={() => handleKycDecision(m.memberId, 'REJECTED')}
                              className="inline-flex items-center gap-1 rounded border border-rose-500/40 px-2 py-1 text-[11px] text-rose-400 hover:bg-rose-500/10"
                            >
                              <XCircle className="h-3 w-3" />
                              Reject
                            </button>
                          </>
                        )}
                        {capabilities.canToggleAccountStatus && !isSelf && m.rank !== 'CC' && (
                          <button
                            type="button"
                            onClick={() => handleStatusToggle(m)}
                            className="rounded border border-[var(--aja-border-strong)] px-2 py-1 text-[11px] text-[var(--aja-text-muted)] hover:border-[var(--aja-accent)] hover:text-[var(--aja-text)]"
                          >
                            {m.accountStatus === 'ACTIVE' ? 'Suspend' : 'Activate'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setPrintDoc({
                              type: 'COMMISSION_STATEMENT',
                              member: m,
                              entries: commissions.filter((c) => c.recipientMemberId === m.memberId),
                            })
                          }
                          className="inline-flex items-center gap-1 rounded border border-[var(--aja-border-strong)] px-2 py-1 text-[11px] text-[var(--aja-text-muted)] hover:border-[var(--aja-accent)] hover:text-[var(--aja-text)]"
                          title="Print member commission statement"
                        >
                          <Printer className="h-3 w-3" />
                          Statement
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent KYC Review Trail */}
      {kycReviews.length > 0 && (
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--aja-text-subtle)]">
            Recent KYC Verification Decisions ({kycReviews.length})
          </h4>
          <ul className="mt-2.5 divide-y divide-[var(--aja-border)] text-xs">
            {kycReviews.slice(0, 6).map((rev) => (
              <li key={rev.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <span className="font-mono font-semibold text-[var(--aja-accent)]">
                    {rev.reviewId}
                  </span>{' '}
                  · {rev.memberName} ({rev.memberId}): {rev.previousStatus} → {rev.newStatus}
                </span>
                <span className="text-[11px] text-[var(--aja-text-subtle)]">
                  By {rev.reviewerName} ({rev.reviewerRole})
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {printDoc && <DocumentPrintModal doc={printDoc} onClose={() => setPrintDoc(null)} />}
    </div>
  );
}
