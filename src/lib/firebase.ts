import { FirebaseApp, FirebaseOptions, getApp, getApps, initializeApp } from 'firebase/app';
import {
  Auth,
  GoogleAuthProvider,
  browserLocalPersistence,
  getAuth,
  setPersistence,
} from 'firebase/auth';
import { Firestore, doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import { Analytics, getAnalytics, isSupported as isAnalyticsSupported } from 'firebase/analytics';
import { getRuntimeFirebaseConfig } from './firebaseConfig';
import { validateFirebaseConfigObject } from './configValidation';
import { getAnalyticsConsent } from './discoveryAnalytics';

/**
 * AJA Real Estate — Firebase Client Initialization (Singleton)
 *
 * - Connected to project: ajarealventures (via VITE_FIREBASE_* env vars)
 * - Firestore database: (default)
 * - Auth providers: Email/Password + Google Sign-In with browserLocalPersistence
 * - Firebase Storage: NOT initialized (Spark plan restriction)
 * - Realtime Database: NOT initialized (locked & unused)
 * - Google Analytics: Lazily initialized only when browser-supported & DPDP consent granted
 */

const runtimeConfig = getRuntimeFirebaseConfig();
const configValidation = validateFirebaseConfigObject(runtimeConfig);

function buildFirebaseOptions(): FirebaseOptions {
  const options: FirebaseOptions = {
    apiKey: runtimeConfig.apiKey || 'UNCONFIGURED_API_KEY',
    authDomain: runtimeConfig.authDomain || 'ajarealventures.firebaseapp.com',
    projectId: runtimeConfig.projectId || 'ajarealventures',
    messagingSenderId: runtimeConfig.messagingSenderId || '000000000000',
    appId: runtimeConfig.appId || '1:000000000000:web:unconfigured',
  };
  if (runtimeConfig.measurementId) {
    options.measurementId = runtimeConfig.measurementId;
  }
  // Intentionally omit storageBucket (Spark plan) and databaseURL (RTDB unused & locked)
  return options;
}

// Prevent duplicate Firebase app initializations (HMR / test re-imports)
export const app: FirebaseApp =
  getApps().length > 0 ? getApp() : initializeApp(buildFirebaseOptions());

// Authoritative production database: Cloud Firestore (default)
export const db: Firestore =
  runtimeConfig.firestoreDatabaseId && runtimeConfig.firestoreDatabaseId !== '(default)'
    ? getFirestore(app, runtimeConfig.firestoreDatabaseId)
    : getFirestore(app);

export const auth: Auth = getAuth(app);

// Explicitly enforce browser local session persistence in browser environments
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  setPersistence(auth, browserLocalPersistence).catch((err) => {
    console.warn('Firebase Auth persistence fallback:', err instanceof Error ? err.message : String(err));
  });
}

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

let analyticsInstance: Analytics | null = null;

/**
 * Lazily initializes Google Analytics ONLY in browser environments when:
 * 1) Firebase config is valid and measurementId is provided,
 * 2) User has explicitly granted analytics consent (DPDP compliance), and
 * 3) Browser supports Firebase Analytics.
 */
export async function getOptionalAnalytics(): Promise<Analytics | null> {
  if (analyticsInstance) return analyticsInstance;
  if (typeof window === 'undefined' || !configValidation.valid || !runtimeConfig.measurementId) {
    return null;
  }
  if (!getAnalyticsConsent()) {
    return null;
  }
  try {
    const supported = await isAnalyticsSupported();
    if (!supported) return null;
    analyticsInstance = getAnalytics(app);
    return analyticsInstance;
  } catch {
    return null;
  }
}

export const FIREBASE_META = {
  projectId: runtimeConfig.projectId || 'UNCONFIGURED',
  authDomain: runtimeConfig.authDomain || 'UNCONFIGURED',
  databaseId: runtimeConfig.firestoreDatabaseId || '(default)',
  measurementIdConfigured: Boolean(runtimeConfig.measurementId),
  storageEnabled: false as const,
  realtimeDatabaseEnabled: false as const,
  configValid: configValidation.valid,
  configErrors: configValidation.errors,
};

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  if (!configValidation.valid || !auth.currentUser) return false;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firestore client is offline. Verify Firebase configuration and network.');
      return false;
    }
    // Document may not exist yet or rules denied unverified read; server responded
    return true;
  }
}
