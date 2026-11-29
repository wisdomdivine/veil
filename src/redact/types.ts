export type EntityCategory =
  | 'PRIVATE_KEY'
  | 'DB_URI'
  | 'JWT'
  | 'API_KEY'
  | 'EMAIL'
  | 'IBAN'
  | 'SSN'
  | 'CARD'
  | 'ACCOUNT'
  | 'PHONE'
  | 'IP_ADDR'
  | 'DOB'
  | 'ADDRESS'
  | 'PERSON'
  | 'ORG_TERM';

export interface RedactionMatch {
  placeholder: string;
  category: EntityCategory;
  original: string;
  count: number;
}

export interface RedactionStats {
  totalMatches: number;
  uniqueEntities: number;
  byCategory: Partial<Record<EntityCategory, number>>;
  semanticEntitiesAdded: number;
}

export interface RedactionResult {
  redactedText: string;
  matches: RedactionMatch[];
  stats: RedactionStats;
  /** Ephemeral in-memory map: placeholder -> original value. Never persisted. */
  placeholderMap: Record<string, string>;
}
