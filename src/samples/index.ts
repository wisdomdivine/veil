export type AnalysisPreset = 'contract' | 'incident';

export interface SampleDocument {
  id: string;
  title: string;
  subtitle: string;
  preset: AnalysisPreset;
  text: string;
  /** Synthetic PII/secrets planted in the sample, used by unit leak tests. */
  sensitiveMarkers: string[];
}

const SHORT_LEASE_TEXT = `RESIDENTIAL LEASE AGREEMENT EXCERPT
Property Address: 742 Evergreen Terrace, Apt 4B, Austin, TX 78701
Landlord: Marcus Vance (Apex Residential Partners)
Contact: marcus.vance@example.com | (512) 555-0148
Tenant: Elena Rostova
Tenant Email: elena.rostova@example.com | Phone: (512) 555-0192
Monthly Base Rent: $2,450.00 due on the 1st of each calendar month.
Security Deposit: $2,450.00 (Account #: ACCT-99284120)
Lease Term: 12 months commencing December 1, 2026 through November 30, 2027.

SECTION 4. AUTOMATIC RENEWAL AND HOLD-OVER
Unless Tenant delivers written notice via certified mail at least ninety (90) days prior to the expiration of the initial term, this Lease shall automatically renew for an additional twelve (12) month term at a twelve percent (12%) rental increase. Failure to vacate on the termination date triggers liquidated holdover rent equal to 250% of the daily base rent.

SECTION 9. LANDLORD ENTRY AND INSPECTION
Landlord, its agents, contractors, and prospective lenders may enter the Premises at any time with or without prior notice to Tenant for inspections, repairs, photographing, or showing the unit. Tenant waives any claim for quiet enjoyment interference arising from unannounced entry between 7:00 AM and 10:00 PM.

SECTION 14. REPAIRS AND DEDUCTIBLE
Tenant shall be solely responsible for the first $350.00 of any plumbing, HVAC, or appliance repair regardless of cause, and may not withhold rent under any circumstance.`;

const MEDICAL_BILL_TEXT = `MERCY VALLEY OUTPATIENT DIAGNOSTICS — ITEMIZED STATEMENT
Statement Date: November 18, 2026 | Due Date: December 18, 2026
Patient: Jordan Alvarez | DOB: 04/14/1989 | SSN: 123-45-6789
Patient ID: MRN-8841209 | Phone: (415) 555-0173 | Email: j.alvarez@example.com
Billing Address: 1840 Pine Ridge Road, San Francisco, CA 94109
Attending Physician: Dr. Priya Nair

LINE ITEMS:
1. 11/04/2026 | CPT 99214 | Outpatient Level 4 Consultation ............ $420.00
2. 11/04/2026 | CPT 93000 | 12-Lead Electrocardiogram (In-Network) ..... $310.00
3. 11/04/2026 | CPT 93000 | 12-Lead Electrocardiogram (Duplicate Entry). $310.00
4. 11/04/2026 | CPT 80053 | Comprehensive Metabolic Panel .............. $185.00
5. 11/04/2026 | OON-FAC   | Out-of-Network Anesthesiology Surcharge .... $1,890.00
6. 11/04/2026 | ADMIN-09  | Electronic Portal Processing Fee ........... $95.00

Insurance Paid: $610.00 | Patient Responsibility Due: $2,600.00
Note: Anesthesia services on 11/04/2026 were rendered inside our in-network clinic by an out-of-network contractor (Dr. Kevin Cho) without separate written consent. Balance transfers to collections after 30 days with 18% APR interest.`;

const INCIDENT_LOG_TEXT = `[2026-11-29T13:44:12Z] CRITICAL checkout-api-prod (pod 10.24.18.92)
Alert Owner: Devon Brooks (devon.brooks@example.com) | On-call: +1-206-555-0137
Customer Impacted: Nadia Patel (nadia.patel@example.com, Customer ID: CUS-904182)
Error: Unhandled StripeChargeException at BillingWorker.capture (src/workers/billing.ts:214)

Request Context Dump:
  Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c3JfODkyMSIsInJvbGUiOiJhZG1pbiIsImlhdCI6MTczMjg4MDAwMH0.dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk
  STRIPE_SECRET_KEY=sk_live_51N9xFakeSecretKey9876543210ABCDEF
  DATABASE_URL=postgres://prod_writer:Sup3rS3cretPass!@10.24.18.14:5432/payments_prod
  AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE

Trace:
  at PostgresPool.query (pg/pool.js:88:11) -> connection pool exhausted (max=20, waiting=148)
  at BillingWorker.capture -> retry loop triggered idempotency key mismatch on charge ch_991827
  Fallback webhook failed: 502 Bad Gateway from internal host 192.168.14.88:8080.
  Temporary card token check failed for card 4111-1111-1111-1111 on retry #4.`;

const LONG_INCIDENT_CHUNKS = Array.from({ length: 18 }, (_, idx) => {
  const shard = idx + 1;
  return `[2026-11-29T14:${String(shard).padStart(2, '0')}:09Z] WARN worker-eu-${shard} (host 10.88.14.${shard + 10})
Trace chunk #${shard}: Downstream retry exhausted on shard ${shard} after TLS handshake reset (504 Gateway Timeout).
Auth context refresh skipped for account CUS-771204 because cache lock exceeded 4500ms while draining queue checkout-events-${shard}.
Recommendation cue: Check replica pool saturation, circuit breaker threshold, and retry backoff jitter before re-enabling webhook fanout.`;
}).join('\n\n');

const LONG_INCIDENT_TEXT = `[2026-11-29T14:00:02Z] SEV1 INCIDENT SUMMARY — payments-gateway-eu (node 10.88.14.9)
Incident Commander: Claire Bennett (claire.bennett@example.com) | Pager: (312) 555-0194
Escalated Customer: Mateo Silva (mateo.silva@example.com)
Environment Secrets Exposed in Unmasked Crash Output:
  WEBHOOK_SECRET=whsec_demo_deploy_secret_99887766
  DATABASE_URL=postgres://deploy_admin:N3v3rPushTh1s!@10.88.14.9:5432/checkout_eu
  AWS_ACCESS_KEY_ID=AKIA9X8M7L6K5J4H3G2F
  Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJkZXBsb3lfYm90Iiwicm9sZSI6Im93bmVyIiwiaWF0IjoxNzMyOTAwMDAwfQ.x9LmPqR4sT7uVwXyZ0aBcDeFgHiJkLmNoPqRsTuVwXy

Root Exception:
  TimeoutError: Connection terminated unexpectedly at PostgresPool.connect (src/db/pool.ts:142)
  Secondary callback failed at webhook endpoint 192.168.42.18:8443 after 3 attempts.

${LONG_INCIDENT_CHUNKS}`;

const LONG_MSA_CLAUSES = Array.from({ length: 18 }, (_, idx) => {
  const sectionNum = idx + 4;
  return `SECTION ${sectionNum}. ENTERPRISE OPERATING COVENANT (${sectionNum}.1 - ${sectionNum}.4)
(${sectionNum}.1) Compliance Audit Rights. Client may upon 24 hours notice inspect Contractor's systems, source repositories, and sub-contractor records at Contractor's sole expense. Any audit revealing variance exceeding 1.5% shifts full legal and accounting fees ($450/hour minimum) to Contractor.
(${sectionNum}.2) Background & Insurance Requirements. Contractor shall continuously maintain $5,000,000 per-occurrence cyber liability and errors-and-omissions coverage naming Northstar Cloud Corp as additional insured, and shall provide 60 days advance notice before policy modification.
(${sectionNum}.3) Non-Solicitation & Exclusivity Window. During the Term and for thirty-six (36) months thereafter, Contractor shall not directly or indirectly develop competing workflow tooling or solicit any enterprise customer introduced via Account Manager Hannah Reed (hannah.reed@example.com).
(${sectionNum}.4) Liquidated SLA Credits. Every 15 minutes of unscheduled downtime beyond 99.99% monthly uptime triggers a 25% monthly fee credit up to 200% of total fees paid in the preceding quarter, payable within ten (10) business days.`;
}).join('\n\n');

const LONG_MSA_TEXT = `MASTER SERVICES AND INTELLECTUAL PROPERTY AGREEMENT
Effective Date: December 1, 2026
Client: Northstar Cloud Corp | Representative: Hannah Reed (hannah.reed@example.com)
Client Billing Contact: 400 Market Street, Suite 1200, San Francisco, CA 94105 | (415) 555-0119
Contractor: Samuel Okafor | Email: samuel.okafor@example.com | Phone: (646) 555-0184
Contractor Address: 88 Flatbush Avenue, Apt 9C, Brooklyn, NY 11217
Contractor Payout IBAN: DE89370400440532013000 | Tax ID / SSN: 987-65-4321
Project Fee: $28,000.00 fixed milestone total, payable Net-60 after Client's unilateral acceptance sign-off.

SECTION 1. COMPLETE INTELLECTUAL PROPERTY ASSIGNMENT & BACKGROUND IP WAIVER
Contractor irrevocably assigns to Client all right, title, and interest worldwide in all Deliverables, pre-existing utilities, reusable templates, open-source snippets, and general know-how created or incorporated during the engagement. Contractor waives all moral rights and grants Client an irrevocable, perpetual, royalty-free license to any background code merely referenced in deliverables.

SECTION 2. UNLIMITED INDEMNIFICATION & UNCAPPED LIABILITY
Contractor shall defend, indemnify, and hold harmless Client, its affiliates, officers, and customers from any third-party claims, regulatory fines, security incidents, or IP infringement allegations without any financial cap, including indirect, consequential, and lost-profit damages. Client's aggregate liability under this Agreement is strictly capped at $500.00 regardless of fault.

SECTION 3. ONE-SIDED TERMINATION FOR CONVENIENCE & CLAWBACK
Client may terminate this Agreement immediately without cause upon written email notice and owes zero payment for work-in-progress or unaccepted milestones; additionally, Client may claw back 50% of prior milestone payments if the project is cancelled before final launch. Contractor may not terminate early even for non-payment unless invoices remain unpaid for 120 consecutive days.

${LONG_MSA_CLAUSES}

SIGNATURES:
Prepared for: Hannah Reed | Signed by: Samuel Okafor
Emergency Escalation Key: API_KEY=sk_live_NorthstarDemo99887766554433`;

export const SAMPLE_DOCUMENTS: SampleDocument[] = [
  {
    id: 'short-lease',
    title: 'Short home lease',
    subtitle: 'Auto renewal and entry terms, stays on device',
    preset: 'contract',
    text: SHORT_LEASE_TEXT,
    sensitiveMarkers: [
      '742 Evergreen Terrace, Apt 4B',
      'Marcus Vance',
      'marcus.vance@example.com',
      '(512) 555-0148',
      'Elena Rostova',
      'elena.rostova@example.com',
      '(512) 555-0192',
      'ACCT-99284120',
    ],
  },
  {
    id: 'medical-bill',
    title: 'Itemized hospital bill',
    subtitle: 'Duplicate charge and surprise fee, stays on device',
    preset: 'contract',
    text: MEDICAL_BILL_TEXT,
    sensitiveMarkers: [
      'Jordan Alvarez',
      '04/14/1989',
      '123-45-6789',
      'MRN-8841209',
      '(415) 555-0173',
      'j.alvarez@example.com',
      '1840 Pine Ridge Road',
      'Priya Nair',
      'Kevin Cho',
    ],
  },
  {
    id: 'incident-log',
    title: 'Server error log with keys',
    subtitle: 'Hides Stripe key, database login, and user email',
    preset: 'incident',
    text: INCIDENT_LOG_TEXT,
    sensitiveMarkers: [
      'Devon Brooks',
      'devon.brooks@example.com',
      '+1-206-555-0137',
      'Nadia Patel',
      'nadia.patel@example.com',
      'CUS-904182',
      'sk_live_51N9xFakeSecretKey9876543210ABCDEF',
      'postgres://prod_writer:Sup3rS3cretPass!@10.24.18.14:5432/payments_prod',
      'AKIAIOSFODNN7EXAMPLE',
      '4111-1111-1111-1111',
      '192.168.14.88',
      '10.24.18.92',
    ],
  },
  {
    id: 'long-msa',
    title: 'Long work contract',
    subtitle: 'Over local limit, sends masked text to cloud',
    preset: 'contract',
    text: LONG_MSA_TEXT,
    sensitiveMarkers: [
      'Hannah Reed',
      'hannah.reed@example.com',
      '400 Market Street, Suite 1200',
      '(415) 555-0119',
      'Samuel Okafor',
      'samuel.okafor@example.com',
      '(646) 555-0184',
      '88 Flatbush Avenue, Apt 9C',
      'DE89370400440532013000',
      '987-65-4321',
      'sk_live_NorthstarDemo99887766554433',
    ],
  },
  {
    id: 'long-incident',
    title: 'Long deployment dump with keys',
    subtitle: 'Over local limit, sends masked stack trace to cloud',
    preset: 'incident',
    text: LONG_INCIDENT_TEXT,
    sensitiveMarkers: [
      'Claire Bennett',
      'claire.bennett@example.com',
      '(312) 555-0194',
      'Mateo Silva',
      'mateo.silva@example.com',
      'whsec_demo_deploy_secret_99887766',
      'postgres://deploy_admin:N3v3rPushTh1s!@10.88.14.9:5432/checkout_eu',
      'AKIA9X8M7L6K5J4H3G2F',
      '10.88.14.9',
      '192.168.42.18',
    ],
  },
];
