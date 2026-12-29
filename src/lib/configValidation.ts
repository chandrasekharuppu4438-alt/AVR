/**
 * AJA Real Estate — Chapter 2 Environment & Configuration Validator
 *
 * Validates required and deferred configuration keys with clear, actionable
 * error messages while NEVER blocking local development or leaking secret values.
 *
 * SECURITY RULE: Never log, return, or serialize raw environment variable values
 * for SERVER_ONLY or EXTERNAL_ADAPTER keys.
 */

export type ConfigScope = 'CLIENT_PUBLIC' | 'SERVER_ONLY' | 'EXTERNAL_ADAPTER';

export type ConfigStatus = 'CONFIGURED' | 'PLACEHOLDER' | 'MISSING';

export interface ConfigVarSpec {
  key: string;
  scope: ConfigScope;
  requiredInProduction: boolean;
  requiredInPreview: boolean;
  description: string;
  remediation: string;
}

export interface ConfigCheckItem {
  key: string;
  scope: ConfigScope;
  status: ConfigStatus;
  requiredInProduction: boolean;
  requiredInPreview: boolean;
  description: string;
  message: string;
}

export interface ConfigValidationReport {
  mode: 'development' | 'staging' | 'production';
  readyForPreview: boolean;
  readyForProduction: boolean;
  configuredCount: number;
  placeholderCount: number;
  missingCount: number;
  items: ConfigCheckItem[];
  errors: string[];
  warnings: string[];
}

export interface FirebaseConfigCandidate {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
  firestoreDatabaseId?: string;
}

export interface FirebaseConfigValidationResult {
  valid: boolean;
  missingKeys: string[];
  placeholderKeys: string[];
  errors: string[];
}

export const CONFIG_VAR_SPECS: ConfigVarSpec[] = [
  {
    key: 'APP_URL',
    scope: 'SERVER_ONLY',
    requiredInProduction: true,
    requiredInPreview: false,
    description: 'Hosted origin URL used for absolute links and callback validation.',
    remediation: 'Set APP_URL in AI Studio runtime config or deployment environment.',
  },
  {
    key: 'NODE_ENV',
    scope: 'SERVER_ONLY',
    requiredInProduction: true,
    requiredInPreview: false,
    description: 'Runtime environment selector (development, staging, production).',
    remediation: 'Set NODE_ENV to development, staging, or production.',
  },
  {
    key: 'GEMINI_API_KEY',
    scope: 'SERVER_ONLY',
    requiredInProduction: false,
    requiredInPreview: false,
    description: 'Server-side AI Gateway credential (read-only advisory features only).',
    remediation: 'Configure GEMINI_API_KEY in AI Studio Secrets or GCP Secret Manager. Never expose in client bundle.',
  },
  {
    key: 'VITE_FIREBASE_API_KEY',
    scope: 'CLIENT_PUBLIC',
    requiredInProduction: false,
    requiredInPreview: false,
    description: 'Optional override for Firebase web API key (active default loaded from firebase-applet-config.json).',
    remediation: 'Keep firebase-applet-config.json in sync or set VITE_FIREBASE_API_KEY for staging/prod overrides.',
  },
  {
    key: 'VITE_FIREBASE_AUTH_DOMAIN',
    scope: 'CLIENT_PUBLIC',
    requiredInProduction: false,
    requiredInPreview: false,
    description: 'Optional override for Firebase Auth domain.',
    remediation: 'Match the authorized domain in Firebase Authentication settings.',
  },
  {
    key: 'VITE_FIREBASE_PROJECT_ID',
    scope: 'CLIENT_PUBLIC',
    requiredInProduction: false,
    requiredInPreview: false,
    description: 'Optional override for Firebase project ID.',
    remediation: 'Provide target dev/staging/prod Firebase project ID.',
  },
  {
    key: 'VITE_FIREBASE_STORAGE_BUCKET',
    scope: 'CLIENT_PUBLIC',
    requiredInProduction: false,
    requiredInPreview: false,
    description: 'Optional override for Cloud Storage bucket (KYC & PDF statements).',
    remediation: 'Enable Firebase Cloud Storage and set the bucket name when activating uploads.',
  },
  {
    key: 'VITE_FIREBASE_MESSAGING_SENDER_ID',
    scope: 'CLIENT_PUBLIC',
    requiredInProduction: false,
    requiredInPreview: false,
    description: 'Optional override for Firebase messaging sender ID.',
    remediation: 'Copy sender ID from Firebase project web app settings.',
  },
  {
    key: 'VITE_FIREBASE_APP_ID',
    scope: 'CLIENT_PUBLIC',
    requiredInProduction: false,
    requiredInPreview: false,
    description: 'Optional override for Firebase web app ID.',
    remediation: 'Copy web app ID from Firebase project settings.',
  },
  {
    key: 'VITE_FIREBASE_DATABASE_ID',
    scope: 'CLIENT_PUBLIC',
    requiredInProduction: false,
    requiredInPreview: false,
    description: 'Optional override for named Firestore Enterprise database ID.',
    remediation: 'Match firestoreDatabaseId in firebase-applet-config.json (never leave pointing at wrong DB).',
  },
  {
    key: 'VITE_FIREBASE_APP_CHECK_SITE_KEY',
    scope: 'CLIENT_PUBLIC',
    requiredInProduction: true,
    requiredInPreview: false,
    description: 'reCAPTCHA Enterprise site key for Firebase App Check bot protection.',
    remediation: 'Enable App Check in Firebase Console before high-volume production launch.',
  },
  {
    key: 'API_BASE_URL',
    scope: 'SERVER_ONLY',
    requiredInProduction: true,
    requiredInPreview: false,
    description: 'Base URL for trusted backend server handling BACKEND_REQUIRED financial mutations.',
    remediation: 'Deploy trusted backend on a user-owned GCP project (post-Starter Tier upgrade) and set API_BASE_URL.',
  },
  {
    key: 'ALLOWED_CORS_ORIGINS',
    scope: 'SERVER_ONLY',
    requiredInProduction: true,
    requiredInPreview: false,
    description: 'Comma-separated HTTPS origin allowlist for future backend API.',
    remediation: 'Set exact production web origins (never use wildcard * for authenticated routes).',
  },
  {
    key: 'PAYMENT_GATEWAY_KEY_ID',
    scope: 'EXTERNAL_ADAPTER',
    requiredInProduction: false,
    requiredInPreview: false,
    description: 'Payment gateway identifier (Razorpay/UPI) for live online collections.',
    remediation: 'Provide via GCP Secret Manager once DEC-02/DEC-03 legal & tax reviews are approved.',
  },
  {
    key: 'PAYMENT_GATEWAY_WEBHOOK_SECRET',
    scope: 'EXTERNAL_ADAPTER',
    requiredInProduction: false,
    requiredInPreview: false,
    description: 'HMAC secret verifying incoming payment gateway webhooks.',
    remediation: 'Store strictly server-side in Secret Manager before enabling live payment webhooks.',
  },
  {
    key: 'EMAIL_PROVIDER_API_KEY',
    scope: 'EXTERNAL_ADAPTER',
    requiredInProduction: false,
    requiredInPreview: false,
    description: 'Transactional email adapter credential for allotment letters and receipts.',
    remediation: 'Configure server-side when activating automated email delivery.',
  },
  {
    key: 'EMAIL_FROM_ADDRESS',
    scope: 'EXTERNAL_ADAPTER',
    requiredInProduction: false,
    requiredInPreview: false,
    description: 'Verified sender address for transactional email notifications.',
    remediation: 'Configure verified SPF/DKIM domain sender address.',
  },
  {
    key: 'SMS_PROVIDER_API_KEY',
    scope: 'EXTERNAL_ADAPTER',
    requiredInProduction: false,
    requiredInPreview: false,
    description: 'SMS OTP & alert provider API key (server-side only).',
    remediation: 'Configure DLT-approved provider credentials server-side for Indian SMS delivery.',
  },
  {
    key: 'WHATSAPP_BUSINESS_TOKEN',
    scope: 'EXTERNAL_ADAPTER',
    requiredInProduction: false,
    requiredInPreview: false,
    description: 'Opt-in WhatsApp Business API token for customer/agent updates.',
    remediation: 'Configure server-side only after consent workflows are verified.',
  },
  {
    key: 'GOOGLE_MAPS_API_KEY',
    scope: 'EXTERNAL_ADAPTER',
    requiredInProduction: false,
    requiredInPreview: false,
    description: 'Maps API key for venture location pins and commute routing.',
    remediation: 'Provision restricted key (HTTP referrer / API limits) when enabling live map embeds.',
  },
];

const PLACEHOLDER_PATTERNS: RegExp[] = [
  /^MY_[A-Z0-9_]+$/i,
  /^remixed-/i,
  /^example\./i,
  /@example\.com$/i,
  /^changeme$/i,
  /^your[_-]/i,
  /^<.*>$/,
];

export function isPlaceholderValue(raw: string | undefined | null): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  return (
    PLACEHOLDER_PATTERNS.some((re) => re.test(trimmed)) ||
    trimmed.includes('MY_PROJECT_ID') ||
    trimmed.includes('MY_APP_URL')
  );
}

export function formatMissingConfigMessage(
  spec: ConfigVarSpec,
  status: Exclude<ConfigStatus, 'CONFIGURED'>,
  mode: 'development' | 'staging' | 'production'
): string {
  const severity =
    mode === 'production' && spec.requiredInProduction
      ? 'REQUIRED FOR PRODUCTION'
      : spec.requiredInPreview
        ? 'REQUIRED'
        : 'DEFERRED / OPTIONAL';
  const stateText = status === 'MISSING' ? 'is not set' : 'still holds a placeholder value';
  return `[${severity}] ${spec.key} ${stateText}. ${spec.remediation}`;
}

export function validateEnvironmentConfig(
  envMap: Record<string, string | undefined>,
  mode: 'development' | 'staging' | 'production' = 'development'
): ConfigValidationReport {
  const items: ConfigCheckItem[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];

  let configuredCount = 0;
  let placeholderCount = 0;
  let missingCount = 0;

  for (const spec of CONFIG_VAR_SPECS) {
    const raw = envMap[spec.key];
    const trimmed = typeof raw === 'string' ? raw.trim() : '';

    let status: ConfigStatus;
    let message: string;

    if (!trimmed) {
      status = 'MISSING';
      missingCount += 1;
      message = formatMissingConfigMessage(spec, status, mode);
    } else if (isPlaceholderValue(trimmed)) {
      status = 'PLACEHOLDER';
      placeholderCount += 1;
      message = formatMissingConfigMessage(spec, status, mode);
    } else {
      status = 'CONFIGURED';
      configuredCount += 1;
      // Never echo the actual value — confirm presence only.
      message = `${spec.key} is present (value hidden for security).`;
    }

    if (status !== 'CONFIGURED') {
      if (spec.requiredInPreview) {
        errors.push(message);
      } else if (mode === 'production' && spec.requiredInProduction) {
        errors.push(message);
      } else {
        warnings.push(message);
      }
    }

    items.push({
      key: spec.key,
      scope: spec.scope,
      status,
      requiredInProduction: spec.requiredInProduction,
      requiredInPreview: spec.requiredInPreview,
      description: spec.description,
      message,
    });
  }

  return {
    mode,
    readyForPreview: items.every((item) => !item.requiredInPreview || item.status === 'CONFIGURED'),
    readyForProduction: items.every(
      (item) => !item.requiredInProduction || item.status === 'CONFIGURED'
    ),
    configuredCount,
    placeholderCount,
    missingCount,
    items,
    errors,
    warnings,
  };
}

export function validateFirebaseConfigObject(
  candidate: FirebaseConfigCandidate | null | undefined
): FirebaseConfigValidationResult {
  const requiredKeys: (keyof FirebaseConfigCandidate)[] = [
    'apiKey',
    'authDomain',
    'projectId',
    'storageBucket',
    'messagingSenderId',
    'appId',
    'firestoreDatabaseId',
  ];

  const missingKeys: string[] = [];
  const placeholderKeys: string[] = [];
  const errors: string[] = [];

  if (!candidate || typeof candidate !== 'object') {
    return {
      valid: false,
      missingKeys: [...requiredKeys],
      placeholderKeys: [],
      errors: [
        'Firebase configuration object is missing. Restore firebase-applet-config.json before enabling cloud sync.',
      ],
    };
  }

  for (const key of requiredKeys) {
    const val = candidate[key];
    if (typeof val !== 'string' || !val.trim()) {
      missingKeys.push(key);
      errors.push(
        `Missing Firebase config field "${key}". Cloud sync cannot run properly until firebase-applet-config.json defines "${key}".`
      );
    } else if (isPlaceholderValue(val)) {
      placeholderKeys.push(key);
      errors.push(
        `Firebase config field "${key}" still uses a placeholder value. Run Firebase provisioning before syncing live data.`
      );
    }
  }

  return {
    valid: missingKeys.length === 0 && placeholderKeys.length === 0,
    missingKeys,
    placeholderKeys,
    errors,
  };
}

/**
 * Safe browser-side summary that checks Vite public overrides without reading
 * or exposing any private server-side secrets.
 */
export function getSafeClientConfigReport(
  firebaseConfigObj: FirebaseConfigCandidate
): {
  envReport: ConfigValidationReport;
  firebaseStatus: FirebaseConfigValidationResult;
} {
  const viteEnv =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env as Record<string, string | undefined>)
      : {};

  // Only inspect intentionally public VITE_* keys plus fallback Firebase status.
  const safeMap: Record<string, string | undefined> = {
    VITE_FIREBASE_API_KEY: viteEnv.VITE_FIREBASE_API_KEY ?? firebaseConfigObj.apiKey,
    VITE_FIREBASE_AUTH_DOMAIN: viteEnv.VITE_FIREBASE_AUTH_DOMAIN ?? firebaseConfigObj.authDomain,
    VITE_FIREBASE_PROJECT_ID: viteEnv.VITE_FIREBASE_PROJECT_ID ?? firebaseConfigObj.projectId,
    VITE_FIREBASE_STORAGE_BUCKET:
      viteEnv.VITE_FIREBASE_STORAGE_BUCKET ?? firebaseConfigObj.storageBucket,
    VITE_FIREBASE_MESSAGING_SENDER_ID:
      viteEnv.VITE_FIREBASE_MESSAGING_SENDER_ID ?? firebaseConfigObj.messagingSenderId,
    VITE_FIREBASE_APP_ID: viteEnv.VITE_FIREBASE_APP_ID ?? firebaseConfigObj.appId,
    VITE_FIREBASE_DATABASE_ID:
      viteEnv.VITE_FIREBASE_DATABASE_ID ?? firebaseConfigObj.firestoreDatabaseId,
    VITE_FIREBASE_APP_CHECK_SITE_KEY: viteEnv.VITE_FIREBASE_APP_CHECK_SITE_KEY,
  };

  return {
    envReport: validateEnvironmentConfig(safeMap, 'development'),
    firebaseStatus: validateFirebaseConfigObject(firebaseConfigObj),
  };
}
