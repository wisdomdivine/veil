import type { FirebaseApp } from 'firebase/app';
import {
  fetchAndActivate,
  getRemoteConfig,
  getValue,
  type RemoteConfig,
} from 'firebase/remote-config';

export interface DlpPolicyConfig {
  localCharLimit: number;
  cloudModel: string;
  cloudEnabled: boolean;
  strictLocalDomains: string[];
  orgRedactionTerms: string[];
  configSource: 'remote' | 'defaults';
  lastFetchedAt: number | null;
  fetchError: string | null;
}

export const DEFAULT_DLP_POLICY: DlpPolicyConfig = {
  localCharLimit: 6000,
  cloudModel: 'gemini-3.5-flash-lite',
  cloudEnabled: true,
  strictLocalDomains: [
    'console.aws.amazon.com',
    'dashboard.stripe.com',
    'chase.com',
    'bankofamerica.com',
    'mychart',
    'ehr',
  ],
  orgRedactionTerms: [],
  configSource: 'defaults',
  lastFetchedAt: null,
  fetchError: null,
};

const REMOTE_CONFIG_DEFAULTS = {
  local_char_limit: DEFAULT_DLP_POLICY.localCharLimit,
  cloud_model: DEFAULT_DLP_POLICY.cloudModel,
  cloud_enabled: DEFAULT_DLP_POLICY.cloudEnabled,
  strict_local_domains: DEFAULT_DLP_POLICY.strictLocalDomains.join(','),
  org_redaction_terms: '',
};

let rcInstance: RemoteConfig | null = null;

function parseCsvList(raw: string): string[] {
  return raw
    .split(/[\n,]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function readPolicyFromRc(rc: RemoteConfig, fetchError: string | null): DlpPolicyConfig {
  const limitVal = getValue(rc, 'local_char_limit');
  const modelVal = getValue(rc, 'cloud_model');
  const enabledVal = getValue(rc, 'cloud_enabled');
  const domainsVal = getValue(rc, 'strict_local_domains');
  const termsVal = getValue(rc, 'org_redaction_terms');

  const anyRemote = [limitVal, modelVal, enabledVal, domainsVal, termsVal].some(
    (v) => v.getSource() === 'remote'
  );

  const parsedLimit = Number(limitVal.asNumber());
  const localCharLimit =
    Number.isFinite(parsedLimit) && parsedLimit >= 200 ? parsedLimit : DEFAULT_DLP_POLICY.localCharLimit;

  const cloudModel = modelVal.asString().trim() || DEFAULT_DLP_POLICY.cloudModel;
  const cloudEnabled = enabledVal.asBoolean();
  const strictLocalDomains = parseCsvList(domainsVal.asString());
  const orgRedactionTerms = parseCsvList(termsVal.asString());

  return {
    localCharLimit,
    cloudModel,
    cloudEnabled,
    strictLocalDomains,
    orgRedactionTerms,
    configSource: anyRemote ? 'remote' : 'defaults',
    lastFetchedAt: rc.fetchTimeMillis > 0 ? rc.fetchTimeMillis : null,
    fetchError,
  };
}

export async function loadDlpPolicy(
  app: FirebaseApp | null,
  forceRefresh = false
): Promise<DlpPolicyConfig> {
  if (!app) {
    return { ...DEFAULT_DLP_POLICY, fetchError: null };
  }

  try {
    if (!rcInstance) {
      rcInstance = getRemoteConfig(app);
      rcInstance.defaultConfig = REMOTE_CONFIG_DEFAULTS;
      rcInstance.settings = {
        minimumFetchIntervalMillis: 15_000,
        fetchTimeoutMillis: 8_000,
      };
    }

    if (forceRefresh) {
      rcInstance.settings.minimumFetchIntervalMillis = 0;
    } else {
      rcInstance.settings.minimumFetchIntervalMillis = 15_000;
    }

    await fetchAndActivate(rcInstance);
    return readPolicyFromRc(rcInstance, null);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Remote Config fetch failed';
    if (rcInstance) {
      return readPolicyFromRc(rcInstance, message);
    }
    return {
      ...DEFAULT_DLP_POLICY,
      fetchError: message,
    };
  }
}

export function matchesStrictLocalDomain(
  urlOrHost: string | null | undefined,
  strictDomains: string[]
): string | null {
  if (!urlOrHost) return null;
  const lower = urlOrHost.toLowerCase();
  for (const rule of strictDomains) {
    const normalized = rule.trim().toLowerCase();
    if (normalized && lower.includes(normalized)) {
      return rule;
    }
  }
  return null;
}
