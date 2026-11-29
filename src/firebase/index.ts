import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAI, GoogleAIBackend, type AI } from 'firebase/ai';
import { ensureAppCheck } from './appcheck';
import { getFirebaseEnvStatus, getFirebaseOptions, type FirebaseEnvStatus } from './config';

export interface FirebaseRuntime {
  app: FirebaseApp;
  ai: AI;
}

let cachedRuntime: FirebaseRuntime | null = null;

export { getFirebaseEnvStatus, type FirebaseEnvStatus };
export {
  DEFAULT_DLP_POLICY,
  loadDlpPolicy,
  matchesStrictLocalDomain,
  type DlpPolicyConfig,
} from './remoteConfig';

/**
 * Lazily initializes Firebase App -> App Check (must precede AI Logic) -> AI Logic (GoogleAIBackend).
 * Returns null if `.env.local` has not been configured yet so on-device workflows can still run.
 */
export function getFirebaseRuntime(): FirebaseRuntime | null {
  if (cachedRuntime) return cachedRuntime;

  const options = getFirebaseOptions();
  if (!options) return null;

  const app = getApps().length > 0 ? getApps()[0] : initializeApp(options);
  ensureAppCheck(app);
  const ai = getAI(app, { backend: new GoogleAIBackend() });

  cachedRuntime = { app, ai };
  return cachedRuntime;
}
