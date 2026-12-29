import { useState } from 'react';
import {
  Cloud,
  CloudDownload,
  CloudUpload,
  LogIn,
  LogOut,
  MailCheck,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useFirebaseAuth } from '../../context/FirebaseAuthContext';
import { FIREBASE_META } from '../../lib/firebase';
import { AuthModal } from './AuthModal';

export function CloudSyncCard() {
  const {
    user,
    signingIn,
    cloudSyncing,
    cloudError,
    authNotice,
    lastSyncedAt,
    cloudCounts,
    trustedRole,
    roleSource,
    roleAuthorizationNotice,
    isReadOnlyPreview,
    signOutUser,
    syncNow,
    pullFromCloud,
    refreshCounts,
    refreshTrustedRole,
    resendEmailVerification,
  } = useFirebaseAuth();

  const [authModalOpen, setAuthModalOpen] = useState(false);

  return (
    <div className="rounded-lg border border-[#C9A45C]/30 bg-[#101318] p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <Cloud className="mt-0.5 h-5 w-5 shrink-0 text-[#C9A45C]" />
          <div>
            <h2 className="font-display text-2xl font-medium text-[#F4F1EA]">
              Cloud Database &amp; Account Authentication
            </h2>
            <p className="mt-1 text-xs text-[#A9A69E]">
              Connected to Firebase project{' '}
              <span className="font-mono text-[#F4F1EA]">{FIREBASE_META.projectId}</span> (Firestore{' '}
              <span className="font-mono text-[#F4F1EA]">{FIREBASE_META.databaseId}</span> · Spark Plan).
              Sign in with Email/Password or Google to access your role-verified workspace.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!user ? (
            <button
              type="button"
              disabled={signingIn}
              onClick={() => setAuthModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-md bg-[#C9A45C] px-4 py-2 text-xs font-semibold text-[#090B0E] hover:bg-[#D8B772] disabled:opacity-50"
            >
              <LogIn className="h-3.5 w-3.5" />
              {signingIn ? 'Signing in...' : 'Sign In / Register'}
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={cloudSyncing || isReadOnlyPreview || !user.emailVerified}
                onClick={syncNow}
                title={
                  isReadOnlyPreview
                    ? 'Exit Read-Only Preview to sync'
                    : !user.emailVerified
                    ? 'Verify your email first to write to Firestore'
                    : 'Push workspace records'
                }
                className="inline-flex items-center gap-2 rounded-md bg-[#C9A45C] px-4 py-2 text-xs font-semibold text-[#090B0E] hover:bg-[#D8B772] disabled:opacity-50"
              >
                <CloudUpload className="h-3.5 w-3.5" />
                {cloudSyncing ? 'Syncing...' : 'Push New Records'}
              </button>
              <button
                type="button"
                disabled={cloudSyncing}
                onClick={pullFromCloud}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#C9A45C]/50 px-3 py-2 text-xs font-medium text-[#C9A45C] hover:bg-[#C9A45C] hover:text-[#090B0E] disabled:opacity-50"
              >
                <CloudDownload className="h-3.5 w-3.5" />
                Pull Cloud
              </button>
              <button
                type="button"
                disabled={cloudSyncing}
                onClick={async () => {
                  await refreshTrustedRole();
                  await refreshCounts();
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-white/15 px-3 py-2 text-xs text-[#F4F1EA] hover:border-[#C9A45C]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </button>
              <button
                type="button"
                onClick={signOutUser}
                className="inline-flex items-center gap-1.5 rounded-md border border-white/15 px-3 py-2 text-xs text-[#A9A69E] hover:border-[#E06C6C] hover:text-[#E06C6C]"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </>
          )}
        </div>
      </div>

      {user && (
        <div className="mt-5 space-y-3 border-t border-white/8 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#D6D2C9]">
            <div>
              Signed in as{' '}
              <span className="font-medium text-[#F4F1EA]">{user.displayName ?? user.email}</span>
              {user.email ? (
                <span className="ml-2 font-mono text-[11px] text-[#A9A69E]">({user.email})</span>
              ) : null}
              {lastSyncedAt && (
                <span className="ml-3 font-mono text-[11px] text-[#44B688]">
                  Last synced {lastSyncedAt}
                </span>
              )}
            </div>
            <span className="inline-flex items-center gap-1.5 rounded border border-[#C9A45C]/40 bg-[#090B0E] px-2.5 py-1 font-mono text-[11px] text-[#C9A45C]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Trusted Role: {trustedRole ?? 'CUSTOMER'} ({roleSource})
            </span>
          </div>

          {roleAuthorizationNotice && (
            <div className="rounded-md border border-[#C9A45C]/40 bg-[#C9A45C]/10 px-3.5 py-2.5 text-xs text-[#F4F1EA]">
              {roleAuthorizationNotice}
            </div>
          )}

          {!user.emailVerified && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#C9A45C]/40 bg-[#C9A45C]/10 px-3.5 py-2.5 text-xs text-[#F4F1EA]">
              <span>
                Your email is not yet verified. Cloud Firestore writes require a verified email address.
              </span>
              <button
                type="button"
                onClick={resendEmailVerification}
                className="inline-flex items-center gap-1.5 rounded border border-[#C9A45C] px-2.5 py-1 text-[11px] font-medium text-[#C9A45C] hover:bg-[#C9A45C] hover:text-[#090B0E]"
              >
                <MailCheck className="h-3.5 w-3.5" />
                Resend Verification Email
              </button>
            </div>
          )}

          {cloudCounts && (
            <div className="grid grid-cols-2 gap-3 text-xs tabular-nums sm:grid-cols-3 lg:grid-cols-6">
              {(
                [
                  ['Ventures', cloudCounts.ventures],
                  ['Leads', cloudCounts.leads],
                  ['Bookings', cloudCounts.bookings],
                  ['Payments', cloudCounts.payments],
                  ['Commissions', cloudCounts.commissions],
                  ['Audit Logs', cloudCounts.auditLogs],
                ] as const
              ).map(([label, val]) => (
                <div key={label} className="rounded border border-white/8 bg-[#0B0E12] px-3 py-2.5">
                  <p className="text-[11px] text-[#A9A69E]">{label}</p>
                  <p className="mt-1 font-mono text-base font-semibold text-[#F4F1EA]">{val}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {authNotice && (
        <p className="mt-4 rounded border border-[#1E7E5A]/45 bg-[#1E7E5A]/10 px-3 py-2 text-xs text-[#44B688]">
          {authNotice}
        </p>
      )}

      {cloudError && (
        <p className="mt-4 break-all rounded border border-[#A63A3A]/50 bg-[#A63A3A]/10 px-3 py-2 font-mono text-[11px] text-[#E06C6C]">
          {cloudError}
        </p>
      )}

      <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
    </div>
  );
}
