import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { auth, googleProvider, testConnection } from '../lib/firebase';
import {
  CloudWorkspaceCounts,
  fetchCloudWorkspaceCounts,
  pullCloudWorkspaceData,
  pushSnapshotToCloud,
} from '../lib/firestoreSync';
import { useAjaStore } from './AjaStoreContext';

interface FirebaseAuthContextValue {
  user: User | null;
  authReady: boolean;
  signingIn: boolean;
  cloudSyncing: boolean;
  cloudError: string | null;
  lastSyncedAt: string | null;
  cloudCounts: CloudWorkspaceCounts | null;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  syncNow: () => Promise<void>;
  pullFromCloud: () => Promise<void>;
  refreshCounts: () => Promise<void>;
}

const FirebaseAuthContext = createContext<FirebaseAuthContextValue | null>(null);

export function FirebaseAuthProvider({ children }: { children: React.ReactNode }) {
  const store = useAjaStore();
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [cloudCounts, setCloudCounts] = useState<CloudWorkspaceCounts | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setCloudError(null);
      if (nextUser) {
        try {
          await testConnection();
          const counts = await fetchCloudWorkspaceCounts(nextUser);
          setCloudCounts(counts);
        } catch (err) {
          setCloudError(err instanceof Error ? err.message : 'Unable to read cloud workspace.');
        }
      } else {
        setCloudCounts(null);
        setLastSyncedAt(null);
      }
    });
    return unsub;
  }, []);

  const signInWithGoogle = async () => {
    setSigningIn(true);
    setCloudError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'Google sign-in was cancelled or blocked.');
    } finally {
      setSigningIn(false);
    }
  };

  const signOutUser = async () => {
    await signOut(auth);
    setCloudCounts(null);
    setLastSyncedAt(null);
    setCloudError(null);
  };

  const refreshCounts = async () => {
    if (!user) return;
    setCloudSyncing(true);
    setCloudError(null);
    try {
      const counts = await fetchCloudWorkspaceCounts(user);
      setCloudCounts(counts);
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'Could not refresh cloud counts.');
    } finally {
      setCloudSyncing(false);
    }
  };

  const syncNow = async () => {
    if (!user) {
      setCloudError('Sign in with Google first to sync records to Firestore.');
      return;
    }
    setCloudSyncing(true);
    setCloudError(null);
    try {
      const counts = await pushSnapshotToCloud(user, {
        activeRole: store.activeRole,
        prefs: store.channelPrefs,
        ventures: store.ventures,
        leads: store.leads,
        bookings: store.bookings,
        payments: store.payments,
        commissions: store.commissions,
        auditLogs: store.auditLogs,
      });
      setCloudCounts(counts);
      setLastSyncedAt(new Date().toLocaleTimeString());
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'Cloud sync failed.');
    } finally {
      setCloudSyncing(false);
    }
  };

  const pullFromCloud = async () => {
    if (!user) return;
    setCloudSyncing(true);
    setCloudError(null);
    try {
      const pulled = await pullCloudWorkspaceData(user);
      store.mergeCloudData({ leads: pulled.leads, auditLogs: pulled.auditLogs });
      setCloudCounts(pulled.counts);
      setLastSyncedAt(new Date().toLocaleTimeString());
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'Cloud pull failed.');
    } finally {
      setCloudSyncing(false);
    }
  };

  return (
    <FirebaseAuthContext.Provider
      value={{
        user,
        authReady,
        signingIn,
        cloudSyncing,
        cloudError,
        lastSyncedAt,
        cloudCounts,
        signInWithGoogle,
        signOutUser,
        syncNow,
        pullFromCloud,
        refreshCounts,
      }}
    >
      {children}
    </FirebaseAuthContext.Provider>
  );
}

export function useFirebaseAuth(): FirebaseAuthContextValue {
  const ctx = useContext(FirebaseAuthContext);
  if (!ctx) throw new Error('useFirebaseAuth must be used inside FirebaseAuthProvider');
  return ctx;
}
