import type { FirebaseOptions } from 'firebase/app';

export interface FirebaseEnvStatus {
  configured: boolean;
  missingFields: string[];
  hasDebugToken: boolean;
  projectId: string | null;
}

const RAW_CONFIG = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY?.trim() ?? '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() ?? '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim() ?? '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() ?? '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() ?? '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID?.trim() ?? '',
};

const PLACEHOLDER_RE = /^your-|00000000-0000|^123456789012$/;

function isRealValue(value: string): boolean {
  return Boolean(value) && !PLACEHOLDER_RE.test(value);
}

export function getFirebaseEnvStatus(): FirebaseEnvStatus {
  const required: Array<[string, string]> = [
    ['VITE_FIREBASE_API_KEY', RAW_CONFIG.apiKey],
    ['VITE_FIREBASE_PROJECT_ID', RAW_CONFIG.projectId],
    ['VITE_FIREBASE_APP_ID', RAW_CONFIG.appId],
  ];

  const missingFields = required
    .filter(([, val]) => !isRealValue(val))
    .map(([key]) => key);

  const debugToken = getDebugTokenFromEnv();

  return {
    configured: missingFields.length === 0,
    missingFields,
    hasDebugToken: Boolean(debugToken),
    projectId: isRealValue(RAW_CONFIG.projectId) ? RAW_CONFIG.projectId : null,
  };
}

export function getFirebaseOptions(): FirebaseOptions | null {
  const status = getFirebaseEnvStatus();
  if (!status.configured) return null;

  return {
    apiKey: RAW_CONFIG.apiKey,
    authDomain: RAW_CONFIG.authDomain || `${RAW_CONFIG.projectId}.firebaseapp.com`,
    projectId: RAW_CONFIG.projectId,
    storageBucket: RAW_CONFIG.storageBucket || undefined,
    messagingSenderId: RAW_CONFIG.messagingSenderId || undefined,
    appId: RAW_CONFIG.appId,
  };
}

export function getDebugTokenFromEnv(): string | null {
  const token = import.meta.env.VITE_FIREBASE_APPCHECK_DEBUG_TOKEN?.trim() ?? '';
  if (!token || PLACEHOLDER_RE.test(token)) return null;
  return token;
}
