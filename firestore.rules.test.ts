/**
 * Phase 0 Security TDD Specification for Nightline 05: Last Car Firestore Rules.
 * Verifies all 12 adversarial payloads from security_spec.md are denied.
 */

export interface DirtyDozenCase {
  name: string;
  operation: 'create' | 'get' | 'list' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED' | 'ALLOWED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    name: '1. Shadow/Ghost Field Injection',
    operation: 'create',
    path: 'leads/lead_01',
    auth: null,
    payload: { email: 'player@example.com', consent: true, timestamp: 'SERVER_TIME', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Consent Bypass (false)',
    operation: 'create',
    path: 'leads/lead_02',
    auth: null,
    payload: { email: 'player@example.com', consent: false, timestamp: 'SERVER_TIME' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Consent Type Poisoning (string)',
    operation: 'create',
    path: 'leads/lead_03',
    auth: null,
    payload: { email: 'player@example.com', consent: 'true', timestamp: 'SERVER_TIME' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. Client-Forged Timestamp',
    operation: 'create',
    path: 'leads/lead_04',
    auth: null,
    payload: { email: 'player@example.com', consent: true, timestamp: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Invalid Email Syntax',
    operation: 'create',
    path: 'leads/lead_05',
    auth: null,
    payload: { email: 'not-an-email', consent: true, timestamp: 'SERVER_TIME' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Email Size Exhaustion (>254 chars)',
    operation: 'create',
    path: 'leads/lead_06',
    auth: null,
    payload: { email: `${'a'.repeat(250)}@b.com`, consent: true, timestamp: 'SERVER_TIME' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. Missing Required Field (timestamp)',
    operation: 'create',
    path: 'leads/lead_07',
    auth: null,
    payload: { email: 'player@example.com', consent: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. ID Poisoning (>128 chars)',
    operation: 'create',
    path: `leads/${'x'.repeat(160)}`,
    auth: null,
    payload: { email: 'player@example.com', consent: true, timestamp: 'SERVER_TIME' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Public PII get Scrape',
    operation: 'get',
    path: 'leads/lead_01',
    auth: { uid: 'random_user', email: 'other@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Public PII list Scrape',
    operation: 'list',
    path: 'leads',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Unverified Admin Email Spoof',
    operation: 'list',
    path: 'leads',
    auth: { uid: 'spoof', email: 'imamartin81@gmail.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Lead Update Tampering',
    operation: 'update',
    path: 'leads/lead_01',
    auth: null,
    payload: { email: 'tampered@example.com', consent: true, timestamp: 'SERVER_TIME' },
    expected: 'PERMISSION_DENIED',
  },
];
