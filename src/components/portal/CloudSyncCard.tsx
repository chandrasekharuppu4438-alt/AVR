import { Cloud, CloudDownload, CloudUpload, LogIn, LogOut, RefreshCw } from 'lucide-react';
import { useFirebaseAuth } from '../../context/FirebaseAuthContext';

export function CloudSyncCard() {
  const {
    user,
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
  } = useFirebaseAuth();

  return (
    <div className="rounded-lg border border-[#C9A45C]/30 bg-[#101318] p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <Cloud className="mt-0.5 h-5 w-5 shrink-0 text-[#C9A45C]" />
          <div>
            <h2 className="font-display text-2xl font-medium text-[#F4F1EA]">
              Cloud Database &amp; Account Sync
            </h2>
            <p className="mt-1 text-xs text-[#A9A69E]">
              Sign in with Google to save your ventures, CRM leads, bookings, payments, commission entries, and audit logs to your secured Firestore workspace.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!user ? (
            <button
              type="button"
              disabled={signingIn}
              onClick={signInWithGoogle}
              className="inline-flex items-center gap-2 rounded-md bg-[#C9A45C] px-4 py-2 text-xs font-semibold text-[#090B0E] hover:bg-[#D8B772] disabled:opacity-50"
            >
              <LogIn className="h-3.5 w-3.5" />
              {signingIn ? 'Signing in...' : 'Sign In with Google'}
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={cloudSyncing}
                onClick={syncNow}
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
                onClick={refreshCounts}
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
        <div className="mt-5 border-t border-white/8 pt-4">
          <p className="text-xs text-[#D6D2C9]">
            Signed in as <span className="font-medium text-[#F4F1EA]">{user.displayName ?? user.email}</span>
            {user.email ? <span className="ml-2 font-mono text-[11px] text-[#A9A69E]">({user.email})</span> : null}
            {lastSyncedAt && (
              <span className="ml-3 font-mono text-[11px] text-[#44B688]">
                Last synced {lastSyncedAt}
              </span>
            )}
          </p>

          {cloudCounts && (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 text-xs tabular-nums">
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

      {cloudError && (
        <p className="mt-4 rounded border border-[#A63A3A]/50 bg-[#A63A3A]/10 px-3 py-2 font-mono text-[11px] text-[#E06C6C] break-all">
          {cloudError}
        </p>
      )}
    </div>
  );
}
