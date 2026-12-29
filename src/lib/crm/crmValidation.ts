import {
  CommunicationPreference,
  CrmLeadSource,
  Customer,
  DuplicateCandidate,
  EnrichedCrmLead,
} from '../../types/crm';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizePhone(raw: string): string {
  const digits = (raw ?? '').replace(/[^0-9]/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

export function normalizeEmail(raw: string): string {
  return (raw ?? '').trim().toLowerCase();
}

export function sanitizeCsvCell(raw: string): string {
  const trimmed = (raw ?? '').trim();
  // Prevent CSV formula injection when imported or exported
  if (/^[=+\-@\t\r]/.test(trimmed)) {
    return `'${trimmed}`;
  }
  return trimmed;
}

export interface CustomerValidationInput {
  fullName: string;
  mobile: string;
  alternateMobile?: string;
  email: string;
  city: string;
  district: string;
  budgetMin?: number;
  budgetMax?: number;
}

export function validateCustomerInput(input: CustomerValidationInput): Record<string, string> {
  const errors: Record<string, string> = {};
  const name = input.fullName.trim();
  if (name.length < 2 || name.length > 120) {
    errors.fullName = 'Full name must be between 2 and 120 characters.';
  }

  const normPhone = normalizePhone(input.mobile);
  if (normPhone.length < 10 || normPhone.length > 13) {
    errors.mobile = 'Enter a valid 10-digit mobile number.';
  }

  if (input.alternateMobile && input.alternateMobile.trim().length > 0) {
    const altPhone = normalizePhone(input.alternateMobile);
    if (altPhone.length < 10 || altPhone.length > 13) {
      errors.alternateMobile = 'Alternate mobile must be a valid 10-digit number.';
    } else if (altPhone === normPhone) {
      errors.alternateMobile = 'Alternate mobile must differ from primary mobile.';
    }
  }

  const email = normalizeEmail(input.email);
  if (email && (!EMAIL_RE.test(email) || email.length > 200)) {
    errors.email = 'Enter a valid email address.';
  }

  if (!input.city.trim()) {
    errors.city = 'City is required.';
  }
  if (!input.district.trim()) {
    errors.district = 'District is required.';
  }

  if (
    input.budgetMin !== undefined &&
    input.budgetMax !== undefined &&
    input.budgetMax > 0 &&
    input.budgetMin > input.budgetMax
  ) {
    errors.budgetMax = 'Maximum budget must be greater than or equal to minimum budget.';
  }

  return errors;
}

export interface LeadCaptureValidationInput {
  customerName: string;
  mobile: string;
  email?: string;
  ventureId: string;
  budget: number;
  crmSource: CrmLeadSource;
  notes?: string;
}

export function validateLeadCaptureInput(input: LeadCaptureValidationInput): Record<string, string> {
  const errors: Record<string, string> = {};
  if (input.customerName.trim().length < 2 || input.customerName.trim().length > 120) {
    errors.customerName = 'Customer name must be between 2 and 120 characters.';
  }
  const normPhone = normalizePhone(input.mobile);
  if (normPhone.length < 10 || normPhone.length > 13) {
    errors.mobile = 'Enter a valid 10-digit mobile number.';
  }
  if (input.email && input.email.trim()) {
    const email = normalizeEmail(input.email);
    if (!EMAIL_RE.test(email) || email.length > 200) {
      errors.email = 'Enter a valid email address.';
    }
  }
  if (!input.ventureId.trim()) {
    errors.ventureId = 'Select an interested venture.';
  }
  if (!Number.isFinite(input.budget) || input.budget < 0 || input.budget > 1_000_000_000) {
    errors.budget = 'Budget must be between ₹0 and ₹100 Cr.';
  }
  if (input.notes && input.notes.length > 500) {
    errors.notes = 'Notes cannot exceed 500 characters.';
  }
  return errors;
}

/**
 * Detects potential duplicate customers using normalized phone, email, and name.
 * Surfaces matches for manual staff review — NEVER merges automatically.
 */
export function findCustomerDuplicates(
  candidate: { fullName?: string; mobile?: string; email?: string; excludeCustomerId?: string },
  existingCustomers: Customer[]
): DuplicateCandidate[] {
  const targetPhone = normalizePhone(candidate.mobile ?? '');
  const targetEmail = normalizeEmail(candidate.email ?? '');
  const targetName = (candidate.fullName ?? '').trim().toLowerCase();

  const matches: DuplicateCandidate[] = [];
  for (const c of existingCustomers) {
    if (candidate.excludeCustomerId && c.customerId === candidate.excludeCustomerId) continue;
    const matchedFields: ('PHONE' | 'EMAIL' | 'NAME')[] = [];

    if (
      targetPhone.length >= 10 &&
      (c.normalizedMobile === targetPhone ||
        (c.alternateMobile && normalizePhone(c.alternateMobile) === targetPhone))
    ) {
      matchedFields.push('PHONE');
    }
    if (targetEmail && c.normalizedEmail && c.normalizedEmail === targetEmail) {
      matchedFields.push('EMAIL');
    }
    if (targetName.length >= 4 && c.fullName.trim().toLowerCase() === targetName) {
      matchedFields.push('NAME');
    }

    if (matchedFields.length > 0) {
      matches.push({
        entityType: 'CUSTOMER',
        recordId: c.customerId,
        displayName: c.fullName,
        mobile: c.mobile,
        email: c.email,
        matchedFields,
        confidence: matchedFields.includes('PHONE') || matchedFields.includes('EMAIL') ? 'HIGH' : 'MEDIUM',
      });
    }
  }
  return matches;
}

/**
 * Detects potential duplicate leads using normalized phone, email, and venture match.
 */
export function findLeadDuplicates(
  candidate: { customerName?: string; mobile?: string; email?: string; ventureId?: string; excludeLeadId?: string },
  existingLeads: EnrichedCrmLead[]
): DuplicateCandidate[] {
  const targetPhone = normalizePhone(candidate.mobile ?? '');
  const targetEmail = normalizeEmail(candidate.email ?? '');
  const matches: DuplicateCandidate[] = [];

  for (const lead of existingLeads) {
    if (candidate.excludeLeadId && lead.leadId === candidate.excludeLeadId) continue;
    const matchedFields: ('PHONE' | 'EMAIL' | 'NAME')[] = [];

    if (targetPhone.length >= 10 && normalizePhone(lead.mobile) === targetPhone) {
      matchedFields.push('PHONE');
    }
    if (targetEmail && normalizeEmail(lead.email) === targetEmail) {
      matchedFields.push('EMAIL');
    }
    if (
      candidate.customerName &&
      candidate.customerName.trim().length >= 4 &&
      lead.customerName.trim().toLowerCase() === candidate.customerName.trim().toLowerCase()
    ) {
      matchedFields.push('NAME');
    }

    if (matchedFields.length > 0) {
      matches.push({
        entityType: 'LEAD',
        recordId: lead.leadId,
        displayName: lead.customerName,
        mobile: lead.mobile,
        email: lead.email,
        matchedFields,
        confidence:
          matchedFields.includes('PHONE') && (!candidate.ventureId || lead.ventureId === candidate.ventureId)
            ? 'HIGH'
            : 'MEDIUM',
      });
    }
  }
  return matches;
}

export function buildLeadIdempotencyKey(input: {
  mobile: string;
  ventureId: string;
  plotNumber?: string;
  crmSource: string;
  dateKey?: string;
}): string {
  const day = input.dateKey ?? new Date().toISOString().slice(0, 10);
  return `idem_${normalizePhone(input.mobile)}_${input.ventureId}_${input.plotNumber ?? 'any'}_${input.crmSource}_${day}`
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 96);
}

// ============================================================================
// CSV Parsing & Import Preview (Preview + Explicit Confirmation, Never Auto-Overwrite)
// ============================================================================

export function parseCsvText(rawCsv: string): { headers: string[]; rows: Record<string, string>[] } {
  const lines = rawCsv
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) return { headers: [], rows: [] };

  const parseLine = (line: string): string[] => {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    result.push(current.trim());
    return result;
  };

  const headers = parseLine(lines[0]);
  const rows: Record<string, string>[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseLine(lines[i]);
    const record: Record<string, string> = {};
    headers.forEach((h, idx) => {
      record[h] = sanitizeCsvCell(cols[idx] ?? '');
    });
    rows.push(record);
  }
  return { headers, rows };
}

export interface CsvImportPreviewRow {
  rowIndex: number;
  raw: Record<string, string>;
  mapped: Record<string, string>;
  errors: string[];
  duplicates: DuplicateCandidate[];
  willImport: boolean;
}

export interface CsvImportPreviewResult {
  entityType: 'CUSTOMER' | 'LEAD';
  headers: string[];
  totalRows: number;
  validRows: number;
  duplicateRows: number;
  errorRows: number;
  rows: CsvImportPreviewRow[];
}

export function previewCustomerCsvImport(
  rawCsv: string,
  fieldMapping: Record<string, string>,
  existingCustomers: Customer[]
): CsvImportPreviewResult {
  const { headers, rows } = parseCsvText(rawCsv);
  const seenPhones = new Set<string>();
  const previewRows: CsvImportPreviewRow[] = rows.map((raw, idx) => {
    const fullName = raw[fieldMapping.fullName ?? 'fullName'] ?? '';
    const mobile = raw[fieldMapping.mobile ?? 'mobile'] ?? '';
    const email = raw[fieldMapping.email ?? 'email'] ?? '';
    const city = raw[fieldMapping.city ?? 'city'] ?? 'Vijayawada';
    const district = raw[fieldMapping.district ?? 'district'] ?? 'NTR';
    const preferredLanguage = raw[fieldMapping.preferredLanguage ?? 'preferredLanguage'] ?? 'Telugu / English';
    const commPref = (raw[fieldMapping.communicationPreference ?? 'communicationPreference'] ?? 'PHONE').toUpperCase() as CommunicationPreference;

    const valErrors = validateCustomerInput({ fullName, mobile, email, city, district });
    const errors = Object.values(valErrors);
    const duplicates = findCustomerDuplicates({ fullName, mobile, email }, existingCustomers);

    const normPhone = normalizePhone(mobile);
    if (normPhone && seenPhones.has(normPhone)) {
      errors.push('Duplicate mobile number within the same CSV upload.');
    }
    if (normPhone) seenPhones.add(normPhone);

    return {
      rowIndex: idx + 2,
      raw,
      mapped: {
        fullName,
        mobile,
        email,
        city,
        district,
        preferredLanguage,
        communicationPreference: ['PHONE', 'WHATSAPP', 'SMS', 'EMAIL', 'IN_PERSON'].includes(commPref)
          ? commPref
          : 'PHONE',
      },
      errors,
      duplicates,
      // Never auto-overwrite existing records
      willImport: errors.length === 0 && duplicates.length === 0,
    };
  });

  return {
    entityType: 'CUSTOMER',
    headers,
    totalRows: previewRows.length,
    validRows: previewRows.filter((r) => r.willImport).length,
    duplicateRows: previewRows.filter((r) => r.duplicates.length > 0).length,
    errorRows: previewRows.filter((r) => r.errors.length > 0).length,
    rows: previewRows,
  };
}

export function previewLeadCsvImport(
  rawCsv: string,
  fieldMapping: Record<string, string>,
  existingLeads: EnrichedCrmLead[],
  defaultVentureId: string
): CsvImportPreviewResult {
  const { headers, rows } = parseCsvText(rawCsv);
  const previewRows: CsvImportPreviewRow[] = rows.map((raw, idx) => {
    const customerName = raw[fieldMapping.customerName ?? 'customerName'] ?? '';
    const mobile = raw[fieldMapping.mobile ?? 'mobile'] ?? '';
    const email = raw[fieldMapping.email ?? 'email'] ?? '';
    const ventureId = raw[fieldMapping.ventureId ?? 'ventureId'] || defaultVentureId;
    const budgetRaw = Number(raw[fieldMapping.budget ?? 'budget'] ?? 0);
    const crmSource = (raw[fieldMapping.crmSource ?? 'crmSource'] || 'CAMPAIGN').toUpperCase() as CrmLeadSource;
    const notes = raw[fieldMapping.notes ?? 'notes'] ?? '';

    const valErrors = validateLeadCaptureInput({
      customerName,
      mobile,
      email,
      ventureId,
      budget: Number.isFinite(budgetRaw) ? budgetRaw : 0,
      crmSource,
      notes,
    });
    const errors = Object.values(valErrors);
    const duplicates = findLeadDuplicates({ customerName, mobile, email, ventureId }, existingLeads);

    return {
      rowIndex: idx + 2,
      raw,
      mapped: {
        customerName,
        mobile,
        email,
        ventureId,
        budget: String(Number.isFinite(budgetRaw) ? budgetRaw : 0),
        crmSource,
        notes,
      },
      errors,
      duplicates,
      willImport: errors.length === 0 && duplicates.length === 0,
    };
  });

  return {
    entityType: 'LEAD',
    headers,
    totalRows: previewRows.length,
    validRows: previewRows.filter((r) => r.willImport).length,
    duplicateRows: previewRows.filter((r) => r.duplicates.length > 0).length,
    errorRows: previewRows.filter((r) => r.errors.length > 0).length,
    rows: previewRows,
  };
}
