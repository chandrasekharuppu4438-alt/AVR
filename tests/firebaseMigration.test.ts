import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

// Load local .env.local if present so Firebase initialization tests verify the real new project configuration
const envLocalPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envLocalPath)) {
  dotenv.config({ path: envLocalPath });
}

import { getApps } from 'firebase/app';
import { getRuntimeFirebaseConfig } from '../src/lib/firebaseConfig';
import { validateFirebaseConfigObject } from '../src/lib/configValidation';
import { getCloudStorageAdapterStatus } from '../src/lib/booking/bookingDocumentService';

function collectFiles(dir: string, exts: string[]): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (['node_modules', '.git', 'dist', 'build', '.aistudio'].includes(entry.name)) continue;
      results.push(...collectFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

test('Migration 1: Old Firebase config files (firebase-applet-config.json and HHH.ts) are removed', () => {
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'firebase-applet-config.json')), false);
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'HHH.ts')), false);
});

test('Migration 2: Zero old Firebase project identifiers remain in src/ or firestore.rules', () => {
  const forbidden = [
    'protean-cairn-24flp',
    'ai-studio-ajarealestate-c985159f-cf25-4c3f-8ac0-b0099a3d8111',
    '869453373105',
    '132158765246',
    'firebase-applet-config.json',
    'chandrasekharuppu4438@gmail.com',
  ];

  const targets = [
    ...collectFiles(path.resolve(process.cwd(), 'src'), ['.ts', '.tsx', '.js', '.json']),
    path.resolve(process.cwd(), 'firestore.rules'),
  ];

  for (const file of targets) {
    const text = fs.readFileSync(file, 'utf8');
    for (const token of forbidden) {
      assert.equal(
        text.includes(token),
        false,
        `Forbidden old reference "${token}" still found in ${path.relative(process.cwd(), file)}`
      );
    }
  }
});

test('Migration 3: Zero Firebase Storage or Realtime Database SDK imports exist in src/', () => {
  const srcFiles = collectFiles(path.resolve(process.cwd(), 'src'), ['.ts', '.tsx']);
  for (const file of srcFiles) {
    const text = fs.readFileSync(file, 'utf8');
    assert.equal(
      /from ['"]firebase\/storage['"]/.test(text),
      false,
      `firebase/storage must not be imported on Spark (${file})`
    );
    assert.equal(
      /from ['"]firebase\/database['"]/.test(text),
      false,
      `firebase/database must not be imported while RTDB is locked/unused (${file})`
    );
  }
});

test('Migration 4: New Firebase project (ajarealventures) initializes once with (default) Firestore and Spark guards', async () => {
  const cfg = getRuntimeFirebaseConfig();
  assert.equal(cfg.storageEnabled, false);
  assert.equal(cfg.realtimeDatabaseEnabled, false);
  assert.equal(cfg.storageBucket, undefined);
  assert.equal(cfg.firestoreDatabaseId, '(default)');

  if (fs.existsSync(envLocalPath)) {
    assert.equal(cfg.projectId, 'ajarealventures');
    assert.equal(cfg.authDomain, 'ajarealventures.firebaseapp.com');
    assert.equal(cfg.databaseURL, '');
    const validation = validateFirebaseConfigObject(cfg);
    assert.equal(validation.valid, true, validation.errors.join('; '));
  }

  // Dynamic import after dotenv ensures firebase.ts reads .env.local and enforces singleton app init
  const fb = await import('../src/lib/firebase');
  assert.ok(fb.app);
  assert.ok(fb.db);
  assert.ok(fb.auth);
  assert.ok(fb.googleProvider);
  assert.equal(getApps().length, 1, 'Firebase app must be initialized exactly once (singleton)');
  assert.equal(fb.FIREBASE_META.databaseId, '(default)');
  assert.equal(fb.FIREBASE_META.storageEnabled, false);
  assert.equal(fb.FIREBASE_META.realtimeDatabaseEnabled, false);
  if (fs.existsSync(envLocalPath)) {
    assert.equal(fb.FIREBASE_META.projectId, 'ajarealventures');
    assert.equal(fb.FIREBASE_META.configValid, true);
  }
});

test('Migration 5: Auth validation and error mapping cover Email/Password, Registration, and Google Sign-In', async () => {
  const { mapFirebaseAuthError, validateEmailAddress, validatePasswordStrength } = await import(
    '../src/lib/authService'
  );
  assert.equal(validateEmailAddress('director@ajarealventures.com'), null);
  assert.notEqual(validateEmailAddress('invalid-email'), null);
  assert.equal(validatePasswordStrength('SecurePass123'), null);
  assert.notEqual(validatePasswordStrength('short1'), null);
  assert.notEqual(validatePasswordStrength('alllettersonly'), null);
  assert.match(mapFirebaseAuthError({ code: 'auth/invalid-credential' }), /Invalid email or password/i);
  assert.match(mapFirebaseAuthError({ code: 'auth/unauthorized-domain' }), /Authorized domains/i);
});

test('Migration 6: Trusted role authorization blocks self-promotion and restricts read-only preview strictly to Chairman', async () => {
  const { canEnterReadOnlyRolePreview, validateRoleAssignmentRequest } = await import(
    '../src/lib/roleAuthorization'
  );
  // Only CHAIRMAN can preview subordinate dashboards in read-only mode
  assert.equal(canEnterReadOnlyRolePreview('CHAIRMAN', 'SENIOR_MANAGEMENT'), true);
  assert.equal(canEnterReadOnlyRolePreview('CHAIRMAN', 'MANAGER'), true);
  assert.equal(canEnterReadOnlyRolePreview('CHAIRMAN', 'AGENT'), true);
  assert.equal(canEnterReadOnlyRolePreview('CHAIRMAN', 'CUSTOMER'), true);
  assert.equal(canEnterReadOnlyRolePreview('CHAIRMAN', 'CHAIRMAN'), false);

  // Subordinate roles can never switch/preview other roles
  assert.equal(canEnterReadOnlyRolePreview('SENIOR_MANAGEMENT', 'CHAIRMAN'), false);
  assert.equal(canEnterReadOnlyRolePreview('MANAGER', 'CHAIRMAN'), false);
  assert.equal(canEnterReadOnlyRolePreview('AGENT', 'MANAGER'), false);
  assert.equal(canEnterReadOnlyRolePreview('CUSTOMER', 'AGENT'), false);
  assert.equal(canEnterReadOnlyRolePreview(null, 'CHAIRMAN'), false);

  // Self-promotion and non-Chairman assignments must fail
  const selfPromo = validateRoleAssignmentRequest({
    actorUid: 'uid-1',
    actorRole: 'CHAIRMAN',
    actorIsVerifiedAdmin: true,
    targetUid: 'uid-1',
    targetEmail: 'self@ajarealventures.com',
    targetRole: 'CHAIRMAN',
  });
  assert.equal(selfPromo.ok, false);

  const nonAdminAssign = validateRoleAssignmentRequest({
    actorUid: 'uid-agent',
    actorRole: 'AGENT',
    actorIsVerifiedAdmin: false,
    targetUid: 'uid-2',
    targetEmail: 'target@ajarealventures.com',
    targetRole: 'MANAGER',
  });
  assert.equal(nonAdminAssign.ok, false);

  const ccLeak = validateRoleAssignmentRequest({
    actorUid: 'uid-chairman',
    actorRole: 'CHAIRMAN',
    actorIsVerifiedAdmin: true,
    targetUid: 'uid-mgr',
    targetEmail: 'mgr@ajarealventures.com',
    targetRole: 'MANAGER',
    cadreRank: 'CC',
  });
  assert.equal(ccLeak.ok, false);

  const validAssign = validateRoleAssignmentRequest({
    actorUid: 'uid-chairman',
    actorRole: 'CHAIRMAN',
    actorIsVerifiedAdmin: true,
    targetUid: 'uid-mgr',
    targetEmail: 'mgr@ajarealventures.com',
    targetRole: 'MANAGER',
    cadreRank: 'GM',
  });
  assert.equal(validAssign.ok, true);
});

test('Migration 7: Hardened firestore.rules and locked database.rules.json enforce zero public access and backend-only financial writes', () => {
  const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  assert.equal(/allow\s+read\s*,\s*write\s*:\s*if\s+true/.test(rules), false, 'Generic public rule detected');
  assert.ok(rules.includes('match /roles/{userId}'));
  assert.ok(rules.includes('match /admins/{userId}'));
  assert.ok(rules.includes('userId != request.auth.uid'), 'Self-promotion guard missing in rules');
  assert.ok(rules.includes('match /commissions/{commissionId}'));
  assert.ok(rules.includes('match /payouts/{payoutId}'));
  assert.ok(rules.includes('match /walletTransactions/{txId}'));
  assert.ok(rules.includes('match /commissionLedger/{entryId}'));
  assert.ok(rules.includes('incoming().status == \'PENDING\''));
  assert.ok(rules.includes('incoming().status == \'PENDING_APPROVAL\''));
  assert.ok(rules.includes('incoming().collectedAmount == 0'));

  const rtdbRules = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'database.rules.json'), 'utf8')
  );
  assert.equal(rtdbRules.rules['.read'], false);
  assert.equal(rtdbRules.rules['.write'], false);
});

test('Migration 8: Firebase Hosting config targets dist/ with SPA rewrite, ajarealventures project, and no Storage', () => {
  const firebaseJson = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'firebase.json'), 'utf8')
  );
  assert.equal(firebaseJson.hosting.public, 'dist');
  assert.ok(
    firebaseJson.hosting.rewrites.some(
      (r: { source: string; destination: string }) => r.source === '**' && r.destination === '/index.html'
    )
  );
  assert.equal('storage' in firebaseJson, false, 'Storage block must not be configured on Spark');

  const firebaserc = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), '.firebaserc'), 'utf8')
  );
  assert.equal(firebaserc.projects.default, 'ajarealventures');
});

test('Migration 9: Spark Storage adapter honestly discloses binary uploads are disabled', () => {
  const storageStatus = getCloudStorageAdapterStatus();
  assert.equal(storageStatus.configured, false);
  assert.equal(storageStatus.status, 'PROVIDER_NOT_CONFIGURED');
  assert.match(storageStatus.message, /Spark/i);
  assert.match(storageStatus.message, /no file is uploaded/i);
});

test('Migration 10 (MED-03 & HIGH-03): Frontend role resolution aligns with emailVerified & workspace membership, and audit allowlist rejects bypasses', async () => {
  const { resolveRoleFromSnapshots } = await import('../src/lib/roleAuthorization');
  const { isAllowedClientAuditAction } = await import('../src/lib/firestoreSync');

  // Unverified user with admin marker must NOT receive Chairman or admin privileges
  const unverifiedAdmin = resolveRoleFromSnapshots({
    emailVerified: false,
    hasAdminMarker: true,
    roleDoc: { role: 'CHAIRMAN', status: 'ACTIVE', workspaceId: 'ws_org_a' },
    memberDoc: { role: 'CHAIRMAN', status: 'ACTIVE', workspaceId: 'ws_org_a' },
  });
  assert.equal(unverifiedAdmin.role, 'CUSTOMER');
  assert.equal(unverifiedAdmin.isAdmin, false);
  assert.equal(unverifiedAdmin.canPreviewSubordinateRoles, false);
  assert.ok(unverifiedAdmin.authorizationNotice);

  // Suspended or revoked workspace membership downgrades UI role to restricted CUSTOMER
  const suspendedMember = resolveRoleFromSnapshots({
    emailVerified: true,
    hasAdminMarker: false,
    roleDoc: { role: 'MANAGER', status: 'ACTIVE', workspaceId: 'ws_org_a' },
    memberDoc: { role: 'MANAGER', status: 'SUSPENDED', workspaceId: 'ws_org_a' },
  });
  assert.equal(suspendedMember.role, 'CUSTOMER');
  assert.equal(suspendedMember.source, 'RESTRICTED_MEMBERSHIP');
  assert.equal(suspendedMember.workspaceMemberVerified, false);

  // Conflicting role vs workspace membership downgrades UI role to restricted CUSTOMER
  const conflictMember = resolveRoleFromSnapshots({
    emailVerified: true,
    hasAdminMarker: false,
    roleDoc: { role: 'AGENT', status: 'ACTIVE', workspaceId: 'ws_org_a' },
    memberDoc: { role: 'MANAGER', status: 'ACTIVE', workspaceId: 'ws_org_a' },
  });
  assert.equal(conflictMember.role, 'CUSTOMER');
  assert.equal(conflictMember.source, 'RESTRICTED_MEMBERSHIP');

  // Verified active Chairman with matching membership resolves CHAIRMAN
  const validChairman = resolveRoleFromSnapshots({
    emailVerified: true,
    hasAdminMarker: true,
    roleDoc: { role: 'CHAIRMAN', cadreRank: 'CC', status: 'ACTIVE', workspaceId: 'ws_org_a' },
    memberDoc: { role: 'CHAIRMAN', status: 'ACTIVE', workspaceId: 'ws_org_a' },
  });
  assert.equal(validChairman.role, 'CHAIRMAN');
  assert.equal(validChairman.isAdmin, true);
  assert.equal(validChairman.canPreviewSubordinateRoles, true);
  assert.equal(validChairman.workspaceMemberVerified, true);

  // Audit allowlist accepts approved client events and rejects lowercase/reordered/whitespace bypasses
  assert.equal(isAllowedClientAuditAction('WORKSPACE_SYNCED'), true);
  assert.equal(isAllowedClientAuditAction('SITE_VISIT_SCHEDULED'), true);
  assert.equal(isAllowedClientAuditAction('payment_verified'), false);
  assert.equal(isAllowedClientAuditAction('APPROVED_COMMISSION'), false);
  assert.equal(isAllowedClientAuditAction(' WORKSPACE_SYNCED'), false);
  assert.equal(isAllowedClientAuditAction('COMMISSION_APPROVED'), false);
});
