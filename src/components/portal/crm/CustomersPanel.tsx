import React, { useMemo, useState } from 'react';
import { Archive, Download, FileText, Plus, RotateCcw, Upload, UserCheck } from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { useCrmStore } from '../../../context/CrmContext';
import {
  CommunicationPreference,
  Customer,
  CustomerClassification,
  PaymentPreference,
  PurchasePurpose,
  PurchaseTimeframe,
} from '../../../types/crm';
import {
  CUSTOMER_SEGMENTS,
  evaluateCustomerSegments,
} from '../../../lib/crm/crmPipeline';
import { findCustomerDuplicates } from '../../../lib/crm/crmValidation';
import { filterCustomersForRole, getCrmCapabilities } from '../../../lib/crm/crmPermissions';
import { exportToCsv } from '../../../lib/exportUtils';
import { formatINR } from '../../../lib/commissionEngine';
import {
  Button,
  Checkbox,
  Drawer,
  EmptyState,
  FilterBar,
  Input,
  ModalDialog,
  SearchInput,
  Select,
} from '../../ui';

const CLASSIFICATIONS: CustomerClassification[] = [
  'NEW',
  'ACTIVE',
  'QUALIFIED',
  'HIGH_PRIORITY',
  'REPEAT',
  'CONVERTED',
  'INACTIVE',
];

export function CustomersPanel({
  globalSearch,
  onOpenCsvImport,
}: {
  globalSearch: string;
  onOpenCsvImport: (entity: 'CUSTOMER' | 'LEAD') => void;
}) {
  const { activeRole, activeMemberId, members, ventures } = useAjaStore();
  const {
    customers,
    siteVisits,
    interactions,
    customerSelfId,
    createCustomer,
    updateCustomerProfile,
    updateCustomerConsent,
    addCustomerDocumentMeta,
    archiveCustomer,
    restoreCustomer,
  } = useCrmStore();

  const caps = getCrmCapabilities(activeRole);
  const roleScoped = useMemo(
    () => filterCustomersForRole(customers, activeRole, activeMemberId, members, customerSelfId),
    [customers, activeRole, activeMemberId, members, customerSelfId]
  );

  const [query, setQuery] = useState('');
  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [segmentFilter, setSegmentFilter] = useState<string>('ALL');
  const [showArchived, setShowArchived] = useState(false);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  // Create customer form state
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [alternateMobile, setAlternateMobile] = useState('');
  const [email, setEmail] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState('Telugu / English');
  const [city, setCity] = useState('Vijayawada');
  const [district, setDistrict] = useState('NTR');
  const [commPref, setCommPref] = useState<CommunicationPreference>('PHONE');
  const [ventureId, setVentureId] = useState(ventures[0]?.id ?? '');
  const [plotNumber, setPlotNumber] = useState('');
  const [propertyCategory, setPropertyCategory] = useState('Residential Villa Plots');
  const [preferredLocation, setPreferredLocation] = useState('Amaravati Corridor');
  const [budgetMin, setBudgetMin] = useState(2500000);
  const [budgetMax, setBudgetMax] = useState(5000000);
  const [paymentPref, setPaymentPref] = useState<PaymentPreference>('FLEXIBLE');
  const [purpose, setPurpose] = useState<PurchasePurpose>('SELF_USE');
  const [timeframe, setTimeframe] = useState<PurchaseTimeframe>('SHORT_1_3_MONTHS');
  const [classification, setClassification] = useState<CustomerClassification>('NEW');
  const [marketingOptIn, setMarketingOptIn] = useState(true);

  // Document attachment & archive reason in detail drawer
  const [docLabel, setDocLabel] = useState('');
  const [docFileName, setDocFileName] = useState('');
  const [archiveReason, setArchiveReason] = useState('');

  const duplicateMatches = useMemo(() => {
    if (!fullName.trim() && !mobile.trim() && !email.trim()) return [];
    return findCustomerDuplicates({ fullName, mobile, email }, customers);
  }, [fullName, mobile, email, customers]);

  const filtered = useMemo(() => {
    const q = `${globalSearch} ${query}`.trim().toLowerCase();
    return roleScoped.filter((c) => {
      if (showArchived ? !c.archived : c.archived) return false;
      if (classFilter !== 'ALL' && c.classification !== classFilter) return false;
      if (segmentFilter !== 'ALL') {
        const segs = evaluateCustomerSegments(c, siteVisits);
        if (!segs.includes(segmentFilter)) return false;
      }
      if (q) {
        const hay = `${c.customerId} ${c.fullName} ${c.mobile} ${c.normalizedMobile} ${c.email} ${c.city} ${c.district}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [roleScoped, globalSearch, query, showArchived, classFilter, segmentFilter, siteVisits]);

  const selectedCustomer: Customer | null = useMemo(
    () => roleScoped.find((c) => c.customerId === selectedId) ?? null,
    [roleScoped, selectedId]
  );

  const selectedDuplicates = useMemo(() => {
    if (!selectedCustomer) return [];
    return findCustomerDuplicates(
      {
        fullName: selectedCustomer.fullName,
        mobile: selectedCustomer.mobile,
        email: selectedCustomer.email,
        excludeCustomerId: selectedCustomer.customerId,
      },
      customers
    );
  }, [selectedCustomer, customers]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createCustomer({
      fullName,
      mobile,
      alternateMobile,
      email,
      preferredLanguage,
      city,
      district,
      communicationPreference: commPref,
      interestedVentureId: ventureId,
      interestedPlotNumber: plotNumber,
      propertyCategory,
      preferredLocation,
      budgetMin,
      budgetMax,
      paymentPreference: paymentPref,
      purchasePurpose: purpose,
      purchaseTimeframe: timeframe,
      classification,
      marketingOptIn,
    });
    if (!res.ok) {
      setFeedback({ tone: 'error', text: res.error ?? 'Could not register customer.' });
      return;
    }
    setFeedback({ tone: 'success', text: `Customer ${res.data?.customerId} registered.` });
    setFullName('');
    setMobile('');
    setAlternateMobile('');
    setEmail('');
    setPlotNumber('');
    setShowCreateModal(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-medium text-[var(--aja-text)]">
            Customer Repository &amp; Profiles
          </h2>
          <p className="mt-0.5 text-xs text-[var(--aja-text-muted)]">
            Centralized workspace customer profiles with normalized duplicate checks, consent records, and segmentation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {caps.canImportExportCsv && (
            <>
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Upload className="h-3.5 w-3.5" />}
                onClick={() => onOpenCsvImport('CUSTOMER')}
              >
                Import CSV
              </Button>
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Download className="h-3.5 w-3.5" />}
                onClick={() =>
                  exportToCsv(
                    'aja-crm-customers.csv',
                    ['Customer ID', 'Full Name', 'Mobile', 'Email', 'City', 'District', 'Classification', 'Budget Max', 'Assigned Agent', 'Archived'],
                    filtered.map((c) => [
                      c.customerId,
                      c.fullName,
                      c.mobile,
                      c.email,
                      c.city,
                      c.district,
                      c.classification,
                      c.requirements.budgetMax,
                      c.assignedAgentId ?? 'Unassigned',
                      c.archived ? 'Yes' : 'No',
                    ])
                  )
                }
              >
                Export CSV
              </Button>
            </>
          )}
          {activeRole !== 'CUSTOMER' && (
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => setShowCreateModal(true)}
            >
              Register Customer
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
        <SearchInput
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onClear={() => setQuery('')}
          placeholder="Search Customer ID, name, mobile, email, city..."
          className="min-w-[220px] flex-1"
        />
        <select
          aria-label="Filter by customer classification"
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          className="h-9 rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 text-xs text-[var(--aja-text)]"
        >
          <option value="ALL">All Classifications</option>
          {CLASSIFICATIONS.map((c) => (
            <option key={c} value={c}>
              {c.replace(/_/g, ' ')}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by customer segment"
          value={segmentFilter}
          onChange={(e) => setSegmentFilter(e.target.value)}
          className="h-9 rounded-md border border-[var(--aja-border-strong)] bg-[var(--aja-bg)] px-3 text-xs text-[var(--aja-text)]"
        >
          <option value="ALL">All Segments (7 Dimensions)</option>
          {CUSTOMER_SEGMENTS.map((seg) => (
            <option key={seg.id} value={seg.id}>
              {seg.name}
            </option>
          ))}
        </select>
        <Checkbox
          label="Show Archived"
          checked={showArchived}
          onChange={(e) => setShowArchived(e.target.checked)}
        />
      </FilterBar>

      {filtered.length === 0 ? (
        <EmptyState
          title={showArchived ? 'No Archived Customers' : 'No Matching Customers'}
          description={
            showArchived
              ? 'Archived customer records will appear here with full retention history and restore actions.'
              : 'Adjust your filters or register a new customer profile to begin lifecycle tracking.'
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-[var(--aja-border)] bg-[var(--aja-surface)]">
          <table className="w-full min-w-[820px] text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b border-[var(--aja-border)] text-[var(--aja-text-muted)]">
                <th className="px-4 py-3 font-medium">Customer ID</th>
                <th className="px-4 py-3 font-medium">Customer</th>
                <th className="px-4 py-3 font-medium">Location &amp; Pref</th>
                <th className="px-4 py-3 font-medium">Interested Venture</th>
                <th className="px-4 py-3 text-right font-medium">Budget Max</th>
                <th className="px-4 py-3 font-medium">Classification</th>
                <th className="px-4 py-3 font-medium">Owner</th>
                <th className="px-4 py-3 text-right font-medium">Profile</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aja-border)]/70">
              {filtered.map((c) => {
                const venture = ventures.find((v) => v.id === c.requirements.interestedVentureId);
                const agent = members.find((m) => m.memberId === c.assignedAgentId);
                return (
                  <tr key={c.id} className="hover:bg-[var(--aja-surface-elevated)]/60">
                    <td className="px-4 py-3 font-mono text-[var(--aja-accent)]">
                      {c.customerId}
                      <span className="ml-1.5 text-[10px] text-[var(--aja-text-subtle)]">v{c.version}</span>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[var(--aja-text)]">{c.fullName}</p>
                      <p className="font-mono text-[11px] text-[var(--aja-text-muted)]">
                        {c.mobile} {c.email ? `· ${c.email}` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-[var(--aja-text-muted)]">
                      {c.city}, {c.district} · {c.communicationPreference}
                    </td>
                    <td className="px-4 py-3 text-[var(--aja-text)]">
                      {venture?.name ?? '—'}
                      {c.requirements.interestedPlotNumber ? ` · ${c.requirements.interestedPlotNumber}` : ''}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[var(--aja-text)]">
                      {c.requirements.budgetMax > 0 ? formatINR(c.requirements.budgetMax) : '—'}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-[var(--aja-text)]">
                      {c.classification.replace(/_/g, ' ')}
                    </td>
                    <td className="px-4 py-3 text-[var(--aja-text-muted)]">
                      {agent?.name ?? c.assignedAgentId ?? 'Unassigned'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button variant="outline" size="sm" onClick={() => setSelectedId(c.customerId)}>
                        Inspect
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Register Customer Modal */}
      <ModalDialog
        open={showCreateModal}
        title="Register Customer Profile"
        description="Normalized phone and email duplicate checks run live before saving. Potential matches are surfaced for staff review and never merged automatically."
        onClose={() => setShowCreateModal(false)}
      >
        <form onSubmit={handleCreate} className="max-h-[70vh] space-y-4 overflow-y-auto pr-1">
          {duplicateMatches.length > 0 && (
            <div
              role="alert"
              className="rounded-md border border-[var(--aja-warning)]/50 bg-[var(--aja-warning)]/10 p-3 text-xs text-[var(--aja-text)]"
            >
              <p className="font-semibold text-[var(--aja-warning)]">
                Potential Duplicate Customer(s) Detected ({duplicateMatches.length})
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--aja-text-muted)]">
                Review existing records below before creating a separate profile. Auto-merge is disabled.
              </p>
              <ul className="mt-2 space-y-1 font-mono text-[11px]">
                {duplicateMatches.map((m) => (
                  <li key={m.recordId}>
                    {m.recordId} · {m.displayName} · {m.mobile} ({m.matchedFields.join(', ')})
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input label="Full Name" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
            <Input label="Mobile Number" required value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="+91 98480 12345" />
            <Input label="Alternate Mobile" value={alternateMobile} onChange={(e) => setAlternateMobile(e.target.value)} />
            <Input label="Email Address" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <Input label="Preferred Language" value={preferredLanguage} onChange={(e) => setPreferredLanguage(e.target.value)} />
            <Select
              label="Communication Preference"
              value={commPref}
              onChange={(e) => setCommPref(e.target.value as CommunicationPreference)}
              options={[
                { value: 'PHONE', label: 'Phone Call' },
                { value: 'WHATSAPP', label: 'WhatsApp' },
                { value: 'SMS', label: 'SMS' },
                { value: 'EMAIL', label: 'Email' },
                { value: 'IN_PERSON', label: 'In Person' },
              ]}
            />
            <Input label="City" required value={city} onChange={(e) => setCity(e.target.value)} />
            <Input label="District" required value={district} onChange={(e) => setDistrict(e.target.value)} />
          </div>

          <div className="border-t border-[var(--aja-border)] pt-3">
            <p className="mb-2 text-xs font-semibold text-[var(--aja-text)]">Property Requirements &amp; Classification</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Select
                label="Interested Venture"
                value={ventureId}
                onChange={(e) => setVentureId(e.target.value)}
                options={ventures.map((v) => ({ value: v.id, label: v.name }))}
              />
              <Input label="Interested Plot Ref" value={plotNumber} onChange={(e) => setPlotNumber(e.target.value)} placeholder="e.g. A-04" />
              <Input label="Property Category" value={propertyCategory} onChange={(e) => setPropertyCategory(e.target.value)} />
              <Input label="Preferred Location" value={preferredLocation} onChange={(e) => setPreferredLocation(e.target.value)} />
              <Input label="Budget Min (₹)" type="number" min={0} value={budgetMin} onChange={(e) => setBudgetMin(Number(e.target.value))} />
              <Input label="Budget Max (₹)" type="number" min={0} value={budgetMax} onChange={(e) => setBudgetMax(Number(e.target.value))} />
              <Select
                label="Payment Preference"
                value={paymentPref}
                onChange={(e) => setPaymentPref(e.target.value as PaymentPreference)}
                options={[
                  { value: 'FULL_PAYMENT', label: 'Full Payment' },
                  { value: 'INSTALLMENTS', label: 'Installments' },
                  { value: 'HOME_LOAN', label: 'Home / Plot Loan' },
                  { value: 'FLEXIBLE', label: 'Flexible' },
                ]}
              />
              <Select
                label="Purpose of Purchase"
                value={purpose}
                onChange={(e) => setPurpose(e.target.value as PurchasePurpose)}
                options={[
                  { value: 'SELF_USE', label: 'Self Use' },
                  { value: 'INVESTMENT', label: 'Investment' },
                  { value: 'RETIREMENT', label: 'Retirement Home' },
                  { value: 'COMMERCIAL', label: 'Commercial' },
                  { value: 'FAMILY_GIFT', label: 'Family Asset' },
                ]}
              />
              <Select
                label="Purchase Timeframe"
                value={timeframe}
                onChange={(e) => setTimeframe(e.target.value as PurchaseTimeframe)}
                options={[
                  { value: 'IMMEDIATE_0_30_DAYS', label: 'Immediate (0–30 days)' },
                  { value: 'SHORT_1_3_MONTHS', label: '1–3 Months' },
                  { value: 'MEDIUM_3_6_MONTHS', label: '3–6 Months' },
                  { value: 'LONG_6_PLUS_MONTHS', label: '6+ Months' },
                  { value: 'EXPLORING', label: 'Exploring' },
                ]}
              />
              <Select
                label="Customer Classification"
                value={classification}
                onChange={(e) => setClassification(e.target.value as CustomerClassification)}
                options={CLASSIFICATIONS.map((c) => ({ value: c, label: c.replace(/_/g, ' ') }))}
              />
            </div>
          </div>

          <Checkbox
            label="Customer consented to authorized CRM communication"
            checked={marketingOptIn}
            onChange={(e) => setMarketingOptIn(e.target.checked)}
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setShowCreateModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Save Customer Profile
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* Customer Detail Drawer */}
      <Drawer
        open={Boolean(selectedCustomer)}
        title={selectedCustomer ? `${selectedCustomer.fullName} (${selectedCustomer.customerId})` : 'Customer'}
        onClose={() => setSelectedId(null)}
      >
        {selectedCustomer && (
          <div className="space-y-5 text-xs">
            <div className="space-y-1 border-b border-[var(--aja-border)] pb-4">
              <p className="font-mono text-[11px] text-[var(--aja-accent)]">
                Version v{selectedCustomer.version} · {selectedCustomer.classification.replace(/_/g, ' ')}
                {selectedCustomer.archived ? ' · ARCHIVED' : ''}
              </p>
              <p className="text-[var(--aja-text)]">
                {selectedCustomer.mobile}
                {selectedCustomer.alternateMobile ? ` / ${selectedCustomer.alternateMobile}` : ''}
                {selectedCustomer.email ? ` · ${selectedCustomer.email}` : ''}
              </p>
              <p className="text-[var(--aja-text-muted)]">
                {selectedCustomer.city}, {selectedCustomer.district} · Lang: {selectedCustomer.preferredLanguage}
              </p>
            </div>

            {selectedDuplicates.length > 0 && (
              <div className="rounded-md border border-[var(--aja-warning)]/40 bg-[var(--aja-warning)]/10 p-3">
                <p className="font-semibold text-[var(--aja-warning)]">Staff Review: Potential Duplicate Matches</p>
                {selectedDuplicates.map((d) => (
                  <p key={d.recordId} className="mt-1 font-mono text-[11px] text-[var(--aja-text)]">
                    {d.recordId} · {d.displayName} ({d.matchedFields.join(', ')})
                  </p>
                ))}
              </div>
            )}

            {/* Quick Classification & Preferences Update */}
            <div className="space-y-2.5 border-b border-[var(--aja-border)] pb-4">
              <p className="font-semibold text-[var(--aja-text)]">Classification &amp; Requirements</p>
              <Select
                label="Classification"
                value={selectedCustomer.classification}
                onChange={(e) => {
                  updateCustomerProfile(selectedCustomer.customerId, {
                    classification: e.target.value as CustomerClassification,
                  });
                }}
                options={CLASSIFICATIONS.map((c) => ({ value: c, label: c.replace(/_/g, ' ') }))}
              />
              <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] text-[var(--aja-text-muted)]">
                <div>
                  <span>Category:</span> <strong className="text-[var(--aja-text)]">{selectedCustomer.requirements.propertyCategory}</strong>
                </div>
                <div>
                  <span>Purpose:</span> <strong className="text-[var(--aja-text)]">{selectedCustomer.requirements.purchasePurpose.replace(/_/g, ' ')}</strong>
                </div>
                <div>
                  <span>Timeframe:</span> <strong className="text-[var(--aja-text)]">{selectedCustomer.requirements.purchaseTimeframe.replace(/_/g, ' ')}</strong>
                </div>
                <div>
                  <span>Payment:</span> <strong className="text-[var(--aja-text)]">{selectedCustomer.requirements.paymentPreference.replace(/_/g, ' ')}</strong>
                </div>
              </div>
            </div>

            {/* Consent Preferences */}
            <div className="space-y-2 border-b border-[var(--aja-border)] pb-4">
              <p className="font-semibold text-[var(--aja-text)]">Communication Consent</p>
              <div className="grid grid-cols-2 gap-2">
                <Checkbox
                  label="Phone Allowed"
                  checked={selectedCustomer.consent.phoneAllowed}
                  onChange={(e) => updateCustomerConsent(selectedCustomer.customerId, { phoneAllowed: e.target.checked })}
                />
                <Checkbox
                  label="WhatsApp Allowed"
                  checked={selectedCustomer.consent.whatsappAllowed}
                  onChange={(e) => updateCustomerConsent(selectedCustomer.customerId, { whatsappAllowed: e.target.checked })}
                />
                <Checkbox
                  label="SMS Allowed"
                  checked={selectedCustomer.consent.smsAllowed}
                  onChange={(e) => updateCustomerConsent(selectedCustomer.customerId, { smsAllowed: e.target.checked })}
                />
                <Checkbox
                  label="Email Allowed"
                  checked={selectedCustomer.consent.emailAllowed}
                  onChange={(e) => updateCustomerConsent(selectedCustomer.customerId, { emailAllowed: e.target.checked })}
                />
              </div>
            </div>

            {/* Authorized Document Metadata */}
            <div className="space-y-2 border-b border-[var(--aja-border)] pb-4">
              <p className="font-semibold text-[var(--aja-text)]">
                Authorized Document References ({selectedCustomer.documents.length})
              </p>
              <p className="text-[11px] text-[var(--aja-text-muted)]">
                Metadata references only. Binary KYC/customer document upload is disabled on Firebase Spark (no public file storage used).
              </p>
              {selectedCustomer.documents.map((d) => (
                <div key={d.id} className="flex items-center justify-between rounded border border-[var(--aja-border)] px-2.5 py-1.5">
                  <span className="inline-flex items-center gap-1.5 text-[var(--aja-text)]">
                    <FileText className="h-3.5 w-3.5 text-[var(--aja-accent)]" />
                    {d.label} · <span className="font-mono text-[10px] text-[var(--aja-text-muted)]">{d.fileName}</span>
                  </span>
                  <span className="font-mono text-[10px] text-[var(--aja-text-subtle)]">{d.uploadedAt}</span>
                </div>
              ))}
              {activeRole !== 'CUSTOMER' && (
                <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
                  <Input
                    placeholder="Document label (e.g. KYC Ref)"
                    value={docLabel}
                    onChange={(e) => setDocLabel(e.target.value)}
                  />
                  <Input
                    placeholder="Filename (e.g. pan-ref.pdf)"
                    value={docFileName}
                    onChange={(e) => setDocFileName(e.target.value)}
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const res = addCustomerDocumentMeta(selectedCustomer.customerId, docLabel, docFileName, 'application/pdf');
                      if (res.ok) {
                        setDocLabel('');
                        setDocFileName('');
                      }
                    }}
                  >
                    Record Document Reference
                  </Button>
                </div>
              )}
            </div>

            {/* Recent Interaction History */}
            <div className="space-y-2 border-b border-[var(--aja-border)] pb-4">
              <p className="font-semibold text-[var(--aja-text)]">Recent Customer Interactions</p>
              {interactions
                .filter((i) => i.customerId === selectedCustomer.customerId)
                .slice(0, 5)
                .map((i) => (
                  <div key={i.id} className="rounded border border-[var(--aja-border)]/70 p-2">
                    <p className="font-medium text-[var(--aja-text)]">{i.summary}</p>
                    <p className="mt-0.5 font-mono text-[10px] text-[var(--aja-text-subtle)]">
                      {i.timestamp.slice(0, 16).replace('T', ' ')} · {i.actorName} ({i.actorRole})
                    </p>
                  </div>
                ))}
            </div>

            {/* Archive / Restore Controls */}
            {(activeRole === 'CHAIRMAN' || activeRole === 'SENIOR_MANAGEMENT' || activeRole === 'MANAGER') && (
              <div className="space-y-2">
                {!selectedCustomer.archived ? (
                  <>
                    <Input
                      label="Archive Reason (Retains Audit History)"
                      value={archiveReason}
                      onChange={(e) => setArchiveReason(e.target.value)}
                      placeholder="e.g. Duplicate profile verified or inactive > 180 days"
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      leftIcon={<Archive className="h-3.5 w-3.5" />}
                      onClick={() => {
                        const res = archiveCustomer(selectedCustomer.customerId, archiveReason);
                        if (!res.ok) setFeedback({ tone: 'error', text: res.error ?? 'Archive failed.' });
                        else {
                          setArchiveReason('');
                          setSelectedId(null);
                        }
                      }}
                    >
                      Archive Customer
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                    onClick={() => {
                      restoreCustomer(selectedCustomer.customerId, 'Restored by authorized management');
                      setSelectedId(null);
                    }}
                  >
                    Restore Archived Customer
                  </Button>
                )}
              </div>
            )}

            <div className="flex items-center gap-1.5 text-[11px] text-[var(--aja-text-subtle)]">
              <UserCheck className="h-3.5 w-3.5" />
              <span>Linked Leads: {selectedCustomer.linkedLeadIds.join(', ') || 'None'}</span>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
