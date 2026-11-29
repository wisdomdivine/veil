import type { FirebaseApp } from 'firebase/app';
import { CustomProvider, initializeAppCheck, type AppCheck } from 'firebase/app-check';
import { getDebugTokenFromEnv } from './config';

let appCheckInstance: AppCheck | null = null;

/**
 * Initializes Firebase App Check using a debug token + CSP-safe CustomProvider fallback.
 *
 * Chrome MV3 extensions enforce `script-src 'self'`, which blocks remote reCAPTCHA scripts.
 * Assigning `self.FIREBASE_APPCHECK_DEBUG_TOKEN` before `initializeAppCheck` activates
 * Firebase's built-in DebugProvider (`exchangeDebugToken`) without touching the DOM or
 * loading external scripts.
 */
export function ensureAppCheck(app: FirebaseApp): AppCheck {
  if (appCheckInstance) return appCheckInstance;

  const debugToken = getDebugTokenFromEnv();
  const target = globalThis as typeof globalThis & {
    FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean | string;
  };

  if (debugToken) {
    target.FIREBASE_APPCHECK_DEBUG_TOKEN = debugToken;
  } else {
    // Enables automatic debug UUID logging in DevTools if no static token was provided in .env.local.
    target.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
  }

  const cspSafeProvider = new CustomProvider({
    getToken: async () => {
      throw new Error(
        'App Check debug token is not active. Set VITE_FIREBASE_APPCHECK_DEBUG_TOKEN in .env.local (see SETUP.md).'
      );
    },
  });

  appCheckInstance = initializeAppCheck(app, {
    provider: cspSafeProvider,
    isTokenAutoRefreshEnabled: true,
  });

  return appCheckInstance;
}
