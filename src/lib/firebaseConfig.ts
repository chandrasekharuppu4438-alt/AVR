/**
 * AJA Real Estate — Centralized Environment-Driven Firebase Client Configuration
 *
 * Project: AJAREALVENTURES (ajarealventures)
 * Plan: Firebase Spark (Free)
 * Authoritative Database: Cloud Firestore `(default)`
 * Realtime Database: Locked / unused (not initialized)
 * Firebase Storage: Disabled on Spark (never initialized)
 *
 * SECURITY RULE: Only public `VITE_FIREBASE_*` web app identifiers are loaded here.
 * Never place Firebase Admin SDK credentials or private service-account keys in frontend code.
 */

import type { FirebaseConfigCandidate } from './configValidation';

export interface FirebaseRuntimeConfig extends FirebaseConfigCandidate {
  apiKey: string;
  authDomain: string;
  projectId: string;
  databaseURL: string;
  messagingSenderId: string;
  appId: string;
  measurementId: string;
  firestoreDatabaseId: string;
  storageEnabled: false;
  realtimeDatabaseEnabled: false;
}

function readEnvValue(key: string): string {
  // 1. Vite runtime environment (browser / Vite build)
  if (typeof import.meta !== 'undefined' && import.meta.env) {
    const val = (import.meta.env as Record<string, string | undefined>)[key];
    if (typeof val === 'string') {
      return val.trim();
    }
  }
  // 2. Node.js runtime environment (automated tests / CLI verification)
  if (typeof process !== 'undefined' && process.env) {
    const val = process.env[key];
    if (typeof val === 'string') {
      return val.trim();
    }
  }
  return '';
}

/**
 * Normalizes a Firebase host string (e.g., authDomain) by removing accidental whitespace.
 */
function normalizeHost(raw: string): string {
  return raw.replace(/\s+/g, '').trim();
}

export function getRuntimeFirebaseConfig(): FirebaseRuntimeConfig {
  const firestoreDatabaseId = readEnvValue('VITE_FIREBASE_DATABASE_ID') || '(default)';

  return {
    apiKey: readEnvValue('VITE_FIREBASE_API_KEY'),
    authDomain: normalizeHost(readEnvValue('VITE_FIREBASE_AUTH_DOMAIN')),
    projectId: readEnvValue('VITE_FIREBASE_PROJECT_ID'),
    // Intentionally empty on Spark when Realtime Database is unused & locked
    databaseURL: readEnvValue('VITE_FIREBASE_DATABASE_URL'),
    messagingSenderId: readEnvValue('VITE_FIREBASE_MESSAGING_SENDER_ID'),
    appId: readEnvValue('VITE_FIREBASE_APP_ID'),
    measurementId: readEnvValue('VITE_FIREBASE_MEASUREMENT_ID'),
    firestoreDatabaseId,
    // Firebase Storage is intentionally disabled on Spark — never pass storageBucket to SDK
    storageBucket: undefined,
    storageEnabled: false,
    realtimeDatabaseEnabled: false,
  };
}

export const FIREBASE_RUNTIME_CONFIG: FirebaseRuntimeConfig = getRuntimeFirebaseConfig();
