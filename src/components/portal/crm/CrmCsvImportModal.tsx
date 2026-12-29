import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileUp,
  History,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { useCrmStore } from '../../../context/CrmContext';
import {
  parseCsvText,
  previewCustomerCsvImport,
  previewLeadCsvImport,
} from '../../../lib/crm/crmValidation';

interface CrmCsvImportModalProps {
  initialEntityType?: 'CUSTOMER' | 'LEAD';
  onClose: () => void;
}

const CUSTOMER_FIELDS = [
  'fullName',
  'mobile',
  'email',
  'city',
  'district',
  'preferredLanguage',
  'communicationPreference',
] as const;

const LEAD_FIELDS = [
  'customerName',
  'mobile',
  'email',
  'ventureId',
  'budget',
  'crmSource',
  'notes',
] as const;

const SAMPLE_CUSTOMER_CSV =
  'fullName,mobile,email,city,district,preferredLanguage,communicationPreference\nLakshmi Narayana,9848011223,lakshmi.n@example.com,Vijayawada,NTR,Telugu / English,WHATSAPP';

const SAMPLE_LEAD_CSV =
  'customerName,mobile,email,ventureId,budget,crmSource,notes\nSrinivas Rao,9848099887,srinivas.r@example.com,v-amaravati,4200000,CAMPAIGN,Interested in 200 sq yd East-facing plot';

export function CrmCsvImportModal({
  initialEntityType = 'CUSTOMER',
  onClose,
}: CrmCsvImportModalProps) {
  const { ventures } = useAjaStore();
  const { customers, enrichedLeads, importJobs, executeConfirmedCsvImport } = useCrmStore();

  const [entityType, setEntityType] = useState<'CUSTOMER' | 'LEAD'>(initialEntityType);
  const [fileName, setFileName] = useState('manual-import.csv');
  const [rawCsv, setRawCsv] = useState('');
  const [fieldMapping, setFieldMapping] = useState<Record<string, string>>({});
  const [resultMessage, setResultMessage] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const parsedHeaders = useMemo(() => parseCsvText(rawCsv).headers, [rawCsv]);

  const effectiveMapping = useMemo(() => {
    const fields = entityType === 'CUSTOMER' ? CUSTOMER_FIELDS : LEAD_FIELDS;
    const map: Record<string, string> = {};
    for (const f of fields) {
      map[f] =
        fieldMapping[f] ??
        parsedHeaders.find((h) => h.toLowerCase() === f.toLowerCase()) ??
        f;
    }
    return map;
  }, [entityType, fieldMapping, parsedHeaders]);

  const preview = useMemo(() => {
    if (!rawCsv.trim()) return null;
    if (entityType === 'CUSTOMER') {
      return previewCustomerCsvImport(rawCsv, effectiveMapping, customers);
    }
    return previewLeadCsvImport(rawCsv, effectiveMapping, enrichedLeads, ventures[0]?.id ?? 'v-amaravati');
  }, [rawCsv, entityType, effectiveMapping, customers, enrichedLeads, ventures]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRawCsv(reader.result);
        setFieldMapping({});
        setResultMessage(null);
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmImport = () => {
    if (!preview) return;
    const rowsToImport = preview.rows.filter((r) => r.willImport).map((r) => r.mapped);
    if (rowsToImport.length === 0) {
      setResultMessage({
        tone: 'err',
        text: 'Zero valid, non-duplicate rows are eligible for import. Existing records are never auto-overwritten.',
      });
      return;
    }

    const res = executeConfirmedCsvImport({
      entityType,
      fileName,
      fieldMapping: effectiveMapping,
      rowsToImport,
      totalRows: preview.totalRows,
      skippedDuplicateRows: preview.duplicateRows,
      errorRows: preview.errorRows,
    });

    if (!res.ok || !res.data) {
      setResultMessage({ tone: 'err', text: res.error ?? 'CSV import failed.' });
      return;
    }

    setResultMessage({
      tone: 'ok',
      text: `Import job ${res.data.importJobId} completed: ${res.data.importedRows} imported, ${res.data.skippedDuplicateRows} duplicate(s) skipped safely, ${res.data.errorRows} error row(s).`,
    });
    setRawCsv('');
  };

  const targetFields = entityType === 'CUSTOMER' ? CUSTOMER_FIELDS : LEAD_FIELDS;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="CRM CSV Import Preview"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-[var(--aja-border-strong)] bg-[var(--aja-surface)] text-[var(--aja-text)]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--aja-border)] px-5 py-4">
          <div className="flex items-center gap-2">
            <FileUp className="h-4 w-4 text-[var(--aja-accent)]" />
            <div>
              <h3 className="text-sm font-semibold">Authorized CRM CSV Import (Preview & Confirmation)</h3>
              <p className="text-[11px] text-[var(--aja-text-muted)]">
                Validates schema, sanitizes spreadsheet formulas, flags duplicates, and never auto-overwrites existing records.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close CSV import modal"
            className="rounded p-1 text-[var(--aja-text-muted)] hover:text-[var(--aja-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {resultMessage && (
            <div
              className={`rounded-md border px-3.5 py-2.5 text-xs ${
                resultMessage.tone === 'ok'
                  ? 'border-[#1E7E5A]/40 bg-[#1E7E5A]/10 text-[var(--aja-success)]'
                  : 'border-red-500/40 bg-red-500/10 text-red-400'
              }`}
            >
              {resultMessage.text}
            </div>
          )}

          {/* Entity switcher & file upload */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setEntityType('CUSTOMER');
                  setFieldMapping({});
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                  entityType === 'CUSTOMER'
                    ? 'bg-[var(--aja-accent)] text-[var(--aja-accent-fg)]'
                    : 'border border-[var(--aja-border)] bg-[var(--aja-bg)] text-[var(--aja-text-muted)]'
                }`}
              >
                Import Customers
              </button>
              <button
                type="button"
                onClick={() => {
                  setEntityType('LEAD');
                  setFieldMapping({});
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                  entityType === 'LEAD'
                    ? 'bg-[var(--aja-accent)] text-[var(--aja-accent-fg)]'
                    : 'border border-[var(--aja-border)] bg-[var(--aja-bg)] text-[var(--aja-text-muted)]'
                }`}
              >
                Import Leads
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setFileName(entityType === 'CUSTOMER' ? 'sample-customers.csv' : 'sample-leads.csv');
                  setRawCsv(entityType === 'CUSTOMER' ? SAMPLE_CUSTOMER_CSV : SAMPLE_LEAD_CSV);
                  setFieldMapping({});
                  setResultMessage(null);
                }}
                className="rounded-md border border-[var(--aja-border-strong)] px-3 py-1.5 text-xs text-[var(--aja-text-muted)] hover:text-[var(--aja-text)]"
              >
                Load Format Template
              </button>
              <label className="cursor-pointer rounded-md border border-[var(--aja-accent)]/60 px-3 py-1.5 text-xs font-medium text-[var(--aja-accent)] hover:bg-[var(--aja-accent)] hover:text-[var(--aja-accent-fg)]">
                Upload .CSV File
                <input type="file" accept=".csv,text/csv" onChange={handleFileUpload} className="hidden" />
              </label>
            </div>
          </div>

          {/* Paste CSV Textarea */}
          <div>
            <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">
              CSV Content ({fileName})
            </label>
            <textarea
              rows={4}
              value={rawCsv}
              onChange={(e) => setRawCsv(e.target.value)}
              placeholder="Paste CSV with header row or upload a .csv file above..."
              className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] p-3 font-mono text-xs text-[var(--aja-text)]"
            />
          </div>

          {/* Field Mapping */}
          {parsedHeaders.length > 0 && (
            <div className="rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] p-4 space-y-3">
              <p className="font-mono text-[11px] font-semibold text-[var(--aja-accent)] uppercase">
                Step 1 · Field Mapping
              </p>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {targetFields.map((field) => (
                  <div key={field}>
                    <label className="mb-1 block font-mono text-[10px] text-[var(--aja-text-subtle)]">
                      {field}
                    </label>
                    <select
                      value={effectiveMapping[field] ?? ''}
                      onChange={(e) =>
                        setFieldMapping((prev) => ({ ...prev, [field]: e.target.value }))
                      }
                      className="w-full rounded border border-[var(--aja-border-strong)] bg-[var(--aja-surface)] px-2 py-1 text-xs text-[var(--aja-text)]"
                    >
                      <option value="">-- Unmapped --</option>
                      {parsedHeaders.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Live Preview */}
          {preview && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono text-[11px] font-semibold text-[var(--aja-accent)] uppercase">
                  Step 2 · Validation & Duplicate Preview
                </p>
                <div className="flex flex-wrap gap-3 font-mono text-xs tabular-nums">
                  <span>Total: {preview.totalRows}</span>
                  <span className="text-[var(--aja-success)]">Will Import: {preview.validRows}</span>
                  <span className="text-amber-400">Duplicates Skipped: {preview.duplicateRows}</span>
                  <span className="text-red-400">Errors: {preview.errorRows}</span>
                </div>
              </div>

              <div className="overflow-x-auto rounded border border-[var(--aja-border)]">
                <table className="w-full min-w-[640px] text-left text-xs">
                  <thead className="border-b border-[var(--aja-border)] bg-[var(--aja-bg)] font-mono text-[10px] text-[var(--aja-text-subtle)] uppercase">
                    <tr>
                      <th className="px-3 py-2">Row</th>
                      <th className="px-3 py-2">Name</th>
                      <th className="px-3 py-2">Mobile</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2">Diagnostics</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--aja-border)]">
                    {preview.rows.map((r) => (
                      <tr key={r.rowIndex}>
                        <td className="px-3 py-2 font-mono">#{r.rowIndex}</td>
                        <td className="px-3 py-2">
                          {r.mapped.fullName ?? r.mapped.customerName ?? '—'}
                        </td>
                        <td className="px-3 py-2 font-mono">{r.mapped.mobile}</td>
                        <td className="px-3 py-2 font-mono text-[11px]">
                          {r.willImport ? (
                            <span className="inline-flex items-center gap-1 text-[var(--aja-success)]">
                              <CheckCircle2 className="h-3.5 w-3.5" /> Ready
                            </span>
                          ) : r.duplicates.length > 0 ? (
                            <span className="inline-flex items-center gap-1 text-amber-400">
                              <AlertTriangle className="h-3.5 w-3.5" /> Duplicate
                            </span>
                          ) : (
                            <span className="text-red-400">Invalid</span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-[11px] text-[var(--aja-text-muted)]">
                          {r.errors.length > 0 && <span className="text-red-400">{r.errors.join(' ')} </span>}
                          {r.duplicates.length > 0 && (
                            <span className="text-amber-300">
                              Matches {r.duplicates.map((d) => `${d.recordId} (${d.matchedFields.join('/')})`).join(', ')} — skipped.
                            </span>
                          )}
                          {r.willImport && 'Validated & formula-sanitized'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Import Job History */}
          {importJobs.length > 0 && (
            <div className="space-y-2 border-t border-[var(--aja-border)] pt-4">
              <p className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--aja-text-subtle)] uppercase">
                <History className="h-3.5 w-3.5" /> Recent Import Job History ({importJobs.length})
              </p>
              <div className="divide-y divide-[var(--aja-border)] rounded border border-[var(--aja-border)] bg-[var(--aja-bg)] text-xs">
                {importJobs.slice(0, 5).map((job) => (
                  <div key={job.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                    <span className="font-mono">
                      {job.importJobId} · {job.entityType} · {job.fileName}
                    </span>
                    <span className="font-mono text-[11px] text-[var(--aja-text-muted)] tabular-nums">
                      Imported {job.importedRows}/{job.totalRows} · Skipped {job.skippedDuplicateRows} · Errors {job.errorRows}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--aja-border)] px-5 py-3.5">
          <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--aja-text-subtle)]">
            <ShieldCheck className="h-3.5 w-3.5 text-[var(--aja-accent)]" />
            Requires explicit confirmation; audit log recorded on import.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-[var(--aja-border-strong)] px-3.5 py-2 text-xs text-[var(--aja-text-muted)]"
            >
              Close
            </button>
            <button
              type="button"
              disabled={!preview || preview.validRows === 0}
              onClick={handleConfirmImport}
              className="rounded-md bg-[var(--aja-accent)] px-4 py-2 text-xs font-semibold text-[var(--aja-accent-fg)] disabled:opacity-40"
            >
              Confirm & Import {preview ? `(${preview.validRows})` : ''}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
