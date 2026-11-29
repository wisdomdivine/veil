import { passesLuhnCheck } from './luhn';
import { NON_PERSON_PHRASES, NON_PERSON_WORDS } from './stoplist';
import type { EntityCategory, RedactionMatch, RedactionResult, RedactionStats } from './types';

interface Span {
  start: number;
  end: number;
  category: EntityCategory;
  original: string;
}

export interface RedactOptions {
  extraTerms?: string[];
  semanticEntities?: Array<{ value: string; category?: EntityCategory }>;
}

const PERSON_LABEL_REGEX =
  /\b(Tenant|Landlord|Lessor|Lessee|Patient|Subscriber|Client|Customer|Contractor|Provider|Consultant|Vendor|Signed by|Prepared for|Attention|Attn|Bill to|Name|Representative|Contact|Employee|Manager|Reporter|Assignee)\s*[:\-]\s*([A-Z][a-zA-Z'-]+(?:\s+[A-Z]\.?)?(?:\s+[A-Z][a-zA-Z'-]+){1,2})/g;

const HONORIFIC_PERSON_REGEX =
  /\b(Dr\.|Mr\.|Mrs\.|Ms\.|Prof\.)\s+([A-Z][a-zA-Z'-]+(?:\s+[A-Z][a-zA-Z'-]+){0,2})/g;

const HEURISTIC_PERSON_REGEX = /\b([A-Z][a-z]{1,18}(?:\s+[A-Z][a-z]{1,18}){1,2})\b/g;

function looksLikePersonName(candidate: string): boolean {
  const normalized = candidate.trim().toLowerCase();
  if (NON_PERSON_PHRASES.has(normalized)) return false;
  const parts = candidate.trim().split(/\s+/);
  if (parts.length < 2 || parts.length > 3) return false;
  for (const part of parts) {
    if (NON_PERSON_WORDS.has(part.toLowerCase())) {
      return false;
    }
  }
  return true;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Ephemeral in-memory redaction vault.
 * Detects secrets and PII locally, assigns deterministic placeholders per document,
 * and rehydrates responses without ever writing original values to disk or storage.
 */
export class RedactionVault {
  private valueToPlaceholder = new Map<string, string>();
  private placeholderToMatch = new Map<string, RedactionMatch>();
  private categoryCounters = new Map<EntityCategory, number>();
  private semanticEntitiesCount = 0;

  private getOrAssignPlaceholder(original: string, category: EntityCategory): string {
    const existing = this.valueToPlaceholder.get(original);
    if (existing) {
      const entry = this.placeholderToMatch.get(existing)!;
      entry.count += 1;
      return existing;
    }

    const nextNum = (this.categoryCounters.get(category) ?? 0) + 1;
    this.categoryCounters.set(category, nextNum);
    const placeholder = `[${category}_${nextNum}]`;

    this.valueToPlaceholder.set(original, placeholder);
    this.placeholderToMatch.set(placeholder, {
      placeholder,
      category,
      original,
      count: 1,
    });

    return placeholder;
  }

  private collectSpans(text: string, options?: RedactOptions): Span[] {
    const spans: Span[] = [];

    const addSpan = (start: number, end: number, category: EntityCategory, original: string) => {
      if (end <= start || !original.trim()) return;
      spans.push({ start, end, category, original });
    };

    const runRegex = (
      regex: RegExp,
      category: EntityCategory,
      groupIndex = 0,
      validator?: (val: string) => boolean
    ) => {
      regex.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = regex.exec(text)) !== null) {
        const value = match[groupIndex];
        if (!value) continue;
        if (validator && !validator(value)) continue;
        const offsetInMatch = groupIndex === 0 ? 0 : match[0].indexOf(value);
        if (offsetInMatch < 0) continue;
        const start = match.index + offsetInMatch;
        addSpan(start, start + value.length, category, value);
      }
    };

    // 1. Custom / Org terms (longest first to avoid partial shadowing)
    const terms = (options?.extraTerms ?? [])
      .map((t) => t.trim())
      .filter((t) => t.length >= 2)
      .sort((a, b) => b.length - a.length);

    for (const term of terms) {
      const boundaryStart = /^[A-Za-z0-9]/.test(term) ? '\\b' : '';
      const boundaryEnd = /[A-Za-z0-9]$/.test(term) ? '\\b' : '';
      const rx = new RegExp(`${boundaryStart}${escapeRegExp(term)}${boundaryEnd}`, 'gi');
      runRegex(rx, 'ORG_TERM', 0);
    }

    // 2. Semantic entities discovered by on-device Gemini Nano
    for (const entity of options?.semanticEntities ?? []) {
      const val = entity.value.trim();
      if (val.length < 3) continue;
      const rx = new RegExp(escapeRegExp(val), 'g');
      runRegex(rx, entity.category ?? 'ORG_TERM', 0, () => {
        this.semanticEntitiesCount += 1;
        return true;
      });
    }

    // 3. PEM Private Key blocks
    runRegex(
      /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]+?-----END [A-Z0-9 ]*PRIVATE KEY-----/g,
      'PRIVATE_KEY'
    );

    // 4. Database / Service URIs with credentials
    runRegex(
      /(?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|redis|rediss|amqp|amqps):\/\/[^:\s/]+:[^@\s]+@[^\s"'`<>]+/gi,
      'DB_URI'
    );

    // 5. JWT tokens
    runRegex(/\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, 'JWT');

    // 6. Developer API keys, Bearer tokens & labeled secret assignments
    runRegex(
      /\b(?:sk_(?:live|test)_[0-9A-Za-z]{16,}|pk_(?:live|test)_[0-9A-Za-z]{16,}|rk_(?:live|test)_[0-9A-Za-z]{16,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{35}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|xox[baprs]-[0-9A-Za-z-]{10,}|sk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,})\b/g,
      'API_KEY'
    );
    runRegex(/\bBearer\s+([A-Za-z0-9._\-+/=]{16,})/g, 'API_KEY', 1);
    runRegex(
      /\b(?:api[_-]?key|secret[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret|db[_-]?password|password|webhook[_-]?secret|signing[_-]?secret)\s*[:=]\s*["']?([A-Za-z0-9._\-+/=!@#$%^&*]{8,})["']?/gi,
      'API_KEY',
      1
    );

    // 7. Email addresses
    runRegex(/\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g, 'EMAIL');

    // 8. IBANs
    runRegex(/\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]){11,30}\b/g, 'IBAN');

    // 9. SSN / National IDs
    runRegex(/\b\d{3}-\d{2}-\d{4}\b/g, 'SSN');
    runRegex(
      /\b(?:SSN|Social\s+Security|National\s+ID|TIN|NIN)\s*(?:#|No\.?|Number)?\s*[:#]\s*([A-Z0-9-]{6,14})\b/gi,
      'SSN',
      1
    );

    // 10. Payment cards (Luhn-verified, never consume trailing whitespace)
    runRegex(/\b\d(?:[ -]?\d){12,18}\b/g, 'CARD', 0, (candidate) => passesLuhnCheck(candidate));

    // 11. Account / Routing / Policy / MRN / Patient / Customer IDs (requires separator or digits)
    runRegex(
      /\b(?:Account|Acct|Routing|ABA|Sort\s+Code|Policy|Member\s+ID|Patient\s+ID|MRN|Customer\s+ID)\s*(?:#|No\.?|Number)?\s*[:#-]\s*([A-Z0-9-]{5,24})\b/gi,
      'ACCOUNT',
      1
    );
    runRegex(
      /\b(?:Account|Acct|Routing|ABA|Sort\s+Code|Policy|Member\s+ID|Patient\s+ID|MRN|Customer\s+ID)\s+((?=[A-Z0-9-]*\d)[A-Z0-9-]{5,24})\b/gi,
      'ACCOUNT',
      1
    );

    // 12. Phone numbers (guarding against ISO dates YYYY-MM-DD)
    runRegex(
      /(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?|\b\d{3}[\s.-])\d{3,4}[\s.-]?\d{4}\b/g,
      'PHONE',
      0,
      (val) => !/^\d{4}-\d{2}-\d{2}$/.test(val.trim())
    );

    // 13. IPv4 addresses (private/public host IPs in logs, guarding against semver like 1.2.3)
    runRegex(
      /\b(?:(?:25[0-5]|2[0-4]\d|1?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|1?\d\d?)(?:\/\d{1,2})?\b/g,
      'IP_ADDR',
      0,
      (val) => !val.startsWith('0.0.')
    );

    // 14. Date of Birth (only labeled DOBs — ordinary contract dates are preserved)
    runRegex(
      /\b(?:Date\s+of\s+Birth|DOB|Birthdate|Born)\s*[:\-]?\s*([A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4}|\d{1,4}[-/]\d{1,2}[-/]\d{2,4})\b/gi,
      'DOB',
      1
    );

    // 15. Physical Street & City/State/ZIP Addresses
    runRegex(
      /\b\d{1,5}\s+[A-Z][a-zA-Z0-9.'-]+(?:\s+[A-Z]?[a-zA-Z0-9.'-]+){0,3}\s+(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Drive|Dr|Court|Ct|Way|Parkway|Pkwy|Circle|Cir|Place|Pl|Terrace|Ter)\.?(?:,?\s*(?:Apt|Apartment|Suite|Ste|Unit|#)\s*[A-Za-z0-9-]+)?\b/g,
      'ADDRESS'
    );
    runRegex(
      /\b[A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?,\s*[A-Z]{2}\s+\d{5}(?:-\d{4})?\b/g,
      'ADDRESS'
    );

    // 16. Person names (labeled first, then honorifics, then stoplist-filtered heuristic)
    runRegex(PERSON_LABEL_REGEX, 'PERSON', 2, (val) => !NON_PERSON_PHRASES.has(val.toLowerCase()));
    runRegex(HONORIFIC_PERSON_REGEX, 'PERSON', 2);

    HEURISTIC_PERSON_REGEX.lastIndex = 0;
    let personMatch: RegExpExecArray | null;
    while ((personMatch = HEURISTIC_PERSON_REGEX.exec(text)) !== null) {
      const candidate = personMatch[1];
      if (!candidate) continue;
      if (looksLikePersonName(candidate)) {
        addSpan(personMatch.index, personMatch.index + candidate.length, 'PERSON', candidate);
      } else {
        // Advance past only the first word so e.g. "Contact Elena Rostova" still tests "Elena Rostova"
        const firstSpace = candidate.search(/\s+/);
        if (firstSpace > 0) {
          HEURISTIC_PERSON_REGEX.lastIndex = personMatch.index + firstSpace + 1;
        }
      }
    }

    return spans;
  }

  /**
   * Resolves overlapping spans deterministically (earlier start wins; on tie, longer span wins).
   */
  private resolveOverlaps(spans: Span[]): Span[] {
    const sorted = [...spans].sort((a, b) => {
      if (a.start !== b.start) return a.start - b.start;
      return b.end - b.start - (a.end - a.start);
    });

    const accepted: Span[] = [];
    let cursor = 0;

    for (const span of sorted) {
      if (span.start < cursor) continue;
      accepted.push(span);
      cursor = span.end;
    }

    return accepted;
  }

  redact(text: string, options?: RedactOptions): RedactionResult {
    const rawSpans = this.collectSpans(text, options);
    const spans = this.resolveOverlaps(rawSpans);

    let output = '';
    let lastIdx = 0;

    for (const span of spans) {
      output += text.slice(lastIdx, span.start);
      const placeholder = this.getOrAssignPlaceholder(span.original, span.category);
      output += placeholder;
      lastIdx = span.end;
    }
    output += text.slice(lastIdx);

    const matches = Array.from(this.placeholderToMatch.values());
    const byCategory: Partial<Record<EntityCategory, number>> = {};
    let totalMatches = 0;

    for (const m of matches) {
      totalMatches += m.count;
      byCategory[m.category] = (byCategory[m.category] ?? 0) + m.count;
    }

    const placeholderMap: Record<string, string> = {};
    for (const m of matches) {
      placeholderMap[m.placeholder] = m.original;
    }

    const stats: RedactionStats = {
      totalMatches,
      uniqueEntities: matches.length,
      byCategory,
      semanticEntitiesAdded: this.semanticEntitiesCount,
    };

    return {
      redactedText: output,
      matches,
      stats,
      placeholderMap,
    };
  }

  rehydrate(text: string): string {
    let result = text;
    // Replace longer placeholder keys first so [PERSON_10] doesn't collide with [PERSON_1]
    const entries = Array.from(this.placeholderToMatch.values()).sort(
      (a, b) => b.placeholder.length - a.placeholder.length
    );

    for (const entry of entries) {
      const inner = entry.placeholder.slice(1, -1);
      const tolerantRx = new RegExp(`\\[\\s*${escapeRegExp(inner)}\\s*\\]`, 'g');
      result = result.replace(tolerantRx, () => entry.original);
    }

    return result;
  }
}

export function redactDocument(text: string, options?: RedactOptions): {
  result: RedactionResult;
  rehydrate: (modelOutput: string) => string;
} {
  const vault = new RedactionVault();
  const result = vault.redact(text, options);
  return {
    result,
    rehydrate: (output: string) => vault.rehydrate(output),
  };
}

export function rehydrateWithMap(text: string, placeholderMap: Record<string, string>): string {
  let result = text;
  const entries = Object.entries(placeholderMap).sort((a, b) => b[0].length - a[0].length);
  for (const [placeholder, original] of entries) {
    const inner = placeholder.replace(/^\[|\]$/g, '');
    const tolerantRx = new RegExp(`\\[\\s*${escapeRegExp(inner)}\\s*\\]`, 'g');
    result = result.replace(tolerantRx, () => original);
  }
  return result;
}
