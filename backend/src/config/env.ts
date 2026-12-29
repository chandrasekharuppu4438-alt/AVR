export type BackendNodeEnv = 'development' | 'test' | 'staging' | 'production';

export interface BackendEnvConfig {
  nodeEnv: BackendNodeEnv;
  port: number;
  firebaseProjectId: string;
  firestoreDatabaseId: string;
  orgWorkspaceId: string;
  allowedCorsOrigins: string[];
  rateLimitWindowMs: number;
  rateLimitMaxRequests: number;
}

const VALID_ENVS: readonly BackendNodeEnv[] = ['development', 'test', 'staging', 'production'];

export function parseBackendEnv(raw: Record<string, string | undefined>): BackendEnvConfig {
  const nodeEnvRaw = (raw.NODE_ENV ?? 'development').trim() as BackendNodeEnv;
  if (!VALID_ENVS.includes(nodeEnvRaw)) {
    throw new Error(`Invalid NODE_ENV "${nodeEnvRaw}". Must be one of: ${VALID_ENVS.join(', ')}.`);
  }

  const port = Number(raw.PORT ?? 8080);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT "${String(raw.PORT)}". Must be an integer between 1 and 65535.`);
  }

  const firebaseProjectId = (raw.FIREBASE_PROJECT_ID ?? '').trim();
  if (!firebaseProjectId || !/^[a-z0-9-]+$/.test(firebaseProjectId)) {
    throw new Error('FIREBASE_PROJECT_ID is required and must be a valid Firebase project ID.');
  }

  const firestoreDatabaseId = (raw.FIRESTORE_DATABASE_ID ?? '(default)').trim() || '(default)';

  const orgWorkspaceId = (raw.ORG_WORKSPACE_ID ?? 'ws_aja_org').trim();
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(orgWorkspaceId)) {
    throw new Error('ORG_WORKSPACE_ID is invalid.');
  }

  const corsRaw = (raw.ALLOWED_CORS_ORIGINS ?? '').trim();
  const allowedCorsOrigins = corsRaw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (allowedCorsOrigins.length === 0) {
    throw new Error('ALLOWED_CORS_ORIGINS must specify at least one explicit origin.');
  }
  if (allowedCorsOrigins.includes('*')) {
    throw new Error('Wildcard "*" is forbidden in ALLOWED_CORS_ORIGINS.');
  }
  for (const origin of allowedCorsOrigins) {
    try {
      const parsed = new URL(origin);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new Error('Invalid protocol');
      }
    } catch {
      throw new Error(`Invalid origin in ALLOWED_CORS_ORIGINS: "${origin}".`);
    }
  }

  const rateLimitWindowMs = Number(raw.RATE_LIMIT_WINDOW_MS ?? 60000);
  const rateLimitMaxRequests = Number(raw.RATE_LIMIT_MAX_REQUESTS ?? 120);
  if (!Number.isFinite(rateLimitWindowMs) || rateLimitWindowMs < 1000) {
    throw new Error('RATE_LIMIT_WINDOW_MS must be >= 1000.');
  }
  if (!Number.isInteger(rateLimitMaxRequests) || rateLimitMaxRequests < 1) {
    throw new Error('RATE_LIMIT_MAX_REQUESTS must be a positive integer.');
  }

  return {
    nodeEnv: nodeEnvRaw,
    port,
    firebaseProjectId,
    firestoreDatabaseId,
    orgWorkspaceId,
    allowedCorsOrigins,
    rateLimitWindowMs,
    rateLimitMaxRequests,
  };
}
