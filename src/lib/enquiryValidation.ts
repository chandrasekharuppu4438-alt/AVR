export interface EnquiryFormValues {
  fullName: string;
  mobile: string;
  email: string;
  category: string;
  ventureId: string;
  plotNumber?: string;
  message: string;
  consent: boolean;
}

export interface EnquiryValidationErrors {
  fullName?: string;
  mobile?: string;
  email?: string;
  category?: string;
  message?: string;
  consent?: string;
}

const MOBILE_REGEX = /^[+]?[0-9\s-]{8,15}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const MAX_ENQUIRY_MESSAGE_LENGTH = 500;

export function validateEnquiryForm(values: EnquiryFormValues): EnquiryValidationErrors {
  const errors: EnquiryValidationErrors = {};

  const name = values.fullName.trim();
  if (name.length < 2) {
    errors.fullName = 'Please enter your full name (at least 2 characters).';
  } else if (name.length > 120) {
    errors.fullName = 'Full name must be 120 characters or fewer.';
  }

  const digitsOnly = values.mobile.replace(/[^0-9]/g, '');
  if (!MOBILE_REGEX.test(values.mobile.trim()) || digitsOnly.length < 10 || digitsOnly.length > 13) {
    errors.mobile = 'Enter a valid 10-digit mobile number (optional country code allowed).';
  }

  const email = values.email.trim();
  if (!email) {
    errors.email = 'Please enter your email address.';
  } else if (!EMAIL_REGEX.test(email) || email.length > 200) {
    errors.email = 'Enter a valid email address (e.g. name@example.com).';
  }

  if (!values.category.trim()) {
    errors.category = 'Select an enquiry category.';
  }

  const msg = values.message.trim();
  if (msg.length > MAX_ENQUIRY_MESSAGE_LENGTH) {
    errors.message = `Message must not exceed ${MAX_ENQUIRY_MESSAGE_LENGTH} characters.`;
  }

  if (!values.consent) {
    errors.consent = 'Please confirm consent so our advisory desk can respond to your enquiry.';
  }

  return errors;
}

export function buildEnquiryFingerprint(values: EnquiryFormValues): string {
  const normalizedPhone = values.mobile.replace(/[^0-9]/g, '');
  return [
    values.fullName.trim().toLowerCase(),
    normalizedPhone,
    values.category.trim().toLowerCase(),
    values.ventureId,
    values.plotNumber ?? '',
  ].join('|');
}
