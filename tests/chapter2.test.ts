import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  CHAPTER_2_META,
  CHAPTER_2_SUBMODULES,
  DATA_OWNERSHIP_MAP,
  DEC04_COMPARISON_MATRIX,
  RBAC_MATRIX,
  SECURITY_CONTROLS,
} from '../src/data/chapter2Architecture.ts';
import {
  API_DESIGN_CONVENTIONS,
  API_DOMAINS,
  API_V1_ENDPOINTS,
} from '../src/lib/apiContract.ts';
import { PENDING_BUSINESS_DECISIONS } from '../src/lib/businessRules.ts';
import {
  CONFIG_VAR_SPECS,
  isPlaceholderValue,
  validateEnvironmentConfig,
  validateFirebaseConfigObject,
} from '../src/lib/configValidation.ts';

test('Chapter 2 contains exactly 9 complete submodules (2.1–2.9)', () => {
  assert.equal(CHAPTER_2_SUBMODULES.length, 9);
  CHAPTER_2_SUBMODULES.forEach((sub, idx) => {
    assert.equal(sub.code, `2.${idx + 1}`);
    assert.ok(sub.title.length > 5);
    assert.ok(sub.keyPoints.length >= 3);
    assert.ok(sub.deliverable.length > 5);
    assert.equal(sub.status, 'COMPLETE');
  });
});

test('DEC-04 is resolved as FIREBASE_FIRST while DEC-01 to DEC-03 remain pending owner confirmation', () => {
  assert.equal(CHAPTER_2_META.dec04Decision, 'FIREBASE_FIRST');
  assert.match(CHAPTER_2_META.authoritativeDatabase, /Firestore/i);
  assert.ok(DEC04_COMPARISON_MATRIX.length >= 6);

  const byId = Object.fromEntries(PENDING_BUSINESS_DECISIONS.map((d) => [d.id, d]));
  assert.equal(byId['DEC-04'].status, 'RESOLVED');
  assert.equal(byId['DEC-01'].status, 'PENDING_CONFIRMATION');
  assert.equal(byId['DEC-02'].status, 'PENDING_CONFIRMATION');
  assert.equal(byId['DEC-03'].status, 'PENDING_CONFIRMATION');
});

test('API contract covers all 13 required /api/v1/* domains with valid boundaries', () => {
  assert.equal(API_DESIGN_CONVENTIONS.basePrefix, '/api/v1');
  assert.equal(API_DOMAINS.length, 13);

  const expectedDomains = [
    'Auth',
    'Users',
    'Ventures',
    'Plots',
    'Bookings',
    'Payments',
    'Leads',
    'Agents',
    'Hierarchy',
    'Commissions',
    'Payouts',
    'Reports',
    'AI',
  ];
  assert.deepEqual([...API_DOMAINS], expectedDomains);

  const covered = new Set(API_V1_ENDPOINTS.map((e) => e.domain));
  expectedDomains.forEach((domain) => {
    assert.ok(covered.has(domain), `Missing endpoint spec for domain: ${domain}`);
  });
  API_V1_ENDPOINTS.forEach((ep) => {
    assert.ok(ep.path.startsWith('/api/v1/'), `Non-versioned path: ${ep.path}`);
    assert.ok(
      ['DIRECT_FIRESTORE_SAFE', 'BACKEND_REQUIRED', 'HYBRID_READ_SERVER_WRITE'].includes(ep.boundary)
    );
  });
});

test('Sensitive financial, privilege, hierarchy, and AI gateway routes require trusted backend', () => {
  const mustBeBackend = ['AUTH-02', 'PLT-02', 'BKG-02', 'PAY-02', 'HRC-02', 'COM-02', 'PYO-01', 'AI-01'];
  const byId = Object.fromEntries(API_V1_ENDPOINTS.map((e) => [e.id, e]));
  mustBeBackend.forEach((id) => {
    assert.ok(byId[id], `Missing critical endpoint: ${id}`);
    assert.equal(byId[id].boundary, 'BACKEND_REQUIRED', `${id} must be BACKEND_REQUIRED`);
    assert.equal(byId[id].requiresAuditLog, true, `${id} must require audit logging`);
  });
  assert.match(API_DESIGN_CONVENTIONS.aiFinancialRule, /NEVER write/i);
});

test('RBAC matrix enforces non-self approval, tenant isolation, and immutable audit logs', () => {
  const joinedNotes = RBAC_MATRIX.map((r) => r.forbiddenNote).join(' | ');
  assert.match(joinedNotes, /Cross-member/i);
  assert.match(joinedNotes, /Self-payout|Self-verification/i);
  assert.match(joinedNotes, /Self-hierarchy/i);
  assert.match(joinedNotes, /Append-only/i);
  assert.match(joinedNotes, /AI approval/i);
  assert.match(joinedNotes, /CC commission/i);
});

test('Data ownership map covers core workspace hierarchy and ledger retention rules', () => {
  const entities = new Set(DATA_OWNERSHIP_MAP.map((e) => e.entity));
  ['UserProfile', 'AdminMarker', 'Workspace', 'VentureRecord', 'LeadRecord', 'BookingRecord', 'PaymentRecord', 'CommissionRecord', 'AuditLogRecord'].forEach((name) => {
    assert.ok(entities.has(name), `Missing entity ownership entry: ${name}`);
  });
  const payment = DATA_OWNERSHIP_MAP.find((e) => e.entity === 'PaymentRecord');
  const commission = DATA_OWNERSHIP_MAP.find((e) => e.entity === 'CommissionRecord');
  const audit = DATA_OWNERSHIP_MAP.find((e) => e.entity === 'AuditLogRecord');
  assert.match(payment?.deletionPolicy ?? '', /NEVER DELETE/i);
  assert.match(commission?.deletionPolicy ?? '', /NEVER DELETE/i);
  assert.match(audit?.deletionPolicy ?? '', /NEVER DELETE/i);
});

test('Security controls keep AI financial boundary and secret hygiene active', () => {
  const aiCtrl = SECURITY_CONTROLS.find((c) => c.layer === 'AI_BOUNDARY');
  assert.ok(aiCtrl);
  assert.equal(aiCtrl.implementationState, 'ACTIVE');
});

test('.env.example contains placeholders only and no live secrets or private keys', () => {
  const envPath = path.resolve(process.cwd(), '.env.example');
  const content = fs.readFileSync(envPath, 'utf8');
  assert.ok(content.includes('GEMINI_API_KEY="MY_GEMINI_API_KEY"'));
  assert.ok(content.includes('VITE_FIREBASE_PROJECT_ID=ajarealventures'));
  assert.ok(content.includes('VITE_FIREBASE_AUTH_DOMAIN=ajarealventures.firebaseapp.com'));
  assert.ok(content.includes('VITE_FIREBASE_API_KEY='));
  assert.ok(content.includes('VITE_FIREBASE_DATABASE_URL='));
  assert.ok(!/AIza[0-9A-Za-z\-_]{35}/.test(content), 'Real Google API key detected in .env.example');
  assert.ok(!/-----BEGIN (RSA |EC )?PRIVATE KEY-----/.test(content), 'Private key detected in .env.example');
  assert.ok(!/sk-[0-9A-Za-z]{20,}/.test(content), 'Secret token detected in .env.example');
});

test('All 10 required Chapter 2 docs/*.md files exist and are non-empty', () => {
  const requiredDocs = [
    'docs/ARCHITECTURE_OVERVIEW.md',
    'docs/FRONTEND_ARCHITECTURE.md',
    'docs/BACKEND_ARCHITECTURE.md',
    'docs/DATABASE_ARCHITECTURE.md',
    'docs/API_ARCHITECTURE.md',
    'docs/AUTHENTICATION_AUTHORIZATION.md',
    'docs/CLOUD_INFRASTRUCTURE.md',
    'docs/SECURITY_SCALABILITY.md',
    'docs/DECISION_REGISTER.md',
    'docs/ARCHITECTURE_DIAGRAM.md',
  ];
  requiredDocs.forEach((rel) => {
    const abs = path.resolve(process.cwd(), rel);
    assert.ok(fs.existsSync(abs), `Missing required documentation file: ${rel}`);
    const stat = fs.statSync(abs);
    assert.ok(stat.size > 400, `Documentation file appears too small: ${rel} (${stat.size} bytes)`);
  });
});

test('firebase-blueprint.json continues to exclude CC from CommissionRecord.rank enum', () => {
  const bpPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
  const bp = JSON.parse(fs.readFileSync(bpPath, 'utf8'));
  const rankEnum: string[] = bp.entities.CommissionRecord.properties.rank.enum;
  assert.ok(Array.isArray(rankEnum));
  assert.ok(!rankEnum.includes('CC'), 'CC must remain excluded from CommissionRecord.rank enum');
});

test('configValidation flags placeholders without blocking preview development', () => {
  const report = validateEnvironmentConfig(
    {
      GEMINI_API_KEY: 'MY_GEMINI_API_KEY',
      APP_URL: 'MY_APP_URL',
      VITE_FIREBASE_PROJECT_ID: 'MY_PROJECT_ID',
      EMAIL_FROM_ADDRESS: 'no-reply@example.com',
    },
    'development'
  );
  assert.equal(report.readyForPreview, true);
  assert.equal(report.readyForProduction, false);
  assert.equal(report.placeholderCount, 4);
  assert.ok(report.warnings.length > 0);
  assert.equal(report.errors.length, 0);
  assert.equal(isPlaceholderValue('MY_GEMINI_API_KEY'), true);
  assert.equal(isPlaceholderValue('remixed-project-id'), true);
  assert.equal(isPlaceholderValue('ajarealventures'), false);
});

test('configValidation emits clear production error messages for missing required keys', () => {
  const report = validateEnvironmentConfig({}, 'production');
  assert.equal(report.readyForProduction, false);
  assert.ok(report.errors.some((e) => e.includes('APP_URL') && e.includes('REQUIRED FOR PRODUCTION')));
  assert.ok(report.errors.some((e) => e.includes('API_BASE_URL') && e.includes('REQUIRED FOR PRODUCTION')));
  assert.ok(report.errors.some((e) => e.includes('VITE_FIREBASE_APP_CHECK_SITE_KEY')));
});

test('configValidation never echoes raw secret values in messages', () => {
  const syntheticToken = 'test-sentinel-value-do-not-leak-98765';
  const report = validateEnvironmentConfig({ GEMINI_API_KEY: syntheticToken }, 'development');
  const item = report.items.find((i) => i.key === 'GEMINI_API_KEY');
  assert.ok(item);
  assert.equal(item.status, 'CONFIGURED');
  assert.ok(!item.message.includes(syntheticToken), 'Secret value must never appear in report output');
  assert.match(item.message, /value hidden/i);
});

test('CONFIG_VAR_SPECS aligns with every key documented in .env.example', () => {
  const envContent = fs.readFileSync(path.resolve(process.cwd(), '.env.example'), 'utf8');
  CONFIG_VAR_SPECS.forEach((spec) => {
    assert.ok(
      envContent.includes(`${spec.key}=`),
      `Config validator key missing from .env.example: ${spec.key}`
    );
  });
});

test('validateFirebaseConfigObject validates Spark-compatible ajarealventures config without requiring storageBucket', () => {
  const validRes = validateFirebaseConfigObject({
    apiKey: 'AIzaSyTestValidWebKey1234567890abcdef',
    authDomain: 'ajarealventures.firebaseapp.com',
    projectId: 'ajarealventures',
    messagingSenderId: '720894417345',
    appId: '1:720894417345:web:bca380a3225f645a403740',
    firestoreDatabaseId: '(default)',
  });
  assert.equal(validRes.valid, true);
  assert.equal(validRes.missingKeys.length, 0);
  assert.equal(validRes.placeholderKeys.length, 0);

  const badRes = validateFirebaseConfigObject({
    projectId: 'remixed-project-id',
    authDomain: 'ajarealventures. firebaseapp.com',
  });
  assert.equal(badRes.valid, false);
  assert.ok(badRes.placeholderKeys.includes('projectId'));
  assert.ok(badRes.missingKeys.includes('apiKey'));
  assert.ok(badRes.errors.some((e) => e.includes('whitespace')));
});
