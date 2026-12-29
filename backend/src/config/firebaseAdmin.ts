import { App, applicationDefault, getApp, getApps, initializeApp } from 'firebase-admin/app';
import { Auth, getAuth } from 'firebase-admin/auth';
import { Firestore, getFirestore } from 'firebase-admin/firestore';
import { BackendEnvConfig } from './env.js';

/**
 * Firebase Admin SDK Singleton Initialization.
 * - Uses Application Default Credentials (Workload Identity / GOOGLE_APPLICATION_CREDENTIALS).
 * - Never embeds service-account keys in source code.
 * - Never initializes Firebase Storage or Realtime Database.
 */
export interface FirebaseAdminContext {
  app: App;
  auth: Auth;
  db: Firestore;
}

export function initFirebaseAdmin(config: BackendEnvConfig): FirebaseAdminContext {
  const app: App =
    getApps().length > 0
      ? getApp()
      : initializeApp({
          credential: applicationDefault(),
          projectId: config.firebaseProjectId,
        });

  const auth = getAuth(app);
  const db =
    config.firestoreDatabaseId && config.firestoreDatabaseId !== '(default)'
      ? getFirestore(app, config.firestoreDatabaseId)
      : getFirestore(app);

  return { app, auth, db };
}
