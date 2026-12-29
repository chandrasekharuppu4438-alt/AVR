import React, { useState } from 'react';
import { KeyRound, LogIn, Mail, ShieldCheck, UserPlus, X } from 'lucide-react';
import { useFirebaseAuth } from '../../context/FirebaseAuthContext';

type AuthMode = 'SIGN_IN' | 'REGISTER' | 'RESET';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
}

export function AuthModal({ open, onClose }: AuthModalProps) {
  const {
    signingIn,
    cloudError,
    authNotice,
    signInWithEmail,
    registerWithEmail,
    signInWithGoogle,
    resetPassword,
    clearAuthMessages,
  } = useFirebaseAuth();

  const [mode, setMode] = useState<AuthMode>('SIGN_IN');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  if (!open) return null;

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setLocalError(null);
    clearAuthMessages();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (mode === 'SIGN_IN') {
      const res = await signInWithEmail(email, password);
      if (res.ok) {
        setPassword('');
        onClose();
      }
      return;
    }

    if (mode === 'REGISTER') {
      if (password !== confirmPassword) {
        setLocalError('Passwords do not match.');
        return;
      }
      const res = await registerWithEmail({ displayName, email, password });
      if (res.ok) {
        setPassword('');
        setConfirmPassword('');
        onClose();
      }
      return;
    }

    if (mode === 'RESET') {
      await resetPassword(email);
    }
  };

  const handleGoogle = async () => {
    setLocalError(null);
    const res = await signInWithGoogle();
    if (res.ok && !res.redirecting) {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="aja-auth-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-[#C9A45C]/35 bg-[#101318] p-6 text-[#F4F1EA] shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
          <div>
            <p className="font-mono text-[10px] tracking-[0.2em] text-[#C9A45C] uppercase">
              AJA Real Ventures · Firebase Auth
            </p>
            <h2 id="aja-auth-modal-title" className="mt-1 font-display text-2xl font-medium text-[#F4F1EA]">
              {mode === 'SIGN_IN' && 'Sign In to Portal'}
              {mode === 'REGISTER' && 'Create Customer Account'}
              {mode === 'RESET' && 'Reset Account Password'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication modal"
            className="rounded-md border border-white/12 p-1.5 text-[#A9A69E] hover:border-[#C9A45C] hover:text-[#F4F1EA]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="mt-4 grid grid-cols-3 gap-1 rounded-md border border-white/10 bg-[#090B0E] p-1 text-xs">
          {(
            [
              ['SIGN_IN', 'Sign In'],
              ['REGISTER', 'Register'],
              ['RESET', 'Reset'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => switchMode(id)}
              className={`rounded py-1.5 font-medium transition-colors ${
                mode === id
                  ? 'bg-[#C9A45C] text-[#090B0E]'
                  : 'text-[#A9A69E] hover:text-[#F4F1EA]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          {mode === 'REGISTER' && (
            <div>
              <label htmlFor="auth-name" className="mb-1 block text-xs text-[#A9A69E]">
                Full Name
              </label>
              <input
                id="auth-name"
                type="text"
                required
                autoComplete="name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Srinivas Rao"
                className="w-full rounded-md border border-white/15 bg-[#090B0E] px-3 py-2 text-xs text-[#F4F1EA] focus:border-[#C9A45C] focus:outline-none"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="mb-1 block text-xs text-[#A9A69E]">
              Email Address
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@ajarealventures.com"
              className="w-full rounded-md border border-white/15 bg-[#090B0E] px-3 py-2 text-xs text-[#F4F1EA] focus:border-[#C9A45C] focus:outline-none"
            />
          </div>

          {mode !== 'RESET' && (
            <div>
              <label htmlFor="auth-password" className="mb-1 block text-xs text-[#A9A69E]">
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={8}
                autoComplete={mode === 'REGISTER' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters (letters & numbers)"
                className="w-full rounded-md border border-white/15 bg-[#090B0E] px-3 py-2 text-xs text-[#F4F1EA] focus:border-[#C9A45C] focus:outline-none"
              />
            </div>
          )}

          {mode === 'REGISTER' && (
            <div>
              <label htmlFor="auth-confirm-password" className="mb-1 block text-xs text-[#A9A69E]">
                Confirm Password
              </label>
              <input
                id="auth-confirm-password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="w-full rounded-md border border-white/15 bg-[#090B0E] px-3 py-2 text-xs text-[#F4F1EA] focus:border-[#C9A45C] focus:outline-none"
              />
            </div>
          )}

          {(localError || cloudError) && (
            <div
              role="alert"
              className="rounded-md border border-[#A63A3A]/50 bg-[#A63A3A]/15 px-3 py-2 text-xs text-[#E88484]"
            >
              {localError ?? cloudError}
            </div>
          )}

          {authNotice && (
            <div
              role="status"
              className="rounded-md border border-[#1E7E5A]/50 bg-[#1E7E5A]/15 px-3 py-2 text-xs text-[#44B688]"
            >
              {authNotice}
            </div>
          )}

          <button
            type="submit"
            disabled={signingIn}
            className="flex w-full items-center justify-center gap-2 rounded-md bg-[#C9A45C] py-2.5 text-xs font-semibold text-[#090B0E] transition-colors hover:bg-[#D8B772] disabled:opacity-50"
          >
            {mode === 'SIGN_IN' && <LogIn className="h-3.5 w-3.5" />}
            {mode === 'REGISTER' && <UserPlus className="h-3.5 w-3.5" />}
            {mode === 'RESET' && <KeyRound className="h-3.5 w-3.5" />}
            {signingIn
              ? 'Please wait...'
              : mode === 'SIGN_IN'
              ? 'Sign In with Email'
              : mode === 'REGISTER'
              ? 'Create Account'
              : 'Send Password Reset Link'}
          </button>
        </form>

        <div className="my-4 flex items-center gap-3 text-[11px] text-[#6D737D]">
          <span className="h-px flex-1 bg-white/10" />
          <span>OR</span>
          <span className="h-px flex-1 bg-white/10" />
        </div>

        <button
          type="button"
          disabled={signingIn}
          onClick={handleGoogle}
          className="flex w-full items-center justify-center gap-2 rounded-md border border-[#C9A45C]/45 bg-[#090B0E] py-2.5 text-xs font-medium text-[#F4F1EA] transition-colors hover:border-[#C9A45C] hover:text-[#C9A45C] disabled:opacity-50"
        >
          <Mail className="h-3.5 w-3.5 text-[#C9A45C]" />
          Continue with Google
        </button>

        <div className="mt-4 flex items-start gap-2 rounded-md border border-white/8 bg-[#090B0E] p-3 text-[11px] text-[#A9A69E]">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C9A45C]" />
          <p>
            New accounts default to <span className="font-mono text-[#F4F1EA]">CUSTOMER</span> access.
            Privileged roles (Agent, Manager, Senior Management, Chairman) are assigned exclusively via
            trusted Firestore administrative controls.
          </p>
        </div>
      </div>
    </div>
  );
}
