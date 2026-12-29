import React, { useMemo, useState } from 'react';
import { Bot, ShieldAlert, Lock } from 'lucide-react';
import { useReadinessStore } from '../../../context/ReadinessContext';
import { redactPiiForAiPrompt } from '../../../lib/readiness/securityVerificationService';

export const AiRoadmapGuardrailsPanel: React.FC = () => {
  const { aiRoadmap, aiGatewayStatus } = useReadinessStore();
  const [sampleText, setSampleText] = useState(
    'Customer Ravi Kumar (ravi.kumar@example.in, +91 9848012345) submitted PAN ABCDE1234F and Aadhaar 4512 8890 1234 for Plot A-101.'
  );

  const redaction = useMemo(() => redactPiiForAiPrompt(sampleText), [sampleText]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-4">
          <div className="text-xs uppercase tracking-wider text-[var(--aja-text-muted)]">
            AI Gateway Adapter
          </div>
          <div className="mt-2 font-mono text-sm font-semibold text-amber-600 dark:text-amber-400">
            {aiGatewayStatus.status}
          </div>
          <p className="mt-1 text-xs text-[var(--aja-text-secondary)]">
            Provider: {aiGatewayStatus.provider}. Zero simulated LLM outputs.
          </p>
        </div>

        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-4">
          <div className="text-xs uppercase tracking-wider text-[var(--aja-text-muted)]">
            Financial Write Authority
          </div>
          <div className="mt-2 font-mono text-sm font-semibold text-emerald-600 dark:text-emerald-400">
            {aiGatewayStatus.financialAuthority}
          </div>
          <p className="mt-1 text-xs text-[var(--aja-text-secondary)]">
            Commissions, payouts, bookings &amp; receipts remain 100% deterministic.
          </p>
        </div>

        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-4">
          <div className="text-xs uppercase tracking-wider text-[var(--aja-text-muted)]">
            Server-Only Credentials Required
          </div>
          <div className="mt-2 font-mono text-xs font-semibold text-[var(--aja-text-primary)]">
            {aiGatewayStatus.requiredServerEnv.join(' · ')}
          </div>
          <p className="mt-1 text-xs text-[var(--aja-text-secondary)]">
            Never stored or accessed in Vite client bundles.
          </p>
        </div>
      </div>

      <section className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)]">
        <div className="border-b border-[var(--aja-border)] px-5 py-3.5">
          <h4 className="flex items-center gap-2 text-sm font-semibold text-[var(--aja-text-primary)]">
            <Bot className="h-4 w-4 text-[var(--aja-accent)]" />
            Isolated Read-Only AI Advisory Roadmap &amp; Guardrail Matrix (12.4)
          </h4>
          <p className="mt-0.5 text-xs text-[var(--aja-text-secondary)]">{aiGatewayStatus.detail}</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--aja-border)] bg-[var(--aja-surface-subtle)] uppercase text-[var(--aja-text-muted)]">
                <th className="px-4 py-2.5">Phase</th>
                <th className="px-4 py-2.5">Advisory Capability</th>
                <th className="px-4 py-2.5">Permitted Read-Only Scope</th>
                <th className="px-4 py-2.5">Hard Prohibition</th>
                <th className="px-4 py-2.5 text-right">Financial Access</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aja-border)]">
              {aiRoadmap.map((item) => (
                <tr key={item.id}>
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] text-[var(--aja-text-secondary)]">
                    {item.phase}
                  </td>
                  <td className="px-4 py-2.5 font-medium text-[var(--aja-text-primary)]">
                    {item.title}
                  </td>
                  <td className="px-4 py-2.5 text-[var(--aja-text-secondary)]">
                    {item.permittedScope}
                  </td>
                  <td className="px-4 py-2.5 text-[var(--aja-text-secondary)]">
                    {item.strictProhibition}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                    DENIED (false)
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface-card)] p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--aja-text-primary)]">
          <Lock className="h-4 w-4 text-[var(--aja-accent)]" />
          Live PII Redaction Pre-Filter Verification
        </div>
        <p className="mt-1 text-xs text-[var(--aja-text-secondary)]">
          Every future prompt routed to an external AI proxy must pass this deterministic scrubber
          to mask emails, Indian mobile numbers, PAN, and Aadhaar identifiers.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-[var(--aja-text-secondary)]">
              Sample Unsanitized Input
            </label>
            <textarea
              rows={3}
              value={sampleText}
              onChange={(e) => setSampleText(e.target.value)}
              className="mt-1 w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg-primary)] p-2.5 font-mono text-xs text-[var(--aja-text-primary)]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--aja-text-secondary)]">
              Redacted Output Sent to AI Proxy
            </label>
            <div className="mt-1 min-h-[76px] rounded-md border border-[var(--aja-border)] bg-[var(--aja-surface-subtle)] p-2.5 font-mono text-xs text-[var(--aja-text-primary)]">
              {redaction.redactedText}
            </div>
            <div className="mt-2 flex flex-wrap gap-3 font-mono text-[11px] text-[var(--aja-text-muted)]">
              <span>Emails masked: {redaction.redactionsApplied.emails}</span>
              <span>Mobiles masked: {redaction.redactionsApplied.mobiles}</span>
              <span>PAN masked: {redaction.redactionsApplied.panNumbers}</span>
              <span>Aadhaar masked: {redaction.redactionsApplied.aadhaarNumbers}</span>
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Human-in-the-loop invariant: AI outputs are advisory drafts only and can never alter
            bookings, verified receipts, differential commissions, or wallet payouts.
          </span>
        </div>
      </section>
    </div>
  );
};
