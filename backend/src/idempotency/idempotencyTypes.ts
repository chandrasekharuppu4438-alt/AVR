export type IdempotencyStatus = 'IN_PROGRESS' | 'COMPLETED' | 'FAILED_RETRYABLE';

export interface IdempotencyRecord {
  recordId: string;
  actorUid: string;
  workspaceId: string;
  operationScope: string;
  requestFingerprint: string;
  status: IdempotencyStatus;
  attemptCount: number;
  statusCode?: number;
  responseBody?: unknown;
  failureCode?: string;
  createdAtMs: number;
  updatedAtMs: number;
  expiresAtMs: number;
}

export type IdempotencyReservationOutcome =
  | { kind: 'ACQUIRED'; record: IdempotencyRecord }
  | { kind: 'REPLAY_COMPLETED'; record: IdempotencyRecord }
  | { kind: 'IN_PROGRESS_CONFLICT'; record: IdempotencyRecord }
  | { kind: 'FINGERPRINT_MISMATCH'; record: IdempotencyRecord };

export interface IdempotencyTransaction {
  get(recordId: string): Promise<IdempotencyRecord | null>;
  create(record: IdempotencyRecord): void;
  update(recordId: string, patch: Partial<IdempotencyRecord>): void;
}

export interface IdempotencyStore {
  runTransaction<T>(fn: (tx: IdempotencyTransaction) => Promise<T>): Promise<T>;
}
