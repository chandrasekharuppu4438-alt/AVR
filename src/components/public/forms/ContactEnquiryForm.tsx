import React, { useEffect, useState } from 'react';
import { CheckCircle2, ShieldAlert } from 'lucide-react';
import { useAjaStore } from '../../../context/AjaStoreContext';
import { useFirebaseAuth } from '../../../context/FirebaseAuthContext';
import { ENQUIRY_CATEGORIES } from '../../../data/chapter4PublicContent';
import {
  EnquiryValidationErrors,
  MAX_ENQUIRY_MESSAGE_LENGTH,
  buildEnquiryFingerprint,
  validateEnquiryForm,
} from '../../../lib/enquiryValidation';
import { Button, Checkbox, Input, Select, Textarea } from '../../ui';

export interface EnquiryConfirmationData {
  leadId: string;
  customerName: string;
  category: string;
  ventureName: string;
  plotNumber?: string;
  submittedAt: string;
  storageMode: 'SIGNED_IN_SYNC_READY' | 'LOCAL_DEMO_QUEUE';
}

interface ContactEnquiryFormProps {
  defaultCategory?: string;
  defaultVentureId?: string;
  defaultPlotNumber?: string;
  onSuccess?: (confirmation: EnquiryConfirmationData) => void;
}

const recentSubmissions = new Map<string, number>();
const DUPLICATE_WINDOW_MS = 60_000;

export function ContactEnquiryForm({
  defaultCategory = ENQUIRY_CATEGORIES[0],
  defaultVentureId,
  defaultPlotNumber,
  onSuccess,
}: ContactEnquiryFormProps) {
  const { ventures, submitLead } = useAjaStore();
  const { user } = useFirebaseAuth();

  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [category, setCategory] = useState(defaultCategory);
  const [ventureId, setVentureId] = useState(defaultVentureId ?? ventures[0]?.id ?? '');
  const [message, setMessage] = useState('');
  const [consent, setConsent] = useState(false);

  const [errors, setErrors] = useState<EnquiryValidationErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [inlineConfirmation, setInlineConfirmation] = useState<EnquiryConfirmationData | null>(null);

  useEffect(() => {
    setCategory(defaultCategory);
  }, [defaultCategory]);

  useEffect(() => {
    if (defaultVentureId) setVentureId(defaultVentureId);
  }, [defaultVentureId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);

    const payload = {
      fullName,
      mobile,
      email,
      category,
      ventureId,
      plotNumber: defaultPlotNumber,
      message,
      consent,
    };

    const validation = validateEnquiryForm(payload);
    setErrors(validation);
    if (Object.keys(validation).length > 0) return;

    const fingerprint = buildEnquiryFingerprint(payload);
    const lastTime = recentSubmissions.get(fingerprint);
    if (lastTime && Date.now() - lastTime < DUPLICATE_WINDOW_MS) {
      setFormError(
        'This exact enquiry was just submitted. Please wait a minute before sending another request.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const selectedVenture = ventures.find((v) => v.id === ventureId) ?? ventures[0];
      const lead = submitLead({
        customerName: fullName.trim(),
        mobile: mobile.trim(),
        email: email.trim(),
        ventureId: selectedVenture?.id ?? ventureId,
        plotNumber: defaultPlotNumber,
        budget: 0,
        source: category === 'Advisor / Agent Application' ? 'AGENT_APPLICATION' : 'WEBSITE',
        notes: `[${category}] ${message.trim() || 'Requested advisory callback and layout details.'}`.slice(0, MAX_ENQUIRY_MESSAGE_LENGTH),
      });

      recentSubmissions.set(fingerprint, Date.now());
      const confirmation: EnquiryConfirmationData = {
        leadId: lead.leadId,
        customerName: lead.customerName,
        category,
        ventureName: selectedVenture?.name ?? 'AJA Venture Portfolio',
        plotNumber: defaultPlotNumber,
        submittedAt: new Date().toISOString(),
        storageMode: user ? 'SIGNED_IN_SYNC_READY' : 'LOCAL_DEMO_QUEUE',
      };

      setFullName('');
      setMobile('');
      setEmail('');
      setMessage('');
      setConsent(false);
      setErrors({});
      setInlineConfirmation(confirmation);
      onSuccess?.(confirmation);
    } catch {
      setFormError('Unable to record your enquiry right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (inlineConfirmation && !onSuccess) {
    return (
      <div
        role="status"
        className="rounded-lg border border-[#1E7E5A]/50 bg-[#101318] p-6 space-y-3"
      >
        <div className="flex items-center gap-2 text-[#44B688]">
          <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
          <h3 className="font-display text-2xl text-[#F4F1EA]">Enquiry Recorded</h3>
        </div>
        <p className="text-xs leading-relaxed text-[#A9A69E]">
          Reference ID:{' '}
          <span className="font-mono font-semibold text-[#C9A45C]">
            {inlineConfirmation.leadId}
          </span>
          .{' '}
          {inlineConfirmation.storageMode === 'SIGNED_IN_SYNC_READY'
            ? 'Queued in CRM Leads and eligible for Firestore cloud sync.'
            : 'Stored in the local browser CRM queue only (not yet submitted to Firestore; sign in to sync).'}
        </p>
        <Button variant="outline" size="sm" onClick={() => setInlineConfirmation(null)}>
          Submit Another Enquiry
        </Button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="space-y-4 rounded-lg border border-white/10 bg-[#101318] p-6"
    >
      {defaultPlotNumber && (
        <div className="rounded-md border border-[#C9A45C]/40 bg-[#C9A45C]/10 px-3 py-2 text-xs text-[#F4F1EA]">
          Enquiring about Plot <span className="font-mono font-semibold text-[#C9A45C]">{defaultPlotNumber}</span>
        </div>
      )}

      {formError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-[#A63A3A]/60 bg-[#A63A3A]/10 px-3 py-2.5 text-xs text-[#F2B8B8]"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{formError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input
          label="Full Name"
          required
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="Your full name"
          error={errors.fullName}
          autoComplete="name"
        />
        <Input
          label="Mobile Number"
          required
          type="tel"
          value={mobile}
          onChange={(e) => setMobile(e.target.value)}
          placeholder="+91 98765 43210"
          error={errors.mobile}
          autoComplete="tel"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input
          label="Email Address"
          required
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          error={errors.email}
          autoComplete="email"
        />
        <Select
          label="Enquiry Category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          error={errors.category}
          options={ENQUIRY_CATEGORIES.map((c) => ({ value: c, label: c }))}
        />
      </div>

      <Select
        label="Preferred Venture"
        value={ventureId}
        onChange={(e) => setVentureId(e.target.value)}
        options={ventures.map((v) => ({ value: v.id, label: `${v.name} — ${v.location}` }))}
      />

      <div>
        <Textarea
          label={`Message (${message.length}/${MAX_ENQUIRY_MESSAGE_LENGTH})`}
          rows={3}
          maxLength={MAX_ENQUIRY_MESSAGE_LENGTH}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Share plot size preferences, facing, or preferred visit timing..."
          error={errors.message}
        />
      </div>

      <div className="space-y-1">
        <Checkbox
          label="I consent to AJA Real Estate storing this enquiry and contacting me regarding my request."
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
        />
        {errors.consent && (
          <p role="alert" className="text-[11px] text-[#E06C6C]">
            {errors.consent}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <p className="max-w-sm text-[11px] text-[#8C929C]">
          {user
            ? 'Signed-in session: enquiry added to CRM Leads and eligible for Firestore cloud sync.'
            : 'Public preview note: stored safely in the local CRM Leads queue without weakening Firestore security rules.'}
        </p>
        <Button type="submit" variant="primary" loading={submitting}>
          Submit Enquiry
        </Button>
      </div>
    </form>
  );
}
