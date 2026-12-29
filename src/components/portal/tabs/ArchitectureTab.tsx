import { useMemo, useState } from 'react';
import {
  ArrowDown,
  CheckCircle2,
  Database,
  Download,
  FileJson,
  Lock,
  Network,
  Printer,
  Server,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  CHAPTER_2_META,
  CHAPTER_2_SUBMODULES,
  DATA_OWNERSHIP_MAP,
  DEC04_COMPARISON_MATRIX,
  PERFORMANCE_STRATEGIES,
  RBAC_MATRIX,
  SECURITY_CONTROLS,
} from '../../../data/chapter2Architecture';
import { API_DESIGN_CONVENTIONS, API_DOMAINS, API_V1_ENDPOINTS, ExecutionBoundary } from '../../../lib/apiContract';
import { getSafeClientConfigReport } from '../../../lib/configValidation';
import { getRuntimeFirebaseConfig } from '../../../lib/firebaseConfig';
import { exportToCsv, exportToJson } from '../../../lib/exportUtils';

const CORE_FLOW_LAYERS = [
  {
    title: 'React Frontend (Vite + TypeScript + Tailwind v4)',
    detail: 'Public Luxury Site, Three.js 3D Masterplan, Executive & Member Portal, Print Statements',
    accent: 'border-[#C9A45C]/50 bg-[#C9A45C]/10',
  },
  {
    title: 'Application / API Layer (/api/v1/* Contracts)',
    detail: 'Typed DTOs, Idempotency-Key envelopes, Firestore SDK sync adapter (trusted server layer planned post-Starter Tier)',
    accent: 'border-white/15 bg-[#0B0E12]',
  },
  {
    title: 'Authentication & Authorization',
    detail: 'Firebase Auth (Google Sign-In), /admins/{uid} marker registry, 5-role RBAC matrix, record-level ownerId rules',
    accent: 'border-white/15 bg-[#0B0E12]',
  },
  {
    title: 'Deterministic Business Services',
    detail: 'Commission engine (5 rates, CC 0%, missing-cadre rollup), promotion eligibility, EMI math, CSV/print exports',
    accent: 'border-[#1E7E5A]/50 bg-[#1E7E5A]/10',
  },
  {
    title: 'Firebase Firestore (Single Authoritative DB — DEC-04)',
    detail: 'ACID transactions, owner-scoped workspaces, immutable auditLogs, terminal locks on verified financial records',
    accent: 'border-[#C9A45C]/60 bg-[#C9A45C]/15',
  },
  {
    title: 'Cloud Storage & External Services',
    detail: 'KYC/PDF document storage, Payment Gateway (Razorpay/UPI), Email/SMS/WhatsApp adapters (env-injected keys)',
    accent: 'border-white/15 bg-[#0B0E12]',
  },
];

const AI_FLOW_LAYERS = [
  {
    title: 'Application / API Layer',
    detail: 'Authenticated read-only advisory request (/api/v1/ai/query)',
  },
  {
    title: 'AI Gateway (Server-Side Proxy)',
    detail: 'Rate limits, PII redaction, server-only GEMINI_API_KEY, strict policy firewall',
  },
  {
    title: 'AI Orchestration (Advisory Only)',
    detail: 'Drafts explanations & insights. ZERO write access to payments, commissions, wallets, or approvals.',
  },
];

export function ArchitectureTab() {
  const [domainFilter, setDomainFilter] = useState<string>('ALL');
  const [boundaryFilter, setBoundaryFilter] = useState<'ALL' | ExecutionBoundary>('ALL');

  const filteredEndpoints = useMemo(() => {
    return API_V1_ENDPOINTS.filter((ep) => {
      if (domainFilter !== 'ALL' && ep.domain !== domainFilter) return false;
      if (boundaryFilter !== 'ALL' && ep.boundary !== boundaryFilter) return false;
      return true;
    });
  }, [domainFilter, boundaryFilter]);

  const boundaryCounts = useMemo(() => {
    return {
      direct: API_V1_ENDPOINTS.filter((e) => e.boundary === 'DIRECT_FIRESTORE_SAFE').length,
      backend: API_V1_ENDPOINTS.filter((e) => e.boundary === 'BACKEND_REQUIRED').length,
      hybrid: API_V1_ENDPOINTS.filter((e) => e.boundary === 'HYBRID_READ_SERVER_WRITE').length,
    };
  }, []);

  const configReport = useMemo(() => getSafeClientConfigReport(getRuntimeFirebaseConfig()), []);

  const handleExportCsv = () => {
    exportToCsv(
      'aja-chapter2-api-contracts.csv',
      ['ID', 'Domain', 'Method', 'Path', 'Boundary', 'Roles', 'Idempotent', 'Audit Log', 'Summary'],
      API_V1_ENDPOINTS.map((ep) => [
        ep.id,
        ep.domain,
        ep.method,
        ep.path,
        ep.boundary,
        ep.allowedRoles.join(' | '),
        ep.idempotent ? 'YES' : 'NO',
        ep.requiresAuditLog ? 'YES' : 'NO',
        ep.summary,
      ])
    );
  };

  const handleExportJson = () => {
    exportToJson('aja-chapter2-architecture.json', {
      meta: CHAPTER_2_META,
      submodules: CHAPTER_2_SUBMODULES,
      dec04Comparison: DEC04_COMPARISON_MATRIX,
      apiConventions: API_DESIGN_CONVENTIONS,
      apiEndpoints: API_V1_ENDPOINTS,
      rbacMatrix: RBAC_MATRIX,
      ownershipMap: DATA_OWNERSHIP_MAP,
      securityControls: SECURITY_CONTROLS,
      performanceStrategies: PERFORMANCE_STRATEGIES,
    });
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs text-[#C9A45C]">
            Chapter 02 · {CHAPTER_2_META.phase}
          </p>
          <h1 className="mt-1 font-display text-3xl font-medium text-[#F4F1EA]">
            {CHAPTER_2_META.title}
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-[#A9A69E]">
            {CHAPTER_2_META.summaryNote}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/15 px-3 py-2 text-xs text-[#F4F1EA] hover:border-[#C9A45C] hover:text-[#C9A45C]"
          >
            <Download className="h-3.5 w-3.5" />
            API CSV
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/15 px-3 py-2 text-xs text-[#F4F1EA] hover:border-[#C9A45C] hover:text-[#C9A45C]"
          >
            <FileJson className="h-3.5 w-3.5" />
            Arch JSON
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#C9A45C] px-3.5 py-2 text-xs font-semibold text-[#090B0E] hover:bg-[#D8B772]"
          >
            <Printer className="h-3.5 w-3.5" />
            Print Spec
          </button>
        </div>
      </div>

      {/* DEC-04 Highlight Strip */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <div className="rounded-lg border border-[#C9A45C]/40 bg-[#101318] p-4">
          <p className="font-mono text-[11px] text-[#C9A45C]">DEC-04 RESOLVED</p>
          <p className="mt-1 font-display text-xl text-[#F4F1EA]">Firebase-First</p>
          <p className="mt-1 text-xs text-[#A9A69E]">Single authoritative DB (no MongoDB duplicate)</p>
        </div>
        <div className="rounded-lg border border-white/10 bg-[#101318] p-4 tabular-nums">
          <p className="font-mono text-[11px] text-[#44B688]">DIRECT FIRESTORE SAFE</p>
          <p className="mt-1 font-display text-xl text-[#F4F1EA]">{boundaryCounts.direct} endpoints</p>
          <p className="mt-1 text-xs text-[#A9A69E]">Guarded by audited firestore.rules</p>
        </div>
        <div className="rounded-lg border border-white/10 bg-[#101318] p-4 tabular-nums">
          <p className="font-mono text-[11px] text-[#E5B354]">BACKEND REQUIRED</p>
          <p className="mt-1 font-display text-xl text-[#F4F1EA]">{boundaryCounts.backend} endpoints</p>
          <p className="mt-1 text-xs text-[#A9A69E]">Financial writes, claims, hierarchy &amp; AI proxy</p>
        </div>
        <div className="rounded-lg border border-white/10 bg-[#101318] p-4 tabular-nums">
          <p className="font-mono text-[11px] text-[#A9A69E]">API DOMAINS</p>
          <p className="mt-1 font-display text-xl text-[#F4F1EA]">{API_DOMAINS.length} domains</p>
          <p className="mt-1 text-xs text-[#A9A69E]">{API_V1_ENDPOINTS.length} versioned /api/v1/* specs</p>
        </div>
      </div>

      {/* 2.1 System Architecture Diagrams */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-white/10 bg-[#101318] p-6 lg:col-span-8">
          <div className="flex items-center gap-2">
            <Network className="h-4 w-4 text-[#C9A45C]" />
            <h2 className="font-display text-2xl text-[#F4F1EA]">Core Platform Architecture</h2>
          </div>
          <p className="mt-1 text-xs text-[#A9A69E]">
            Authoritative transactional flow keeping deterministic business math and Firestore security strictly separated from AI.
          </p>
          <div className="mt-5 space-y-2">
            {CORE_FLOW_LAYERS.map((layer, idx) => (
              <div key={layer.title}>
                <div className={`rounded-md border px-4 py-3 ${layer.accent}`}>
                  <p className="text-xs font-semibold text-[#F4F1EA]">{layer.title}</p>
                  <p className="mt-0.5 text-[11px] text-[#D6D2C9]">{layer.detail}</p>
                </div>
                {idx < CORE_FLOW_LAYERS.length - 1 && (
                  <div className="flex justify-center py-0.5 text-[#C9A45C]/70">
                    <ArrowDown className="h-3.5 w-3.5" />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-5 lg:col-span-4">
          <div className="rounded-lg border border-[#C9A45C]/30 bg-[#101318] p-6">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#C9A45C]" />
              <h2 className="font-display text-xl text-[#F4F1EA]">Isolated AI Integration Flow</h2>
            </div>
            <p className="mt-1 text-[11px] text-[#A9A69E]">
              Strictly segregated advisory path — cannot approve payouts or alter ledger state.
            </p>
            <div className="mt-4 space-y-2">
              {AI_FLOW_LAYERS.map((layer, idx) => (
                <div key={layer.title}>
                  <div className="rounded-md border border-white/10 bg-[#0B0E12] px-3.5 py-2.5">
                    <p className="text-xs font-semibold text-[#C9A45C]">{layer.title}</p>
                    <p className="mt-0.5 text-[11px] text-[#A9A69E]">{layer.detail}</p>
                  </div>
                  {idx < AI_FLOW_LAYERS.length - 1 && (
                    <div className="flex justify-center py-0.5 text-[#C9A45C]/60">
                      <ArrowDown className="h-3.5 w-3.5" />
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div className="mt-4 flex items-center gap-2 rounded border border-[#E06C6C]/30 bg-[#E06C6C]/10 px-3 py-2 text-[11px] text-[#F2B8B8]">
              <Lock className="h-3.5 w-3.5 shrink-0" />
              <span>AI financial calculation/approval permanently disabled.</span>
            </div>
          </div>

          <div className="rounded-lg border border-white/10 bg-[#101318] p-5">
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 text-[#C9A45C]" />
              <h3 className="font-display text-lg text-[#F4F1EA]">Starter Tier Honesty Note</h3>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#A9A69E]">
              The active preview uses client-side Firebase SDK with audited <span className="font-mono text-[#D6D2C9]">firestore.rules</span>. Server-side Firebase Admin SDK IAM operations require upgrading project <span className="font-mono text-[#D6D2C9]">{CHAPTER_2_META.firebaseProjectId}</span> to a user-owned GCP project. No fake Express endpoints are deployed.
            </p>
          </div>
        </div>
      </div>

      {/* Submodules 2.1 – 2.9 Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {CHAPTER_2_SUBMODULES.map((sub) => (
          <div key={sub.code} className="rounded-lg border border-white/10 bg-[#101318] p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs font-semibold text-[#C9A45C]">
                Submodule {sub.code}
              </span>
              <span className="font-mono text-[10px] text-[#44B688]">{sub.status}</span>
            </div>
            <h2 className="mt-2 font-display text-xl text-[#F4F1EA]">{sub.title}</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#A9A69E]">{sub.summary}</p>
            <ul className="mt-3 space-y-1.5 border-t border-white/6 pt-3 text-[11px] text-[#D6D2C9]">
              {sub.keyPoints.map((pt) => (
                <li key={pt} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#C9A45C]" />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 border-t border-white/6 pt-2 font-mono text-[10px] text-[#6D737D]">
              Deliverable: {sub.deliverable}
            </p>
          </div>
        ))}
      </div>

      {/* DEC-04 Comparison Matrix */}
      <div className="overflow-x-auto rounded-lg border border-white/10 bg-[#101318]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-[#C9A45C]" />
            <h2 className="font-display text-2xl text-[#F4F1EA]">
              DEC-04 Resolution: Database Consolidation Matrix
            </h2>
          </div>
          <span className="font-mono text-xs text-[#44B688]">Selected: Firebase Firestore (Firebase-First)</span>
        </div>
        <table className="w-full min-w-[780px] text-left text-xs">
          <thead>
            <tr className="border-b border-white/10 text-[#A9A69E]">
              <th className="px-4 py-3">Criterion</th>
              <th className="px-4 py-3 text-[#C9A45C]">Firebase Firestore (Chosen)</th>
              <th className="px-4 py-3">MongoDB Atlas</th>
              <th className="px-4 py-3">Hybrid Dual-DB</th>
              <th className="px-4 py-3 text-right">Advantage</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/6">
            {DEC04_COMPARISON_MATRIX.map((row) => (
              <tr key={row.criterion} className="hover:bg-white/[0.02]">
                <td className="px-4 py-3 font-medium text-[#F4F1EA]">{row.criterion}</td>
                <td className="px-4 py-3 text-[#D6D2C9]">{row.firebaseFirestore}</td>
                <td className="px-4 py-3 text-[#A9A69E]">{row.mongoDbAtlas}</td>
                <td className="px-4 py-3 text-[#A9A69E]">{row.hybridDualDb}</td>
                <td className="px-4 py-3 text-right font-mono text-[11px] text-[#44B688]">
                  {row.winner}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* API v1 Contract Table */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl text-[#F4F1EA]">
              Versioned API Contract Spec (/api/v1/*)
            </h2>
            <p className="mt-1 text-xs text-[#A9A69E]">
              {API_DESIGN_CONVENTIONS.idempotencyHeader}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={domainFilter}
              onChange={(e) => setDomainFilter(e.target.value)}
              className="rounded-md border border-white/12 bg-[#101318] px-3 py-1.5 text-xs text-[#F4F1EA] focus:border-[#C9A45C] focus:outline-none"
            >
              <option value="ALL">All 13 Domains</option>
              {API_DOMAINS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <select
              value={boundaryFilter}
              onChange={(e) => setBoundaryFilter(e.target.value as 'ALL' | ExecutionBoundary)}
              className="rounded-md border border-white/12 bg-[#101318] px-3 py-1.5 text-xs text-[#F4F1EA] focus:border-[#C9A45C] focus:outline-none"
            >
              <option value="ALL">All Execution Boundaries</option>
              <option value="DIRECT_FIRESTORE_SAFE">Direct Firestore Safe</option>
              <option value="HYBRID_READ_SERVER_WRITE">Hybrid Read / Server Write</option>
              <option value="BACKEND_REQUIRED">Backend Required</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg border border-white/10 bg-[#101318]">
          <table className="w-full min-w-[860px] text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-[#A9A69E]">
                <th className="px-4 py-3">Endpoint</th>
                <th className="px-4 py-3">Domain</th>
                <th className="px-4 py-3">Boundary</th>
                <th className="px-4 py-3">Summary</th>
                <th className="px-4 py-3">Audit</th>
                <th className="px-4 py-3 text-right">Idempotent</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {filteredEndpoints.map((ep) => (
                <tr key={ep.id} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3 font-mono text-[11px] whitespace-nowrap">
                    <span className="mr-2 font-semibold text-[#C9A45C]">{ep.method}</span>
                    <span className="text-[#F4F1EA]">{ep.path}</span>
                  </td>
                  <td className="px-4 py-3 text-[#D6D2C9]">{ep.domain}</td>
                  <td
                    className={`px-4 py-3 font-mono text-[10px] whitespace-nowrap ${
                      ep.boundary === 'DIRECT_FIRESTORE_SAFE'
                        ? 'text-[#44B688]'
                        : ep.boundary === 'BACKEND_REQUIRED'
                          ? 'text-[#E5B354]'
                          : 'text-[#C9A45C]'
                    }`}
                  >
                    {ep.boundary}
                  </td>
                  <td className="px-4 py-3 text-[#A9A69E]">{ep.summary}</td>
                  <td className="px-4 py-3 font-mono text-[11px] text-[#D6D2C9]">
                    {ep.requiresAuditLog ? 'REQUIRED' : '—'}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-[11px] text-[#D6D2C9]">
                    {ep.idempotent ? 'YES' : 'NO'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* RBAC Matrix */}
      <div className="overflow-x-auto rounded-lg border border-white/10 bg-[#101318]">
        <div className="flex items-center gap-2 border-b border-white/10 px-5 py-4">
          <ShieldCheck className="h-4 w-4 text-[#C9A45C]" />
          <h2 className="font-display text-2xl text-[#F4F1EA]">Role-Based Access Control (RBAC) Matrix</h2>
        </div>
        <table className="w-full min-w-[880px] text-left text-xs">
          <thead>
            <tr className="border-b border-white/10 text-[#A9A69E]">
              <th className="px-4 py-3">Capability</th>
              <th className="px-4 py-3">Chairman</th>
              <th className="px-4 py-3">Sr. Mgmt</th>
              <th className="px-4 py-3">Manager</th>
              <th className="px-4 py-3">Agent</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Hard Prohibition</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/6">
            {RBAC_MATRIX.map((row) => (
              <tr key={row.capability} className="hover:bg-white/[0.02]">
                <td className="px-4 py-3 font-medium text-[#F4F1EA]">{row.capability}</td>
                <td className="px-4 py-3 text-[#C9A45C]">{row.CHAIRMAN}</td>
                <td className="px-4 py-3 text-[#D6D2C9]">{row.SENIOR_MANAGEMENT}</td>
                <td className="px-4 py-3 text-[#A9A69E]">{row.MANAGER}</td>
                <td className="px-4 py-3 text-[#A9A69E]">{row.AGENT}</td>
                <td className="px-4 py-3 text-[#A9A69E]">{row.CUSTOMER}</td>
                <td className="px-4 py-3 text-[11px] text-[#E5B354]">{row.forbiddenNote}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Data Ownership Map */}
      <div className="overflow-x-auto rounded-lg border border-white/10 bg-[#101318]">
        <div className="border-b border-white/10 px-5 py-4">
          <h2 className="font-display text-2xl text-[#F4F1EA]">Data Ownership &amp; Retention Map</h2>
        </div>
        <table className="w-full min-w-[820px] text-left text-xs">
          <thead>
            <tr className="border-b border-white/10 text-[#A9A69E]">
              <th className="px-4 py-3">Entity</th>
              <th className="px-4 py-3">Parent / Owner</th>
              <th className="px-4 py-3">Firestore Path</th>
              <th className="px-4 py-3">ID Strategy</th>
              <th className="px-4 py-3">Deletion / Retention</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/6">
            {DATA_OWNERSHIP_MAP.map((ent) => (
              <tr key={ent.entity} className="hover:bg-white/[0.02]">
                <td className="px-4 py-2.5 font-medium text-[#F4F1EA]">{ent.entity}</td>
                <td className="px-4 py-2.5 text-[#D6D2C9]">{ent.parentOwner}</td>
                <td className="px-4 py-2.5 font-mono text-[11px] text-[#C9A45C]">{ent.firestorePath}</td>
                <td className="px-4 py-2.5 font-mono text-[11px] text-[#A9A69E]">{ent.idStrategy}</td>
                <td className="px-4 py-2.5 text-[#A9A69E]">{ent.deletionPolicy}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Security & Performance Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-white/10 bg-[#101318] p-6">
          <h2 className="font-display text-2xl text-[#F4F1EA]">Security Controls</h2>
          <div className="mt-4 space-y-2.5">
            {SECURITY_CONTROLS.map((ctrl) => (
              <div key={ctrl.id} className="flex items-start gap-3 rounded-md border border-white/8 bg-[#0B0E12] p-3">
                <CheckCircle2
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    ctrl.implementationState === 'ACTIVE' ? 'text-[#44B688]' : 'text-[#C9A45C]'
                  }`}
                />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#F4F1EA]">
                    <span className="mr-1.5 font-mono text-[#C9A45C]">{ctrl.id}</span>
                    {ctrl.control}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#A9A69E]">
                    {ctrl.implementationState === 'ACTIVE' ? 'Active' : 'Planned (Ch. 3+)'} · {ctrl.verificationNote}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-white/10 bg-[#101318] p-6">
          <h2 className="font-display text-2xl text-[#F4F1EA]">Performance &amp; Safe Caching</h2>
          <div className="mt-4 space-y-3">
            {PERFORMANCE_STRATEGIES.map((ps) => (
              <div key={ps.area} className="rounded-md border border-white/8 bg-[#0B0E12] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#F4F1EA]">{ps.area}</p>
                  <span className="font-mono text-[10px] text-[#44B688]">{ps.target}</span>
                </div>
                <p className="mt-1 text-[11px] text-[#D6D2C9]">{ps.strategy}</p>
                <p className="mt-1 text-[11px] text-[#E5B354]">Cache rule: {ps.safeCachingPolicy}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Read-Only Configuration Validation & Readiness */}
      <div className="overflow-x-auto rounded-lg border border-white/10 bg-[#101318]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
          <div>
            <h2 className="font-display text-2xl text-[#F4F1EA]">
              Configuration Validation &amp; Missing-Variable Readiness
            </h2>
            <p className="mt-1 text-xs text-[#A9A69E]">
              Non-blocking validation using placeholder-safe rules. Secret values are never printed or requested in the browser UI.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] tabular-nums">
            <span className={configReport.firebaseStatus.valid ? 'text-[#44B688]' : 'text-[#E5B354]'}>
              Firebase Config: {configReport.firebaseStatus.valid ? 'VALID' : 'INCOMPLETE'}
            </span>
            <span className="text-[#44B688]">
              Configured: {configReport.envReport.configuredCount}
            </span>
            <span className="text-[#C9A45C]">
              Placeholder: {configReport.envReport.placeholderCount}
            </span>
            <span className="text-[#A9A69E]">
              Deferred/Missing: {configReport.envReport.missingCount}
            </span>
          </div>
        </div>
        <table className="w-full min-w-[820px] text-left text-xs">
          <thead>
            <tr className="border-b border-white/10 text-[#A9A69E]">
              <th className="px-4 py-3">Variable</th>
              <th className="px-4 py-3">Scope</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Actionable Guidance</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/6">
            {configReport.envReport.items.map((item) => (
              <tr key={item.key} className="hover:bg-white/[0.02]">
                <td className="px-4 py-2.5 font-mono text-[11px] font-semibold text-[#F4F1EA]">
                  {item.key}
                </td>
                <td className="px-4 py-2.5 font-mono text-[10px] text-[#A9A69E]">{item.scope}</td>
                <td
                  className={`px-4 py-2.5 font-mono text-[10px] whitespace-nowrap ${
                    item.status === 'CONFIGURED'
                      ? 'text-[#44B688]'
                      : item.status === 'PLACEHOLDER'
                        ? 'text-[#C9A45C]'
                        : 'text-[#E5B354]'
                  }`}
                >
                  {item.status}
                </td>
                <td className="px-4 py-2.5 text-[11px] text-[#A9A69E]">{item.message}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
