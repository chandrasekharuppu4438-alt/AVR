import {
  User,
  createUserWithEmailAndPassword,
  getRedirectResult,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { auth, googleProvider } from './firebase';

export interface AuthActionResult<T = void> {
  ok: boolean;
  data?: T;
  error?: string;
  redirecting?: boolean;
  message?: string;
}

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'Invalid email or password. Please verify your credentials and try again.',
  'auth/user-not-found': 'No account found with this email address.',
  'auth/wrong-password': 'Incorrect password. Use Forgot Password if you need to reset it.',
  'auth/email-already-in-use': 'An account already exists with this email address. Please sign in instead.',
  'auth/weak-password': 'Password is too weak. Use at least 8 characters including letters and numbers.',
  'auth/invalid-email': 'Please enter a valid email address.',
  'auth/user-disabled': 'This account has been disabled by an administrator.',
  'auth/too-many-requests': 'Too many attempts. Please wait a moment before trying again.',
  'auth/popup-closed-by-user': 'Google sign-in popup was closed before completing authentication.',
  'auth/popup-blocked': 'Browser blocked the sign-in popup. Redirecting to Google Sign-In...',
  'auth/cancelled-popup-request': 'Previous sign-in request was cancelled. Please try again.',
  'auth/unauthorized-domain':
    'This domain is not authorized in Firebase Authentication. Add it under Firebase Console → Authentication → Settings → Authorized domains.',
  'auth/operation-not-allowed':
    'This sign-in method is not enabled in Firebase Console for project ajarealventures.',
  'auth/network-request-failed': 'Network error while contacting Firebase Authentication. Check your connection.',
};

export function mapFirebaseAuthError(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = String((error as { code?: unknown }).code ?? '');
    if (code in AUTH_ERROR_MESSAGES) {
      return AUTH_ERROR_MESSAGES[code];
    }
    if (code) {
      return `Authentication failed (${code}).`;
    }
  }
  return error instanceof Error ? error.message : 'Authentication failed. Please try again.';
}

export function validateEmailAddress(email: string): string | null {
  const trimmed = email.trim();
  if (!trimmed) return 'Email address is required.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return 'Please enter a valid email address.';
  }
  return null;
}

export function validatePasswordStrength(password: string): string | null {
  if (!password || password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return 'Password must include both letters and numbers.';
  }
  return null;
}

export async function signInWithEmailPassword(
  email: string,
  password: string
): Promise<AuthActionResult<User>> {
  const emailErr = validateEmailAddress(email);
  if (emailErr) return { ok: false, error: emailErr };
  if (!password) return { ok: false, error: 'Password is required.' };

  try {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    return { ok: true, data: cred.user };
  } catch (err) {
    return { ok: false, error: mapFirebaseAuthError(err) };
  }
}

export async function registerWithEmailPassword(input: {
  displayName: string;
  email: string;
  password: string;
}): Promise<AuthActionResult<User>> {
  const name = input.displayName.trim();
  if (name.length < 2 || name.length > 120) {
    return { ok: false, error: 'Full name must be between 2 and 120 characters.' };
  }
  const emailErr = validateEmailAddress(input.email);
  if (emailErr) return { ok: false, error: emailErr };
  const pwErr = validatePasswordStrength(input.password);
  if (pwErr) return { ok: false, error: pwErr };

  try {
    const cred = await createUserWithEmailAndPassword(auth, input.email.trim(), input.password);
    await updateProfile(cred.user, { displayName: name });
    try {
      await sendEmailVerification(cred.user);
    } catch {
      // Non-fatal; user can trigger resend from UI
    }
    return {
      ok: true,
      data: cred.user,
      message:
        'Account created with standard Customer access. A verification email has been sent; verify your email to enable protected Firestore operations.',
    };
  } catch (err) {
    return { ok: false, error: mapFirebaseAuthError(err) };
  }
}

export async function signInWithGoogleAccount(): Promise<AuthActionResult<User>> {
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    return { ok: true, data: cred.user };
  } catch (err) {
    const code = err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';
    if (code === 'auth/popup-blocked') {
      try {
        await signInWithRedirect(auth, googleProvider);
        return { ok: true, redirecting: true, message: 'Redirecting to Google Sign-In...' };
      } catch (redirErr) {
        return { ok: false, error: mapFirebaseAuthError(redirErr) };
      }
    }
    return { ok: false, error: mapFirebaseAuthError(err) };
  }
}

export async function resolveGoogleRedirectResult(): Promise<AuthActionResult<User | null>> {
  try {
    const res = await getRedirectResult(auth);
    return { ok: true, data: res?.user ?? null };
  } catch (err) {
    return { ok: false, error: mapFirebaseAuthError(err) };
  }
}

export async function requestPasswordReset(email: string): Promise<AuthActionResult> {
  const emailErr = validateEmailAddress(email);
  if (emailErr) return { ok: false, error: emailErr };

  try {
    await sendPasswordResetEmail(auth, email.trim());
    return {
      ok: true,
      message: 'If an account matches this email, a password reset link has been sent.',
    };
  } catch (err) {
    return { ok: false, error: mapFirebaseAuthError(err) };
  }
}

export async function sendVerificationEmailToCurrentUser(): Promise<AuthActionResult> {
  if (!auth.currentUser) {
    return { ok: false, error: 'You must be signed in to request an email verification link.' };
  }
  if (auth.currentUser.emailVerified) {
    return { ok: true, message: 'Your email address is already verified.' };
  }
  try {
    await sendEmailVerification(auth.currentUser);
    return { ok: true, message: 'Verification email sent. Check your inbox and reload after verifying.' };
  } catch (err) {
    return { ok: false, error: mapFirebaseAuthError(err) };
  }
}

export async function logoutCurrentUser(): Promise<AuthActionResult> {
  try {
    await signOut(auth);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: mapFirebaseAuthError(err) };
  }
}
