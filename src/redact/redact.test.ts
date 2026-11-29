import { describe, expect, it } from 'vitest';
import { passesLuhnCheck, redactDocument, rehydrateWithMap } from './index';
import { SAMPLE_DOCUMENTS } from '../samples';

describe('Luhn validator', () => {
  it('accepts valid card numbers and rejects arbitrary invoice numbers', () => {
    expect(passesLuhnCheck('4111-1111-1111-1111')).toBe(true);
    expect(passesLuhnCheck('4242 4242 4242 4242')).toBe(true);
    expect(passesLuhnCheck('9999-1234-5678-9012')).toBe(false);
    expect(passesLuhnCheck('0000000000000000')).toBe(false);
  });
});

describe('RedactionVault detectors & consistency', () => {
  it('redacts dev secrets, PII, and keeps money and normal dates intact', () => {
    const input = [
      'Tenant: Elena Rostova (elena.rostova@example.com, (512) 555-0192)',
      'Monthly Rent: $2,450.00 due 2026-12-01. Late fee: $125.00.',
      'DATABASE_URL=postgres://admin:SuperSecret99@10.0.4.12:5432/appdb',
      'STRIPE_KEY=sk_live_51N9xFakeSecretKey9876543210ABCDEF',
      'Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NSJ9.signature_abcdef123',
      'Invoice #9999123456789012 vs Card 4111-1111-1111-1111',
      'Contact Elena Rostova again at elena.rostova@example.com.',
    ].join('\n');

    const { result, rehydrate } = redactDocument(input);

    // Consistency across repeated occurrences
    const elenaMatches = result.redactedText.match(/\[PERSON_1\]/g) ?? [];
    expect(elenaMatches.length).toBe(2);
    const emailMatches = result.redactedText.match(/\[EMAIL_1\]/g) ?? [];
    expect(emailMatches.length).toBe(2);

    // Money and ordinary dates stay untouched for clause reasoning
    expect(result.redactedText).toContain('$2,450.00');
    expect(result.redactedText).toContain('2026-12-01');
    expect(result.redactedText).toContain('$125.00');

    // Non-Luhn 16-digit invoice reference is preserved, real Luhn card is redacted
    expect(result.redactedText).toContain('9999123456789012');
    expect(result.redactedText).not.toContain('4111-1111-1111-1111');
    expect(result.redactedText).toContain('[CARD_1]');

    // Secrets removed
    expect(result.redactedText).not.toContain('SuperSecret99');
    expect(result.redactedText).not.toContain('sk_live_');
    expect(result.redactedText).not.toContain('eyJhbGciOiJIUzI1NiJ9');

    // Round-trip rehydration restores exact originals
    const modelReply =
      'Follow up with [PERSON_1] at [EMAIL_1] regarding [DB_URI_1] and card [CARD_1].';
    const restored = rehydrate(modelReply);
    expect(restored).toContain('Elena Rostova');
    expect(restored).toContain('elena.rostova@example.com');
    expect(restored).toContain('postgres://admin:SuperSecret99@10.0.4.12:5432/appdb');
    expect(restored).toContain('4111-1111-1111-1111');
  });

  it('does not redact common legal/medical/tech headings as person names', () => {
    const input =
      'Security Deposit and Auto Renewal apply to Monthly Rent. Out of Network Anesthesiology Surcharge, Exclusivity Window, policy modification, and Null Pointer Error Boundary are excluded.';
    const { result } = redactDocument(input);
    expect(result.redactedText).toBe(input);
    expect(result.stats.totalMatches).toBe(0);
  });

  it('redacts Account Manager Hannah Reed cleanly and preserves trailing space after cards', () => {
    const input =
      'Introduced via Account Manager Hannah Reed (hannah.reed@example.com) for card 4111-1111-1111-1111 on retry #4.';
    const { result, rehydrate } = redactDocument(input);
    expect(result.redactedText).toContain('[PERSON_1] ([EMAIL_1])');
    expect(result.redactedText).toContain('card [CARD_1] on retry #4.');
    expect(result.redactedText).not.toContain('Hannah Reed');
    expect(rehydrate(result.redactedText)).toBe(input);
  });

  it('redacts custom extra terms, org terms, and semantic Nano entities', () => {
    const input = 'Internal briefing on Project Orion acquisition by Northstar Labs.';
    const { result, rehydrate } = redactDocument(input, {
      extraTerms: ['Project Orion'],
      semanticEntities: [{ value: 'Northstar Labs', category: 'ORG_TERM' }],
    });

    expect(result.redactedText).not.toContain('Project Orion');
    expect(result.redactedText).not.toContain('Northstar Labs');
    expect(result.stats.semanticEntitiesAdded).toBe(1);
    expect(rehydrate(result.redactedText)).toBe(input);
  });

  it('rehydrateWithMap handles spacing variations and avoids [PERSON_1] colliding with [PERSON_10]', () => {
    const map: Record<string, string> = {};
    for (let i = 1; i <= 10; i++) {
      map[`[PERSON_${i}]`] = `User_${i}`;
    }
    const output = 'Comparing [PERSON_1] with [PERSON_10] and [ PERSON_2 ].';
    const restored = rehydrateWithMap(output, map);
    expect(restored).toBe('Comparing User_1 with User_10 and User_2.');
  });
});

describe('Sample documents leak test', () => {
  for (const sample of SAMPLE_DOCUMENTS) {
    it(`leaks zero planted PII/secrets on sample: ${sample.id}`, () => {
      const { result, rehydrate } = redactDocument(sample.text);
      for (const secret of sample.sensitiveMarkers) {
        expect(result.redactedText).not.toContain(secret);
      }
      expect(result.stats.totalMatches).toBeGreaterThan(0);
      expect(rehydrate(result.redactedText)).toBe(sample.text);
    });
  }
});
