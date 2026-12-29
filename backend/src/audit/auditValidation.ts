import {
  AUDIT_EVENT_TYPES,
  AUDIT_OUTCOMES,
  AuditCategory,
  AuditEventInput,
  AuditEventType,
  AuditOutcome,
} from './auditTypes.js';
import { auditValidationError } from './auditErrors.js';

const FORBIDDEN_METADATA_KEYS = new Set([
  'password',
  'token',
  'idtoken',
  'accesstoken',
  'refreshtoken',
  'secret',
  'privatekey',
  'apikey',
  'authorization',
  'cookie',
  'aadhaar',
  'pan',
  'cvv',
  'bankaccount',
  'serviceaccount',
]);

const SECRET_VALUE_PATTERN =
  /(BEGIN PRIVATE KEY|sk_live_|ghp_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{20,}|Bearer\s+[A-Za-z0-9._-]{16,})/i;

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const MAX_METADATA_KEYS = 20;

export function isValidAuditEventType(val: unknown): val is AuditEventType {
  return typeof val === 'string' && (AUDIT_EVENT_TYPES as readonly string[]).includes(val);
}

export function isValidAuditOutcome(val: unknown): val is AuditOutcome {
  return typeof val === 'string' && (AUDIT_OUTCOMES as readonly string[]).includes(val);
}

export function isValidAuditCategory(val: unknown): val is AuditCategory {
  return val === 'FINANCIAL' || val === 'SECURITY';
}

export function sanitizeAuditMetadata(
  raw?: Record<string, string | number | boolean | null>
): Record<string, string | number | boolean | null> {
  if (!raw) return {};
  const keys = Object.keys(raw);
  if (keys.length > MAX_METADATA_KEYS) {
    throw auditValidationError(`Metadata cannot exceed ${MAX_METADATA_KEYS} keys.`);
  }

  const clean: Record<string, string | number | boolean | null> = {};
  for (const key of keys) {
    const normalizedKey = key.trim().toLowerCase().replace(/[_-]/g, '');
    if (FORBIDDEN_METADATA_KEYS.has(normalizedKey)) {
      throw auditValidationError(`Forbidden sensitive metadata key "${key}" rejected.`);
    }
    const val = raw[key];
    if (val === undefined) continue;
    if (typeof val === 'string') {
      if (SECRET_VALUE_PATTERN.test(val)) {
        throw auditValidationError(`Sensitive token/secret pattern rejected in metadata "${key}".`);
      }
      clean[key.slice(0, 64)] = val.slice(0, 256);
    } else if (typeof val === 'number' || typeof val === 'boolean' || val === null) {
      clean[key.slice(0, 64)] = val;
    } else {
      throw auditValidationError(`Unsupported metadata value type for "${key}".`);
    }
  }
  return clean;
}

export function validateAuditEventInput(input: AuditEventInput): {
  sanitizedMetadata: Record<string, string | number | boolean | null>;
} {
  if (!isValidAuditEventType(input.eventType)) {
    throw auditValidationError(`Invalid eventType "${String(input.eventType)}".`);
  }
  if (!isValidAuditCategory(input.category)) {
    throw auditValidationError(`Invalid category "${String(input.category)}".`);
  }
  if (!isValidAuditOutcome(input.outcome)) {
    throw auditValidationError(`Invalid outcome "${String(input.outcome)}".`);
  }
  if (!input.actorUid || !VALID_ID_REGEX.test(input.actorUid)) {
    throw auditValidationError('Valid actorUid is required.');
  }
  if (!input.workspaceId || !VALID_ID_REGEX.test(input.workspaceId)) {
    throw auditValidationError('Valid workspaceId is required.');
  }
  if (!input.targetType || input.targetType.trim().length < 2 || input.targetType.length > 64) {
    throw auditValidationError('Valid targetType is required.');
  }
  if (!input.targetId || input.targetId.trim().length < 1 || input.targetId.length > 128) {
    throw auditValidationError('Valid targetId is required.');
  }
  if (!input.action || input.action.trim().length < 2 || input.action.length > 64) {
    throw auditValidationError('Valid action is required.');
  }
  if (!input.correlationId || !VALID_ID_REGEX.test(input.correlationId)) {
    throw auditValidationError('Valid correlationId is required.');
  }
  if (input.eventId !== undefined && !VALID_ID_REGEX.test(input.eventId)) {
    throw auditValidationError('Invalid eventId format.');
  }

  const sanitizedMetadata = sanitizeAuditMetadata(input.metadata);
  return { sanitizedMetadata };
}
