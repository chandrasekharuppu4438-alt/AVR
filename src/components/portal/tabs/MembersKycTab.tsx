import React, { useMemo, useState } from 'react';
import { Check, Download, FileText, Search, UserPlus, X } from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { CADRE_ORDER_ASC, formatINR } from '../../../lib/commissionEngine';
import { exportToCsv } from '../../../lib/exportUtils';
import { CadreRank, Member } from '../../../types/aja';
import { DocumentPrintModal, PrintableDocPayload } from '../../shared/DocumentPrintModal';

export function MembersKycTab() {
  const { members, commissions, registerMember, updateMemberKyc } = useAjaStore();
  const [query, setQuery] = useState('');
  const [kycFilter, setKycFilter] = useState<'ALL' | Member['kycStatus']>('ALL');
  const [showAdd, setShowAdd] = useState(false);
  const [printDoc, setPrintDoc] = useState<PrintableDocPayload | null>(null);

  // Onboarding form
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [city, setCity] = useState('Vijayawada');
  const [rank, setRank] = useState<CadreRank>('MM');
  const [sponsorId, setSponsorId] = useState('AJA000006');
  const [bankMasked, setBankMasked] = useState('XXXX-XXXX-4412');

  const filtered = useMemo(() => {
    return members.filter((m) => {
      if (kycFilter !== 'ALL' && m.kycStatus !== kycFilter) return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        return (
          m.name.toLowerCase().includes(q) ||
          m.memberId.toLowerCase().includes(q) ||
          m.city.toLowerCase().includes(q) ||
          m.rank.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [members, query, kycFilter]);

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !mobile.trim()) return;
    registerMember({ name, email, mobile, city, rank, sponsorId, bankMasked });
    setName('');
    setEmail('');
    setMobile('');
    setShowAdd(false);
  };

  const handleExport = () => {
    exportToCsv(
      'aja-members-kyc.csv',
      ['Member ID', 'Name', 'Rank', 'Sponsor ID', 'City', 'Mobile', 'KYC Status', 'Plots Sold', 'Available Wallet'],
      members.map((m) => [
        m.memberId,
        m.name,
        m.rank,
        m.sponsorId ?? 'ROOT',
        m.city,
        m.mobile,
        m.kycStatus,
        m.directPlotsSold,
        m.walletAvailable,
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-medium text-[#F4F1EA]">
            Members &amp; KYC Onboarding
          </h1>
          <p className="mt-1 text-sm text-[#A9A69E]">
            Register advisors with unique AJA Member IDs, assign sponsor chains, review KYC status, and generate commission statements.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 rounded-md border border-white/15 px-3.5 py-2 text-xs font-medium text-[#F4F1EA] hover:border-[#C9A45C] hover:text-[#C9A45C] whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-2 rounded-md bg-[#C9A45C] px-4 py-2 text-xs font-semibold text-[#090B0E] hover:bg-[#D8B772] whitespace-nowrap"
          >
            <UserPlus className="h-3.5 w-3.5" />
            {showAdd ? 'Close Form' : 'Onboard Member'}
          </button>
        </div>
      </div>

      {showAdd && (
        <form
          onSubmit={handleRegister}
          className="grid grid-cols-1 gap-4 rounded-lg border border-[#C9A45C]/30 bg-[#101318] p-5 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div>
            <label className="mb-1 block text-xs text-[#A9A69E]">Full Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Ramesh Naidu"
              className="w-full rounded-md border border-white/12 bg-[#090B0E] px-3 py-2 text-xs text-[#F4F1EA] focus:border-[#C9A45C] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#A9A69E]">Mobile *</label>
            <input
              type="tel"
              required
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              placeholder="+91 98480 11223"
              className="w-full rounded-md border border-white/12 bg-[#090B0E] px-3 py-2 font-mono text-xs text-[#F4F1EA] focus:border-[#C9A45C] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#A9A69E]">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="advisor@ajarealestate.in"
              className="w-full rounded-md border border-white/12 bg-[#090B0E] px-3 py-2 text-xs text-[#F4F1EA] focus:border-[#C9A45C] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#A9A69E]">City</label>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full rounded-md border border-white/12 bg-[#090B0E] px-3 py-2 text-xs text-[#F4F1EA] focus:border-[#C9A45C] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#A9A69E]">Initial Cadre</label>
            <select
              value={rank}
              onChange={(e) => setRank(e.target.value as CadreRank)}
              className="w-full rounded-md border border-white/12 bg-[#090B0E] px-3 py-2 text-xs text-[#F4F1EA] focus:border-[#C9A45C] focus:outline-none"
            >
              {CADRE_ORDER_ASC.filter((r) => r !== 'CC').map((r) => (
                <option key={r} value={r}>
                  {r === 'SRED' ? 'Sr ED' : r}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#A9A69E]">Sponsor ID</label>
            <select
              value={sponsorId}
              onChange={(e) => setSponsorId(e.target.value)}
              className="w-full rounded-md border border-white/12 bg-[#090B0E] px-3 py-2 font-mono text-xs text-[#F4F1EA] focus:border-[#C9A45C] focus:outline-none"
            >
              {members.map((m) => (
                <option key={m.memberId} value={m.memberId}>
                  {m.memberId} — {m.name} ({m.rank === 'SRED' ? 'Sr ED' : m.rank})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[#A9A69E]">Masked Bank Account</label>
            <input
              type="text"
              value={bankMasked}
              onChange={(e) => setBankMasked(e.target.value)}
              className="w-full rounded-md border border-white/12 bg-[#090B0E] px-3 py-2 font-mono text-xs text-[#F4F1EA] focus:border-[#C9A45C] focus:outline-none"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              className="w-full rounded-md bg-[#C9A45C] py-2 text-xs font-semibold text-[#090B0E] hover:bg-[#D8B772]"
            >
              Create Member Profile
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6D737D]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search member ID, name, city, or cadre..."
            className="w-full rounded-md border border-white/12 bg-[#101318] py-2 pr-3 pl-9 text-sm text-[#F4F1EA] placeholder:text-[#6D737D] focus:border-[#C9A45C] focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-1 rounded-md border border-white/10 bg-[#101318] p-1">
          {(['ALL', 'VERIFIED', 'PENDING', 'REJECTED'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setKycFilter(st)}
              className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                kycFilter === st
                  ? 'bg-[#C9A45C] text-[#090B0E]'
                  : 'text-[#A9A69E] hover:text-[#F4F1EA]'
              }`}
            >
              {st === 'ALL' ? 'All' : st.charAt(0) + st.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-white/10 bg-[#101318]">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead>
            <tr className="border-b border-white/10 text-xs text-[#A9A69E]">
              <th className="px-4 py-3">Member ID</th>
              <th className="px-4 py-3">Advisor</th>
              <th className="px-4 py-3">Cadre</th>
              <th className="px-4 py-3">Sponsor</th>
              <th className="px-4 py-3">Bank (Masked)</th>
              <th className="px-4 py-3 text-right">Wallet</th>
              <th className="px-4 py-3">KYC</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/6">
            {filtered.map((m) => {
              const memberComms = commissions.filter((c) => c.recipientMemberId === m.memberId);
              return (
                <tr key={m.id} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3 font-mono text-xs text-[#C9A45C]">{m.memberId}</td>
                  <td className="px-4 py-3">
                    <p className="text-xs font-medium text-[#F4F1EA]">{m.name}</p>
                    <p className="text-[11px] text-[#A9A69E]">{m.city}</p>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-[#D6D2C9]">
                    {m.rank === 'SRED' ? 'Sr ED' : m.rank}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-[#A9A69E]">
                    {m.sponsorId ?? 'ROOT'}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-[#A9A69E]">{m.bankMasked}</td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-[#F4F1EA] tabular-nums">
                    {formatINR(m.walletAvailable)}
                  </td>
                  <td
                    className={`px-4 py-3 font-mono text-xs font-medium ${
                      m.kycStatus === 'VERIFIED'
                        ? 'text-[#44B688]'
                        : m.kycStatus === 'PENDING'
                        ? 'text-[#E5B354]'
                        : 'text-[#E06C6C]'
                    }`}
                  >
                    {m.kycStatus}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {m.kycStatus !== 'VERIFIED' && (
                        <button
                          type="button"
                          onClick={() => updateMemberKyc(m.memberId, 'VERIFIED')}
                          className="inline-flex items-center gap-1 rounded bg-[#1E7E5A] px-2 py-1 text-[11px] font-medium text-white hover:bg-[#25966c]"
                          title="Approve KYC"
                        >
                          <Check className="h-3 w-3" />
                          Verify
                        </button>
                      )}
                      {m.kycStatus === 'PENDING' && (
                        <button
                          type="button"
                          onClick={() => updateMemberKyc(m.memberId, 'REJECTED')}
                          className="rounded border border-[#A63A3A]/60 p-1 text-[#E06C6C] hover:bg-[#A63A3A]/20"
                          title="Reject KYC"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setPrintDoc({
                            type: 'COMMISSION_STATEMENT',
                            member: m,
                            entries: memberComms,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded border border-white/15 px-2 py-1 text-[11px] text-[#D6D2C9] hover:border-[#C9A45C] hover:text-[#C9A45C]"
                      >
                        <FileText className="h-3 w-3" />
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

      {printDoc && (
        <DocumentPrintModal doc={printDoc} onClose={() => setPrintDoc(null)} />
      )}
    </div>
  );
}
