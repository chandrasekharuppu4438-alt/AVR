import React, { useMemo, useState } from 'react';
import { CheckCircle2, FileText, Lock, Printer, Upload, XCircle } from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { useBookingStore } from '../../../context/BookingContext';
import { getBookingCapabilities } from '../../../lib/booking/bookingPermissions';
import {
  BOOKING_DOCUMENT_CATEGORIES,
  generatePrintableBookingTemplate,
  getCloudStorageAdapterStatus,
  getESignatureAdapterStatus,
} from '../../../lib/booking/bookingDocumentService';
import type { BookingDocumentCategory, DocumentAccessScope } from '../../../types/booking';

export function BookingDocumentsPanel() {
  const { activeRole, ventures } = useAjaStore();
  const { scopedBookings, scopedDocuments, uploadBookingDocument, reviewDocument } =
    useBookingStore();

  const caps = getBookingCapabilities(activeRole);
  const esignStatus = useMemo(() => getESignatureAdapterStatus(), []);
  const storageStatus = useMemo(() => getCloudStorageAdapterStatus(), []);

  const [bookingId, setBookingId] = useState(scopedBookings[0]?.bookingId ?? '');
  const [category, setCategory] = useState<BookingDocumentCategory>('BOOKING_APPLICATION_FORM');
  const [title, setTitle] = useState('');
  const [fileName, setFileName] = useState('');
  const [mimeType, setMimeType] = useState('application/pdf');
  const [fileSizeKb, setFileSizeKb] = useState(240);
  const [accessScope, setAccessScope] = useState<DocumentAccessScope>('AUTHORIZED_CUSTOMER_OWNER');
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [templatePreview, setTemplatePreview] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; msg: string } | null>(null);

  const selectedBooking = useMemo(
    () => scopedBookings.find((b) => b.bookingId === bookingId),
    [scopedBookings, bookingId]
  );

  const handleUpload = (e: React.FormEvent) => {
    e.preventDefault();
    const res = uploadBookingDocument({
      bookingId,
      category,
      title,
      fileName,
      mimeType,
      fileSizeBytes: Math.max(1024, Math.round(fileSizeKb * 1024)),
      accessScope: activeRole === 'CUSTOMER' ? 'AUTHORIZED_CUSTOMER_OWNER' : accessScope,
    });
    if (!res.ok || !res.data) {
      setFeedback({ tone: 'err', msg: res.error ?? 'Document registration failed.' });
      return;
    }
    setFeedback({
      tone: 'ok',
      msg: `Metadata registered: ${res.data.documentRef} (${res.data.category} v${res.data.version}). Binary file upload is disabled on Firebase Spark — no file was uploaded to cloud storage (intended private path: ${res.data.storageObjectPath}).`,
    });
    setTitle('');
    setFileName('');
  };

  const handleGenerateTemplate = (templateType: 'BOOKING_SUMMARY' | 'ALLOTMENT_LETTER') => {
    if (!selectedBooking) return;
    const venture = ventures.find((v) => v.id === selectedBooking.ventureId);
    const tpl = generatePrintableBookingTemplate({
      templateType,
      booking: selectedBooking,
      venture,
    });
    setTemplatePreview(tpl.plainTextBody);
    uploadBookingDocument({
      bookingId: selectedBooking.bookingId,
      category: templateType,
      title: tpl.title,
      fileName: `${selectedBooking.bookingId}_${templateType.toLowerCase()}.txt`,
      mimeType: 'text/plain',
      fileSizeBytes: tpl.plainTextBody.length,
      accessScope: 'AUTHORIZED_CUSTOMER_OWNER',
      isSystemGeneratedTemplate: true,
    });
  };

  const handleReview = (documentId: string, decision: 'APPROVED' | 'REJECTED') => {
    const res = reviewDocument({
      documentId,
      decision,
      reviewNotes: reviewNotes[documentId] ?? `${decision} after compliance check`,
    });
    if (!res.ok) {
      setFeedback({ tone: 'err', msg: res.error ?? 'Review failed.' });
      return;
    }
    setFeedback({ tone: 'ok', msg: `Document marked ${decision}.` });
  };

  return (
    <div className="space-y-6">
      {/* Honest Adapter Disclosures */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4 text-xs">
          <p className="font-mono text-[10px] uppercase tracking-wider text-[#C9A45C]">
            E-Signature Adapter: {esignStatus.status}
          </p>
          <p className="mt-1 text-[var(--aja-text-muted)]">{esignStatus.message}</p>
        </div>
        <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4 text-xs">
          <p className="font-mono text-[10px] uppercase tracking-wider text-[#E5B354]">
            Binary Document Storage Disabled on Spark ({storageStatus.status})
          </p>
          <p className="mt-1 text-[var(--aja-text-muted)]">{storageStatus.message}</p>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between rounded-md border px-4 py-2.5 text-xs ${
            feedback.tone === 'ok'
              ? 'border-[#1E7E5A]/45 bg-[#1E7E5A]/10 text-[#44B688]'
              : 'border-[#C94C4C]/45 bg-[#C94C4C]/10 text-[#E57373]'
          }`}
        >
          <span>{feedback.msg}</span>
          <button type="button" onClick={() => setFeedback(null)} className="ml-4 underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Upload Metadata & Printable Template Generator */}
      <form
        onSubmit={handleUpload}
        className="space-y-4 rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--aja-border)] pb-3">
          <div>
            <h3 className="font-display text-lg font-medium text-[var(--aja-text)]">
              Register Booking Document Metadata & Templates
            </h3>
            <p className="text-xs text-[var(--aja-text-muted)]">
              10 governance categories, automatic version increment, private storage path scoping, and non-executed provisional templates.
            </p>
          </div>
          {selectedBooking && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleGenerateTemplate('BOOKING_SUMMARY')}
                className="inline-flex items-center gap-1 rounded border border-[var(--aja-border-strong)] px-3 py-1.5 text-xs hover:border-[var(--aja-accent)]"
              >
                <Printer className="h-3.5 w-3.5" /> Booking Summary
              </button>
              <button
                type="button"
                onClick={() => handleGenerateTemplate('ALLOTMENT_LETTER')}
                className="inline-flex items-center gap-1 rounded border border-[var(--aja-border-strong)] px-3 py-1.5 text-xs hover:border-[var(--aja-accent)]"
              >
                <FileText className="h-3.5 w-3.5" /> Provisional Allotment
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Booking *</label>
            <select
              value={bookingId}
              onChange={(e) => setBookingId(e.target.value)}
              className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
            >
              {scopedBookings.map((b) => (
                <option key={b.bookingId} value={b.bookingId}>
                  {b.bookingId} · Plot {b.plotNumber} ({b.customerName})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Category *</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as BookingDocumentCategory)}
              className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
            >
              {BOOKING_DOCUMENT_CATEGORIES.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Title *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Wet-Signed Booking Application"
              className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 text-xs text-[var(--aja-text)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">File Name *</label>
            <input
              type="text"
              required
              value={fileName}
              onChange={(e) => setFileName(e.target.value)}
              placeholder="signed_booking_form.pdf"
              className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 font-mono text-xs text-[var(--aja-text)]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">MIME Type</label>
            <select
              value={mimeType}
              onChange={(e) => setMimeType(e.target.value)}
              className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 font-mono text-xs text-[var(--aja-text)]"
            >
              <option value="application/pdf">application/pdf</option>
              <option value="image/jpeg">image/jpeg</option>
              <option value="image/png">image/png</option>
              <option value="text/plain">text/plain</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">
              File Size (KB)
            </label>
            <input
              type="number"
              min={1}
              max={10240}
              value={fileSizeKb}
              onChange={(e) => setFileSizeKb(Number(e.target.value))}
              className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 font-mono text-xs text-[var(--aja-text)] tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Access Scope</label>
            <select
              value={activeRole === 'CUSTOMER' ? 'AUTHORIZED_CUSTOMER_OWNER' : accessScope}
              disabled={activeRole === 'CUSTOMER'}
              onChange={(e) => setAccessScope(e.target.value as DocumentAccessScope)}
              className="w-full rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 py-2 font-mono text-xs text-[var(--aja-text)] disabled:opacity-60"
            >
              <option value="AUTHORIZED_CUSTOMER_OWNER">AUTHORIZED_CUSTOMER_OWNER</option>
              <option value="PRIVATE_STAFF">PRIVATE_STAFF</option>
              <option value="MANAGEMENT_ONLY">MANAGEMENT_ONLY</option>
            </select>
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-[var(--aja-accent)] py-2 text-xs font-semibold text-[var(--aja-accent-fg)]"
            >
              <Upload className="h-3.5 w-3.5" /> Register Document
            </button>
          </div>
        </div>
      </form>

      {templatePreview && (
        <div className="rounded-lg border border-[var(--aja-accent)]/50 bg-[var(--aja-surface)] p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs text-[var(--aja-accent)]">
              PROVISIONAL TEMPLATE PREVIEW (NOT LEGALLY EXECUTED)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="rounded bg-[var(--aja-accent)] px-3 py-1 text-xs font-semibold text-[var(--aja-accent-fg)]"
              >
                Print
              </button>
              <button
                type="button"
                onClick={() => setTemplatePreview(null)}
                className="rounded border border-[var(--aja-border-strong)] px-2.5 py-1 text-xs"
              >
                Close
              </button>
            </div>
          </div>
          <pre className="overflow-x-auto rounded bg-[var(--aja-bg)] p-4 font-mono text-[11px] leading-relaxed text-[var(--aja-text-muted)]">
            {templatePreview}
          </pre>
        </div>
      )}

      {/* Document Repository Table */}
      <div className="rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-5 space-y-3">
        <h3 className="font-display text-lg font-medium text-[var(--aja-text)]">
          Authorized Booking Document Repository ({scopedDocuments.length})
        </h3>
        {scopedDocuments.length === 0 ? (
          <p className="rounded border border-dashed border-[var(--aja-border)] py-6 text-center text-xs text-[var(--aja-text-subtle)]">
            No booking documents registered in your role scope yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--aja-border)] font-mono text-[10px] uppercase text-[var(--aja-text-subtle)]">
                  <th className="py-2 pr-3">Ref / Ver</th>
                  <th className="py-2 pr-3">Booking</th>
                  <th className="py-2 pr-3">Category & Title</th>
                  <th className="py-2 pr-3">Private Storage Path</th>
                  <th className="py-2 pr-3">Scope / Status</th>
                  {caps.canReviewDocuments && <th className="py-2 text-right">Review</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--aja-border)]">
                {scopedDocuments.map((doc) => (
                  <tr key={doc.id}>
                    <td className="py-2.5 pr-3 font-mono text-[var(--aja-accent)]">
                      {doc.documentRef} v{doc.version}
                    </td>
                    <td className="py-2.5 pr-3 font-mono">{doc.bookingId}</td>
                    <td className="py-2.5 pr-3">
                      <p className="text-[var(--aja-text)]">{doc.title}</p>
                      <p className="font-mono text-[10px] text-[var(--aja-text-subtle)]">
                        {doc.category} · {doc.fileName} ({Math.round(doc.fileSizeBytes / 1024)} KB)
                      </p>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[10px] text-[var(--aja-text-muted)]">
                      <Lock className="mr-1 inline h-3 w-3 text-[#44B688]" />
                      {doc.storageObjectPath}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[10px]">
                      <p className="text-[var(--aja-text-muted)]">{doc.accessScope}</p>
                      <p className="text-[var(--aja-accent)]">{doc.verificationStatus}</p>
                    </td>
                    {caps.canReviewDocuments && (
                      <td className="py-2.5 text-right">
                        {doc.verificationStatus === 'PENDING_REVIEW' && (
                          <div className="flex items-center justify-end gap-1.5">
                            <input
                              type="text"
                              value={reviewNotes[doc.id] ?? ''}
                              onChange={(e) =>
                                setReviewNotes((prev) => ({ ...prev, [doc.id]: e.target.value }))
                              }
                              placeholder="Review note..."
                              className="w-28 rounded border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-2 py-1 text-[11px]"
                            />
                            <button
                              type="button"
                              onClick={() => handleReview(doc.id, 'APPROVED')}
                              className="inline-flex items-center gap-1 rounded bg-[#1E7E5A] px-2 py-1 text-[11px] text-white"
                            >
                              <CheckCircle2 className="h-3 w-3" /> Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReview(doc.id, 'REJECTED')}
                              className="inline-flex items-center gap-1 rounded border border-[#C94C4C]/60 px-2 py-1 text-[11px] text-[#E57373]"
                            >
                              <XCircle className="h-3 w-3" /> Reject
                            </button>
                          </div>
                        )}
                      </td>
                    )}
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
