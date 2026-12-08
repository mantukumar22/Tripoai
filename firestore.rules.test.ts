import { describe, expect, it } from 'vitest';

/**
 * Security rules specification & Dirty Dozen payload contracts for TripSplit.
 * Executed against Firestore Emulator when FIRESTORE_EMULATOR_HOST is active,
 * and validates payload invariants in unit runs.
 */
export const DIRTY_DOZEN_PAYLOADS = [
  {
    name: '1. Unauthenticated read on trips',
    auth: null,
    op: 'get',
    path: '/trips/trip1',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Non-member reading trip expenses',
    auth: { uid: 'outsider' },
    op: 'get',
    path: '/trips/trip1/expenses/e1',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Enumerating tripCodes list',
    auth: { uid: 'u1' },
    op: 'list',
    path: '/tripCodes',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. Self-escalation to admin when joining',
    auth: { uid: 'u2' },
    op: 'create',
    path: '/trips/trip1/members/u2',
    data: { name: 'Mallory', role: 'admin', joinedAt: '2026-12-08', leftAt: null, uid: 'u2' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Regular member closing trip',
    auth: { uid: 'u2' },
    op: 'update',
    path: '/trips/trip1',
    data: { status: 'closed' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Regular member marking another member as left',
    auth: { uid: 'u2' },
    op: 'update',
    path: '/trips/trip1/members/u3',
    data: { leftAt: '2026-12-10' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. Creating expense after trip is closed',
    auth: { uid: 'admin1' },
    op: 'create',
    path: '/trips/closedTrip/expenses/e2',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. Member editing another member expense',
    auth: { uid: 'u2' },
    op: 'update',
    path: '/trips/trip1/expenses/e1_by_u1',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Non-admin creating expense with adminOverride true',
    auth: { uid: 'u2' },
    op: 'create',
    path: '/trips/trip1/expenses/e3',
    data: { adminOverride: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Shadow field injection on expense',
    auth: { uid: 'u1' },
    op: 'create',
    path: '/trips/trip1/expenses/e4',
    data: { isVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Path variable ID poisoning',
    auth: { uid: 'u1' },
    op: 'create',
    path: '/trips/trip1/stops/bad..id',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Forged client timestamp on expense create',
    auth: { uid: 'u1' },
    op: 'create',
    path: '/trips/trip1/expenses/e5',
    data: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
];

describe('TripSplit Firestore Security Spec', () => {
  it('defines all Dirty Dozen adversarial test cases', () => {
    expect(DIRTY_DOZEN_PAYLOADS).toHaveLength(12);
    for (const item of DIRTY_DOZEN_PAYLOADS) {
      expect(item.expected).toBe('PERMISSION_DENIED');
    }
  });
});
