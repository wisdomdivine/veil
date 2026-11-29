import { describe, expect, it } from 'vitest';
import { DEFAULT_DLP_POLICY, matchesStrictLocalDomain } from './remoteConfig';

describe('Remote Config DLP policy helpers', () => {
  it('matches restricted local-only domains case-insensitively', () => {
    expect(
      matchesStrictLocalDomain(
        'https://console.aws.amazon.com/iam/home',
        DEFAULT_DLP_POLICY.strictLocalDomains
      )
    ).toBe('console.aws.amazon.com');

    expect(
      matchesStrictLocalDomain(
        'https://MyChart.HospitalOrg.com/billing',
        DEFAULT_DLP_POLICY.strictLocalDomains
      )
    ).toBe('mychart');

    expect(
      matchesStrictLocalDomain('https://example.com/lease', DEFAULT_DLP_POLICY.strictLocalDomains)
    ).toBeNull();
  });
});
