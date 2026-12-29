import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeAuditMetadata,
  validateAuditEventInput,
} from '../src/audit/auditValidation.js';

test('AuditValidation: Rejects invalid event types, actors, sensitive keys, and secret patterns', () => {
  assert.throws(
    () =>
      validateAuditEventInput({
        eventType: 'FAKE_EVENT' as never,
        category: 'SECURITY',
        actorUid: 'u1',
        actorRole: 'CHAIRMAN',
        workspaceId: 'ws_aja_org',
        targetType: 'BOOKING',
        targetId: 'B1',
        action: 'APPROVE',
        outcome: 'ALLOWED',
        correlationId: 'corr_12345678',
      }),
    /Invalid eventType/i
  );

  assert.throws(
    () =>
      validateAuditEventInput({
        eventType: 'AUTHORIZATION_DENIED',
        category: 'SECURITY',
        actorUid: '',
        actorRole: 'AGENT',
        workspaceId: 'ws_aja_org',
        targetType: 'ADMIN',
        targetId: 'admin',
        action: 'READ',
        outcome: 'DENIED',
        correlationId: 'corr_12345678',
      }),
    /actorUid/i
  );

  assert.throws(() => sanitizeAuditMetadata({ password: '123' }), /Forbidden sensitive metadata/i);
  assert.throws(() => sanitizeAuditMetadata({ aadhaar: '1234-5678-9012' }), /Forbidden sensitive metadata/i);
  assert.throws(() => sanitizeAuditMetadata({ pan: 'ABCDE1234F' }), /Forbidden sensitive metadata/i);
  assert.throws(
    () => sanitizeAuditMetadata({ note: 'sk_live_1234567890abcdef123456' }),
    /Sensitive token\/secret pattern/i
  );

  const safe = sanitizeAuditMetadata({ bookingId: 'BKG-1001', amountPaise: 100000 });
  assert.deepEqual(safe, { bookingId: 'BKG-1001', amountPaise: 100000 });
});
