import { describe, expect, it } from 'vitest';
import { parseAnalysisMarkdown } from './parser';

describe('parseAnalysisMarkdown', () => {
  it('parses four clean sections and sorts findings by severity', () => {
    const md = `## Summary
This lease asks [PERSON_1] to pay $2,450 each month starting December 1, 2026.

## Key details
* Rent is $2,450.00 due on the 1st of every month.
* Security deposit is $2,450.00 under [ACCOUNT_1].

## Things to watch
* [LOW] Repair cost floor: "first $350.00 of any plumbing, HVAC, or appliance repair". You pay the first $350 on repairs even if not your fault.
* [HIGH] Automatic renewal jump: "automatically renew for an additional twelve (12) month term at a twelve percent (12%) rental increase". Missing a 90 day notice locks you in at 12% higher rent.

## Questions to ask
1. Can we shorten the notice window to 30 days?
2. Can landlord entry require 24 hours written notice?`;

    const parsed = parseAnalysisMarkdown(md);
    expect(parsed.parsedCleanly).toBe(true);
    expect(parsed.summary).toContain('[PERSON_1]');
    expect(parsed.keyDetails).toHaveLength(2);
    expect(parsed.findings).toHaveLength(2);
    expect(parsed.findings[0].severity).toBe('high');
    expect(parsed.findings[0].quote).toContain('twelve percent');
    expect(parsed.findings[1].severity).toBe('low');
    expect(parsed.questions).toHaveLength(2);
  });

  it('merges Cloud Function Calling findings without duplicating items', () => {
    const md = `## Summary
Short overview.

## Key details
* Key item one.

## Things to watch
* [HIGH] Unlimited liability: No cap on contractor damages.

## Questions to ask
* Can we cap liability?`;

    const parsed = parseAnalysisMarkdown(md, [
      {
        id: 'tool-0',
        severity: 'high',
        title: 'Unlimited liability',
        quote: 'indemnify, and hold harmless Client without any financial cap',
        reason: 'Contractor carries uncapped risk.',
      },
      {
        id: 'tool-1',
        severity: 'medium',
        title: 'IP background license',
        quote: 'irrevocable, perpetual, royalty free license to any background code',
        reason: 'Broad license over your existing utilities.',
      },
    ]);

    expect(parsed.findings).toHaveLength(2);
    expect(parsed.findings[0].quote).toContain('without any financial cap');
    expect(parsed.findings[1].title).toBe('IP background license');
  });
});
