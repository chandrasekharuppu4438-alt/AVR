import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createAuditService,
  resolveAuditCollectionPath,
} from '../src/audit/auditService.js';
import { AuditStore, PersistedAuditEvent } from '../src/audit/auditTypes.js';

function createInMemoryAuditStore(): AuditStore & {
  docs: Map<string, PersistedAuditEvent>;
} {
  const docs = new Map<string, PersistedAuditEvent>();
  return {
    docs,
    async createAppendOnly({ collectionPath, eventId, record }) {
      const fullPath = `${collectionPath}/${eventId}`;
      if (docs.has(fullPath)) return 'ALREADY_EXISTS';
      docs.set(fullPath, record);
      return 'CREATED';
    },
    serverTimestamp() {
      return { _serverTimestamp: '2026-12-29T00:00:00Z' };
    },
  };
}

test('AuditService: Append-only creation, workspace paths, duplicate safety, and no update/delete', async () => {
  const store = createInMemoryAuditStore();
  const auditService = createAuditService(store);

  assert.equal(
    resolveAuditCollectionPath('ws_aja_org', 'FINANCIAL'),
    'workspaces/ws_aja_org/financialAuditLogs'
  );
  assert.equal(
    resolveAuditCollectionPath('ws_aja_org', 'SECURITY'),
    'workspaces/ws_aja_org/securityAuditLogs'
  );

  // Verify update/delete methods do not exist on auditService
  assert.equal('updateAuditEvent' in auditService, false);
  assert.equal('deleteAuditEvent' in auditService, false);

  const first = await auditService.recordAuditEvent({
    eventType: 'PAYMENT_VERIFIED',
    category: 'FINANCIAL',
    actorUid: 'chair_1',
    actorRole: 'CHAIRMAN',
    workspaceId: 'ws_aja_org',
    targetType: 'PAYMENT',
    targetId: 'PAY-1001',
    action: 'VERIFY_PAYMENT',
    outcome: 'ALLOWED',
    correlationId: 'corr_12345678',
    idempotencyRecordId: 'idem_hash_1',
    metadata: { amountPaise: 500000 },
  });

  assert.equal(first.status, 'CREATED');
  assert.deepEqual(first.event.timestamp, { _serverTimestamp: '2026-12-29T00:00:00Z' });
  assert.equal(first.event.correlationId, 'corr_12345678');

  // Duplicate event is safely detected and never overwrites existing record
  const dup = await auditService.recordAuditEvent({
    eventType: 'PAYMENT_VERIFIED',
    category: 'FINANCIAL',
    actorUid: 'chair_1',
    actorRole: 'CHAIRMAN',
    workspaceId: 'ws_aja_org',
    targetType: 'PAYMENT',
    targetId: 'PAY-1001',
    action: 'VERIFY_PAYMENT',
    outcome: 'ALLOWED',
    correlationId: 'corr_12345678',
    idempotencyRecordId: 'idem_hash_1',
    metadata: { amountPaise: 999999 },
  });
  assert.equal(dup.status, 'ALREADY_EXISTS');

  await assert.rejects(
    () =>
      auditService.recordAuditEvent(
        {
          eventType: 'PAYMENT_VERIFIED',
          category: 'FINANCIAL',
          actorUid: 'chair_1',
          actorRole: 'CHAIRMAN',
          workspaceId: 'ws_aja_org',
          targetType: 'PAYMENT',
          targetId: 'PAY-1001',
          action: 'VERIFY_PAYMENT',
          outcome: 'ALLOWED',
          correlationId: 'corr_12345678',
          idempotencyRecordId: 'idem_hash_1',
        },
        { rejectDuplicate: true }
      ),
    /already exists/i
  );
});
