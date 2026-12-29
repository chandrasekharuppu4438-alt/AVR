import React, { useState } from 'react';
import { CheckCircle2, Plus, ShieldAlert, Wrench } from 'lucide-react';
import { useOperationsStore } from '../../../context/OperationsContext';
import { VENDOR_CATEGORIES } from '../../../lib/operations/operationsFirestoreConfig';
import { VendorCategory } from '../../../types/operations';

export const VendorContractorPanel: React.FC = () => {
  const {
    capabilities,
    projects,
    milestones,
    vendors,
    contractorAssignments,
    createVendor,
    runVendorAction,
    assignWorkPackage,
    logContractorEvent,
  } = useOperationsStore();

  const [showAddVendor, setShowAddVendor] = useState(false);
  const [showAssign, setShowAssign] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [docRefs, setDocRefs] = useState<Record<string, string>>({});

  // Register vendor form
  const [businessName, setBusinessName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [businessAddress, setBusinessAddress] = useState('');
  const [category, setCategory] = useState<VendorCategory>('ROAD_CONTRACTOR');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [initialDocRef, setInitialDocRef] = useState('');

  // Assign work package form
  const approvedVendors = vendors.filter((v) => v.approvalStatus === 'APPROVED');
  const [assignVendorId, setAssignVendorId] = useState(approvedVendors[0]?.id ?? '');
  const [assignProjectId, setAssignProjectId] = useState(projects[0]?.id ?? '');
  const [workPackage, setWorkPackage] = useState('');
  const [contractRef, setContractRef] = useState('');
  const [startDate, setStartDate] = useState('2026-09-01');
  const [expectedCompletion, setExpectedCompletion] = useState('2027-01-15');
  const [selectedMsId, setSelectedMsId] = useState('');

  const handleRegisterVendor = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createVendor({
      businessName,
      contactPerson,
      phone,
      email,
      businessAddress,
      category,
      registrationNumber: registrationNumber || null,
      supportingDocumentRefs: initialDocRef ? [initialDocRef] : [],
    });
    if (res.ok && res.data) {
      setFeedback({
        tone: 'ok',
        text: `Registered ${res.data.vendorId} (${res.data.businessName}) — awaiting document verification & executive approval.`,
      });
      setBusinessName('');
      setContactPerson('');
      setPhone('');
      setEmail('');
      setRegistrationNumber('');
      setInitialDocRef('');
      setShowAddVendor(false);
    } else {
      setFeedback({ tone: 'err', text: res.error ?? 'Vendor registration failed.' });
    }
  };

  const handleAssignPackage = (e: React.FormEvent) => {
    e.preventDefault();
    const vendorId = assignVendorId || approvedVendors[0]?.id || '';
    const res = assignWorkPackage({
      vendorId,
      projectId: assignProjectId,
      workPackage,
      scopeOfWork: workPackage,
      assignedMilestoneIds: selectedMsId ? [selectedMsId] : [],
      startDate,
      expectedCompletion,
      contractRef,
      contractDocumentRef: `contracts/${contractRef}.pdf`,
    });
    if (res.ok && res.data) {
      setFeedback({
        tone: 'ok',
        text: `Assigned work package ${res.data.assignmentId}. Operational tracking only — zero financial ledger entry created.`,
      });
      setWorkPackage('');
      setContractRef('');
      setSelectedMsId('');
      setShowAssign(false);
    } else {
      setFeedback({ tone: 'err', text: res.error ?? 'Assignment blocked.' });
    }
  };

  const projectMilestones = milestones.filter((m) => m.projectId === assignProjectId);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--aja-border)] pb-4">
        <div>
          <h3 className="text-base font-semibold text-[var(--aja-text)]">
            10.5 Contractor, Vendor & Service Provider Management
          </h3>
          <p className="text-xs text-[var(--aja-text-muted)]">
            10 vendor categories with document verification, executive approval/suspension, work package tracking, and zero financial ledger coupling. No fabricated vendor ratings.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {capabilities.canRegisterVendor && (
            <button
              type="button"
              onClick={() => setShowAddVendor((p) => !p)}
              className="inline-flex items-center gap-1 rounded-md bg-[var(--aja-primary)] px-3 py-1.5 text-xs font-medium text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Register Vendor
            </button>
          )}
          {capabilities.canManageMilestones && approvedVendors.length > 0 && (
            <button
              type="button"
              onClick={() => setShowAssign((p) => !p)}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--aja-border)] bg-[var(--aja-surface)] px-3 py-1.5 text-xs font-medium text-[var(--aja-text)]"
            >
              <Wrench className="h-3.5 w-3.5" /> Assign Work Package
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-md border px-3 py-2 text-xs ${
            feedback.tone === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
          }`}
        >
          {feedback.tone === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <ShieldAlert className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {showAddVendor && capabilities.canRegisterVendor && (
        <form
          onSubmit={handleRegisterVendor}
          className="grid grid-cols-1 gap-3 rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4 md:grid-cols-3"
        >
          <div>
            <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Business Name</label>
            <input
              type="text"
              required
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="e.g., Godavari Infra Works Pvt Ltd"
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as VendorCategory)}
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs"
            >
              {VENDOR_CATEGORIES.map((c) => (
                <option key={c.category} value={c.category}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Contact Person</label>
            <input
              type="text"
              required
              value={contactPerson}
              onChange={(e) => setContactPerson(e.target.value)}
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Phone</label>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98480 00000"
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 font-mono text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">
              Supporting KYC / Reg Doc Ref
            </label>
            <input
              type="text"
              value={initialDocRef}
              onChange={(e) => setInitialDocRef(e.target.value)}
              placeholder="vendors/gst-license-01.pdf"
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 font-mono text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">
              Registration No (Optional)
            </label>
            <input
              type="text"
              value={registrationNumber}
              onChange={(e) => setRegistrationNumber(e.target.value)}
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 font-mono text-xs"
            />
          </div>
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Business Address</label>
            <input
              type="text"
              value={businessAddress}
              onChange={(e) => setBusinessAddress(e.target.value)}
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs"
            />
          </div>
          <div className="flex justify-end md:col-span-3">
            <button
              type="submit"
              className="rounded-md bg-[var(--aja-primary)] px-4 py-1.5 text-xs font-medium text-white"
            >
              Submit Vendor Registration
            </button>
          </div>
        </form>
      )}

      {showAssign && approvedVendors.length > 0 && (
        <form
          onSubmit={handleAssignPackage}
          className="grid grid-cols-1 gap-3 rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)] p-4 md:grid-cols-3"
        >
          <div>
            <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Approved Vendor</label>
            <select
              value={assignVendorId || approvedVendors[0]?.id}
              onChange={(e) => setAssignVendorId(e.target.value)}
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs"
            >
              {approvedVendors.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.vendorId} — {v.businessName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Project</label>
            <select
              value={assignProjectId}
              onChange={(e) => setAssignProjectId(e.target.value)}
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.projectId} — {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Link Milestone</label>
            <select
              value={selectedMsId}
              onChange={(e) => setSelectedMsId(e.target.value)}
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs"
            >
              <option value="">General project scope</option>
              {projectMilestones.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.milestoneId} — {m.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Work Package</label>
            <input
              type="text"
              required
              value={workPackage}
              onChange={(e) => setWorkPackage(e.target.value)}
              placeholder="e.g., Sector A BT Road Sub-Base & Curbing"
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Contract Ref ID</label>
            <input
              type="text"
              required
              value={contractRef}
              onChange={(e) => setContractRef(e.target.value)}
              placeholder="CNT-2026-044"
              className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2.5 py-1.5 font-mono text-xs"
            />
          </div>
          <div className="flex gap-2">
            <div className="flex-1">
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Start</label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2 py-1.5 font-mono text-xs"
              />
            </div>
            <div className="flex-1">
              <label className="mb-1 block text-xs text-[var(--aja-text-muted)]">Target</label>
              <input
                type="date"
                required
                value={expectedCompletion}
                onChange={(e) => setExpectedCompletion(e.target.value)}
                className="w-full rounded-md border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2 py-1.5 font-mono text-xs"
              />
            </div>
          </div>
          <div className="flex justify-end md:col-span-3">
            <button
              type="submit"
              className="rounded-md bg-[var(--aja-primary)] px-4 py-1.5 text-xs font-medium text-white"
            >
              Assign Work Package
            </button>
          </div>
        </form>
      )}

      {/* Vendor Registry */}
      {vendors.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[var(--aja-border)] bg-[var(--aja-surface)] p-8 text-center text-xs text-[var(--aja-text-muted)]">
          No vendors registered yet. Register a contractor or supplier above to begin document verification and executive approval.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--aja-border)] bg-[var(--aja-surface-muted)] text-[11px] uppercase tracking-wide text-[var(--aja-text-muted)]">
              <tr>
                <th className="px-3 py-2">Vendor</th>
                <th className="px-3 py-2">Verification</th>
                <th className="px-3 py-2">Approval</th>
                <th className="px-3 py-2">Governance Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aja-border)]">
              {vendors.map((v) => (
                <tr key={v.id}>
                  <td className="px-3 py-2.5">
                    <div className="font-medium text-[var(--aja-text)]">{v.businessName}</div>
                    <div className="font-mono text-[11px] text-[var(--aja-text-muted)]">
                      {v.vendorId} · {v.category} · {v.contactPerson} ({v.phone})
                    </div>
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[11px]">
                    {v.verificationStatus} ({v.supportingDocumentRefs.length} docs)
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[11px] font-semibold">
                    {v.approvalStatus}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {v.supportingDocumentRefs.length === 0 && capabilities.canRegisterVendor && (
                        <>
                          <input
                            type="text"
                            value={docRefs[v.id] ?? ''}
                            onChange={(e) =>
                              setDocRefs((prev) => ({ ...prev, [v.id]: e.target.value }))
                            }
                            placeholder="KYC doc ref"
                            className="w-32 rounded border border-[var(--aja-border)] bg-[var(--aja-bg)] px-2 py-1 font-mono text-[11px]"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const res = runVendorAction({
                                vendorId: v.id,
                                action: 'SUBMIT_DOCUMENTS',
                                documentRef: docRefs[v.id],
                              });
                              setFeedback(
                                res.ok
                                  ? { tone: 'ok', text: `Submitted docs for ${v.vendorId}.` }
                                  : { tone: 'err', text: res.error ?? 'Failed.' }
                              );
                            }}
                            className="rounded border border-[var(--aja-border)] px-2 py-1 text-[11px]"
                          >
                            Upload Ref
                          </button>
                        </>
                      )}
                      {capabilities.canApproveVendor &&
                        v.verificationStatus === 'DOCUMENTS_SUBMITTED' && (
                          <button
                            type="button"
                            onClick={() => {
                              const res = runVendorAction({
                                vendorId: v.id,
                                action: 'VERIFY_DOCUMENTS',
                              });
                              setFeedback(
                                res.ok
                                  ? { tone: 'ok', text: `Verified documents for ${v.vendorId}.` }
                                  : { tone: 'err', text: res.error ?? 'Verification failed.' }
                              );
                            }}
                            className="rounded border border-[var(--aja-border)] px-2 py-1 text-[11px]"
                          >
                            Verify Docs
                          </button>
                        )}
                      {capabilities.canApproveVendor &&
                        v.verificationStatus === 'VERIFIED' &&
                        v.approvalStatus === 'PENDING' && (
                          <button
                            type="button"
                            onClick={() => {
                              const res = runVendorAction({ vendorId: v.id, action: 'APPROVE' });
                              setFeedback(
                                res.ok
                                  ? { tone: 'ok', text: `${v.vendorId} APPROVED for work packages.` }
                                  : { tone: 'err', text: res.error ?? 'Approval blocked.' }
                              );
                            }}
                            className="rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white"
                          >
                            Approve
                          </button>
                        )}
                      {capabilities.canApproveVendor && v.approvalStatus === 'APPROVED' && (
                        <button
                          type="button"
                          onClick={() => {
                            const res = runVendorAction({ vendorId: v.id, action: 'SUSPEND' });
                            setFeedback(
                              res.ok
                                ? { tone: 'ok', text: `${v.vendorId} SUSPENDED.` }
                                : { tone: 'err', text: res.error ?? 'Suspend failed.' }
                            );
                          }}
                          className="rounded border border-rose-500/40 px-2 py-1 text-[11px] text-rose-600 dark:text-rose-300"
                        >
                          Suspend
                        </button>
                      )}
                      {capabilities.canApproveVendor && v.approvalStatus === 'SUSPENDED' && (
                        <button
                          type="button"
                          onClick={() => {
                            const res = runVendorAction({ vendorId: v.id, action: 'REACTIVATE' });
                            setFeedback(
                              res.ok
                                ? { tone: 'ok', text: `${v.vendorId} reactivated.` }
                                : { tone: 'err', text: res.error ?? 'Reactivation failed.' }
                            );
                          }}
                          className="rounded border border-emerald-500/40 px-2 py-1 text-[11px] text-emerald-700 dark:text-emerald-300"
                        >
                          Reactivate
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Contractor Work Packages */}
      {contractorAssignments.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)]">
          <div className="border-b border-[var(--aja-border)] px-3 py-2 text-xs font-semibold text-[var(--aja-text)]">
            Active Contractor Work Packages ({contractorAssignments.length})
          </div>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--aja-border)] bg-[var(--aja-surface-muted)] text-[11px] uppercase tracking-wide text-[var(--aja-text-muted)]">
              <tr>
                <th className="px-3 py-2">Assignment</th>
                <th className="px-3 py-2">Contract Ref</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2 text-right">Defects / Delay</th>
                <th className="px-3 py-2">Log Performance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aja-border)]">
              {contractorAssignments.map((a) => {
                const vendor = vendors.find((v) => v.id === a.vendorId);
                return (
                  <tr key={a.id}>
                    <td className="px-3 py-2">
                      <div className="font-medium text-[var(--aja-text)]">{a.workPackage}</div>
                      <div className="font-mono text-[11px] text-[var(--aja-text-muted)]">
                        {a.assignmentId} · {vendor?.businessName ?? a.vendorId}
                      </div>
                    </td>
                    <td className="px-3 py-2 font-mono text-[11px]">{a.contractRef}</td>
                    <td className="px-3 py-2 font-mono text-[11px]">{a.workStatus}</td>
                    <td className="px-3 py-2 text-right font-mono text-[11px] tabular-nums">
                      {a.defectCount} defects · {a.delayDays}d delay
                    </td>
                    <td className="px-3 py-2">
                      {capabilities.canManageMilestones && (
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              logContractorEvent({
                                assignmentId: a.id,
                                addDefects: 1,
                                workStatus: 'DELAYED',
                                delayDays: a.delayDays + 3,
                              })
                            }
                            className="rounded border border-[var(--aja-border)] px-2 py-1 text-[11px]"
                          >
                            +1 Defect / Delay
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              logContractorEvent({
                                assignmentId: a.id,
                                workStatus: 'COMPLETED',
                              })
                            }
                            className="rounded border border-emerald-500/40 px-2 py-1 text-[11px] text-emerald-700 dark:text-emerald-300"
                          >
                            Complete
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
