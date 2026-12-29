import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import { auth, getOptionalAnalytics, testConnection } from '../lib/firebase';
import {
  AuthActionResult,
  logoutCurrentUser,
  registerWithEmailPassword,
  requestPasswordReset,
  resolveGoogleRedirectResult,
  sendVerificationEmailToCurrentUser,
  signInWithEmailPassword,
  signInWithGoogleAccount,
} from '../lib/authService';
import {
  CloudWorkspaceCounts,
  fetchCloudWorkspaceCounts,
  pullCloudWorkspaceData,
  pushSnapshotToCloud,
} from '../lib/firestoreSync';
import {
  ResolvedAuthRole,
  RoleResolutionSource,
  canEnterReadOnlyRolePreview,
  fetchTrustedUserRole,
} from '../lib/roleAuthorization';
import { UserRole } from '../types/aja';
import { useAjaStore } from './AjaStoreContext';

interface FirebaseAuthContextValue {
  user: User | null;
  authReady: boolean;
  signingIn: boolean;
  cloudSyncing: boolean;
  cloudError: string | null;
  authNotice: string | null;
  lastSyncedAt: string | null;
  cloudCounts: CloudWorkspaceCounts | null;
  /** Authoritative role loaded from Firestore /roles/{uid} or /admins/{uid}; null when signed out */
  trustedRole: UserRole | null;
  roleSource: RoleResolutionSource;
  roleAuthorizationNotice: string | null;
  isVerifiedAdmin: boolean;
  /** Read-only subordinate preview role (only available to verified CHAIRMAN) */
  previewRole: UserRole | null;
  isReadOnlyPreview: boolean;
  canPreviewSubordinateRoles: boolean;
  /** Effective role applied to the UI: trustedRole (or Chairman preview) when signed in, demo role when signed out */
  effectiveRole: UserRole;
  signInWithGoogle: () => Promise<AuthActionResult<User>>;
  signInWithEmail: (email: string, password: string) => Promise<AuthActionResult<User>>;
  registerWithEmail: (input: {
    displayName: string;
    email: string;
    password: string;
  }) => Promise<AuthActionResult<User>>;
  resetPassword: (email: string) => Promise<AuthActionResult>;
  resendEmailVerification: () => Promise<AuthActionResult>;
  signOutUser: () => Promise<void>;
  setChairmanPreviewRole: (nextRole: UserRole | null) => boolean;
  refreshTrustedRole: () => Promise<void>;
  syncNow: () => Promise<void>;
  pullFromCloud: () => Promise<void>;
  refreshCounts: () => Promise<void>;
  clearAuthMessages: () => void;
}

const FirebaseAuthContext = createContext<FirebaseAuthContextValue | null>(null);

export function FirebaseAuthProvider({ children }: { children: React.ReactNode }) {
  const store = useAjaStore();
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [cloudCounts, setCloudCounts] = useState<CloudWorkspaceCounts | null>(null);

  const [resolvedRole, setResolvedRole] = useState<ResolvedAuthRole | null>(null);
  const [previewRole, setPreviewRole] = useState<UserRole | null>(null);

  const trustedRole: UserRole | null = user ? (resolvedRole?.role ?? 'CUSTOMER') : null;
  const roleSource: RoleResolutionSource = user
    ? (resolvedRole?.source ?? 'DEFAULT_LOWEST_PRIVILEGE')
    : 'UNAUTHENTICATED_DEMO';
  const roleAuthorizationNotice: string | null = user
    ? (resolvedRole?.authorizationNotice ?? null)
    : null;
  const isVerifiedAdmin = Boolean(user && user.emailVerified && resolvedRole?.isAdmin);
  const canPreviewSubordinateRoles = Boolean(
    user && trustedRole === 'CHAIRMAN' && resolvedRole?.canPreviewSubordinateRoles
  );
  const isReadOnlyPreview = Boolean(
    canPreviewSubordinateRoles && previewRole && previewRole !== 'CHAIRMAN'
  );
  const effectiveRole: UserRole = user
    ? (isReadOnlyPreview && previewRole ? previewRole : trustedRole ?? 'CUSTOMER')
    : store.activeRole;

  // Keep store activeRole synchronized with trusted Firestore role whenever signed in
  useEffect(() => {
    if (user && store.activeRole !== effectiveRole) {
      store.setActiveRole(effectiveRole);
    }
  }, [user, effectiveRole, store]);

  const loadRoleAndWorkspace = useCallback(async (activeUser: User) => {
    const roleInfo = await fetchTrustedUserRole(activeUser);
    setResolvedRole(roleInfo);
    if (roleInfo.role !== 'CHAIRMAN') {
      setPreviewRole(null);
    }
    try {
      await testConnection();
      // Hardened Firestore rules require email_verified == true for workspace queries
      if (activeUser.emailVerified) {
        const counts = await fetchCloudWorkspaceCounts(activeUser);
        setCloudCounts(counts);
      } else {
        setCloudCounts(null);
      }
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'Unable to read cloud workspace.');
    }
  }, []);

  // Complete Google Sign-In redirect flow if returning from redirect
  useEffect(() => {
    let active = true;
    resolveGoogleRedirectResult().then((res) => {
      if (!active) return;
      if (!res.ok && res.error) {
        setCloudError(res.error);
      }
    });
    // Lazily initialize optional Google Analytics only if consent & browser support exist
    void getOptionalAnalytics();
    return () => {
      active = false;
    };
  }, []);

  // Restore session and listen for Firebase Auth state transitions
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setCloudError(null);
      if (nextUser) {
        await loadRoleAndWorkspace(nextUser);
      } else {
        setResolvedRole(null);
        setPreviewRole(null);
        setCloudCounts(null);
        setLastSyncedAt(null);
      }
    });
    return unsub;
  }, [loadRoleAndWorkspace]);

  const clearAuthMessages = useCallback(() => {
    setCloudError(null);
    setAuthNotice(null);
  }, []);

  const signInWithGoogle = async (): Promise<AuthActionResult<User>> => {
    setSigningIn(true);
    setCloudError(null);
    setAuthNotice(null);
    try {
      const res = await signInWithGoogleAccount();
      if (!res.ok && res.error) {
        setCloudError(res.error);
      } else if (res.message) {
        setAuthNotice(res.message);
      }
      return res;
    } finally {
      setSigningIn(false);
    }
  };

  const signInWithEmail = async (
    email: string,
    password: string
  ): Promise<AuthActionResult<User>> => {
    setSigningIn(true);
    setCloudError(null);
    setAuthNotice(null);
    try {
      const res = await signInWithEmailPassword(email, password);
      if (!res.ok && res.error) {
        setCloudError(res.error);
      }
      return res;
    } finally {
      setSigningIn(false);
    }
  };

  const registerWithEmail = async (input: {
    displayName: string;
    email: string;
    password: string;
  }): Promise<AuthActionResult<User>> => {
    setSigningIn(true);
    setCloudError(null);
    setAuthNotice(null);
    try {
      const res = await registerWithEmailPassword(input);
      if (!res.ok && res.error) {
        setCloudError(res.error);
      } else if (res.message) {
        setAuthNotice(res.message);
      }
      return res;
    } finally {
      setSigningIn(false);
    }
  };

  const resetPassword = async (email: string): Promise<AuthActionResult> => {
    setSigningIn(true);
    setCloudError(null);
    setAuthNotice(null);
    try {
      const res = await requestPasswordReset(email);
      if (!res.ok && res.error) {
        setCloudError(res.error);
      } else if (res.message) {
        setAuthNotice(res.message);
      }
      return res;
    } finally {
      setSigningIn(false);
    }
  };

  const resendEmailVerification = async (): Promise<AuthActionResult> => {
    setCloudError(null);
    setAuthNotice(null);
    const res = await sendVerificationEmailToCurrentUser();
    if (!res.ok && res.error) {
      setCloudError(res.error);
    } else if (res.message) {
      setAuthNotice(res.message);
    }
    return res;
  };

  const signOutUser = async () => {
    await logoutCurrentUser();
    setResolvedRole(null);
    setPreviewRole(null);
    setCloudCounts(null);
    setLastSyncedAt(null);
    setCloudError(null);
    setAuthNotice('Signed out securely. Session cleared.');
  };

  const setChairmanPreviewRole = (nextRole: UserRole | null): boolean => {
    if (!user || trustedRole !== 'CHAIRMAN') {
      return false;
    }
    if (nextRole === null || nextRole === 'CHAIRMAN') {
      setPreviewRole(null);
      return true;
    }
    if (!canEnterReadOnlyRolePreview(trustedRole, nextRole)) {
      return false;
    }
    setPreviewRole(nextRole);
    return true;
  };

  const refreshTrustedRole = async () => {
    if (!user) return;
    await user.reload().catch(() => undefined);
    await loadRoleAndWorkspace(user);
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
      setCloudError('Sign in with Email/Password or Google first to sync records to Firestore.');
      return;
    }
    if (!user.emailVerified) {
      setCloudError(
        'Email verification is required before writing to Cloud Firestore. Verify your email and click Refresh Role.'
      );
      return;
    }
    if (isReadOnlyPreview) {
      setCloudError('Cloud sync writes are disabled while Chairman Read-Only Subordinate Preview is active.');
      return;
    }
    setCloudSyncing(true);
    setCloudError(null);
    try {
      const counts = await pushSnapshotToCloud(user, {
        activeRole: trustedRole ?? 'CUSTOMER',
        isTrustedAdmin: isVerifiedAdmin,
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
        authNotice,
        lastSyncedAt,
        cloudCounts,
        trustedRole,
        roleSource,
        roleAuthorizationNotice,
        isVerifiedAdmin,
        previewRole,
        isReadOnlyPreview,
        canPreviewSubordinateRoles,
        effectiveRole,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        resetPassword,
        resendEmailVerification,
        signOutUser,
        setChairmanPreviewRole,
        refreshTrustedRole,
        syncNow,
        pullFromCloud,
        refreshCounts,
        clearAuthMessages,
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
