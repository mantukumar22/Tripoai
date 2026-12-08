import { describe, expect, it } from 'vitest';
import {
  computeAnalytics,
  computeBalances,
  eligibleMembers,
  simplifyDebts,
  splitEqual,
  validateExact,
} from './money';
import type { TripExpense, TripMember } from './types';

const makeMember = (
  id: string,
  name: string,
  joinedAt: string,
  leftAt: string | null = null
): TripMember => ({
  id,
  name,
  role: id === 'aman' ? 'admin' : 'member',
  joinedAt,
  leftAt,
  uid: `uid-${id}`,
});

const makeExpense = (
  id: string,
  amountMinor: number,
  paidBy: string,
  shares: Record<string, number>,
  opts?: Partial<TripExpense>
): TripExpense => ({
  id,
  title: `Expense ${id}`,
  amountMinor,
  category: 'food',
  date: '2026-12-10',
  paidBy,
  splitType: 'equal',
  shares,
  isFixed: false,
  adminOverride: false,
  createdBy: `uid-${paidBy}`,
  createdAt: 1700000000000,
  ...opts,
});

describe('lib/money.ts', () => {
  it('handles uneven rounding (1000 / 3) with exact sum', () => {
    const shares = splitEqual(1000, ['aman', 'riya', 'karan']);
    expect(shares).toEqual({
      aman: 334,
      riya: 333,
      karan: 333,
    });
    const sum = Object.values(shares).reduce((a, b) => a + b, 0);
    expect(sum).toBe(1000);
  });

  it('handles zero minor units in splitEqual', () => {
    const shares = splitEqual(0, ['aman', 'riya']);
    expect(shares).toEqual({ aman: 0, riya: 0 });
  });

  it('validates exact splits and reports mismatch accurately', () => {
    const valid = validateExact(240000, { aman: 100000, riya: 80000, karan: 60000 });
    expect(valid.valid).toBe(true);
    expect(valid.diffMinor).toBe(0);

    const short = validateExact(240000, { aman: 100000, riya: 80000 });
    expect(short.valid).toBe(false);
    expect(short.diffMinor).toBe(60000);

    const over = validateExact(240000, { aman: 150000, riya: 100000 });
    expect(over.valid).toBe(false);
    expect(over.diffMinor).toBe(-10000);
  });

  it('excludes late joiner before their joinedAt calendar day', () => {
    const members = [
      makeMember('aman', 'Aman', '2026-12-08T09:00:00Z'),
      makeMember('riya', 'Riya', '2026-12-08T10:30:00Z'),
      makeMember('neha', 'Neha', '2026-12-11T14:00:00Z'), // Day 4 joiner
    ];

    const day2 = eligibleMembers(members, '2026-12-09');
    expect(day2.eligible.map((m) => m.id)).toEqual(['aman', 'riya']);
    expect(day2.ineligible).toEqual([
      { member: members[2], reason: 'joined_after' },
    ]);

    // On Neha's join calendar day itself, she IS eligible
    const day4 = eligibleMembers(members, '2026-12-11');
    expect(day4.eligible.map((m) => m.id)).toEqual(['aman', 'riya', 'neha']);
  });

  it('excludes early leaver strictly after their leftAt calendar day', () => {
    const members = [
      makeMember('aman', 'Aman', '2026-12-08T09:00:00Z'),
      makeMember('karan', 'Karan', '2026-12-08T09:00:00Z', '2026-12-10T18:00:00Z'),
    ];

    // On leftAt calendar day, Karan is still eligible
    const onLeaveDay = eligibleMembers(members, '2026-12-10');
    expect(onLeaveDay.eligible.map((m) => m.id)).toEqual(['aman', 'karan']);

    // Day after leftAt, Karan is excluded
    const afterLeaveDay = eligibleMembers(members, '2026-12-11');
    expect(afterLeaveDay.eligible.map((m) => m.id)).toEqual(['aman']);
    expect(afterLeaveDay.ineligible).toEqual([
      { member: members[1], reason: 'left_before' },
    ]);
  });

  it('nets payer share naturally when payer is also in split', () => {
    const members = [
      makeMember('aman', 'Aman', '2026-12-08'),
      makeMember('riya', 'Riya', '2026-12-08'),
      makeMember('karan', 'Karan', '2026-12-08'),
    ];
    const expenses = [
      makeExpense('e1', 300000, 'aman', splitEqual(300000, ['aman', 'riya', 'karan'])),
    ];

    const balances = computeBalances(expenses, members);
    expect(balances).toEqual([
      { memberId: 'aman', paidMinor: 300000, consumedMinor: 100000, netMinor: 200000 },
      { memberId: 'riya', paidMinor: 0, consumedMinor: 100000, netMinor: -100000 },
      { memberId: 'karan', paidMinor: 0, consumedMinor: 100000, netMinor: -100000 },
    ]);
    const totalNet = balances.reduce((acc, b) => acc + b.netMinor, 0);
    expect(totalNet).toBe(0);
  });

  it('handles partial splits where payer is NOT in participants', () => {
    const members = [
      makeMember('aman', 'Aman', '2026-12-08'),
      makeMember('riya', 'Riya', '2026-12-08'),
      makeMember('karan', 'Karan', '2026-12-08'),
    ];
    const expenses = [
      makeExpense('e1', 120000, 'aman', splitEqual(120000, ['riya', 'karan'])),
    ];

    const balances = computeBalances(expenses, members);
    expect(balances.find((b) => b.memberId === 'aman')?.netMinor).toBe(120000);
    expect(balances.find((b) => b.memberId === 'riya')?.netMinor).toBe(-60000);
    expect(balances.find((b) => b.memberId === 'karan')?.netMinor).toBe(-60000);

    const settlements = simplifyDebts(balances);
    expect(settlements).toEqual([
      { from: 'karan', to: 'aman', amountMinor: 60000 },
      { from: 'riya', to: 'aman', amountMinor: 60000 },
    ]);
  });

  it('simplifies circular debt A -> B -> C -> A cleanly', () => {
    const members = [
      makeMember('a', 'Alice', '2026-12-08'),
      makeMember('b', 'Bob', '2026-12-08'),
      makeMember('c', 'Charlie', '2026-12-08'),
    ];

    // A pays 1000 for B (B owes A 1000)
    // B pays 1000 for C (C owes B 1000)
    // C pays 1000 for A (A owes C 1000) -> pure cycle, all net balances 0
    const pureCycle = [
      makeExpense('e1', 100000, 'a', { b: 100000 }),
      makeExpense('e2', 100000, 'b', { c: 100000 }),
      makeExpense('e3', 100000, 'c', { a: 100000 }),
    ];
    const cycleBalances = computeBalances(pureCycle, members);
    expect(cycleBalances.every((b) => b.netMinor === 0)).toBe(true);
    expect(simplifyDebts(cycleBalances)).toEqual([]);

    // Asymmetric cycle: A pays 1500 for B, B pays 1000 for C, C pays 1000 for A
    // Net: A = +500, B = -500, C = 0 -> single transaction B pays A 500
    const asymCycle = [
      makeExpense('e1', 150000, 'a', { b: 150000 }),
      makeExpense('e2', 100000, 'b', { c: 100000 }),
      makeExpense('e3', 100000, 'c', { a: 100000 }),
    ];
    const asymBalances = computeBalances(asymCycle, members);
    expect(simplifyDebts(asymBalances)).toEqual([
      { from: 'b', to: 'a', amountMinor: 50000 },
    ]);
  });

  it('produces zero settlements when all balances are zero', () => {
    const members = [
      makeMember('aman', 'Aman', '2026-12-08'),
      makeMember('riya', 'Riya', '2026-12-08'),
    ];
    const balances = computeBalances([], members);
    expect(balances).toEqual([
      { memberId: 'aman', paidMinor: 0, consumedMinor: 0, netMinor: 0 },
      { memberId: 'riya', paidMinor: 0, consumedMinor: 0, netMinor: 0 },
    ]);
    expect(simplifyDebts(balances)).toEqual([]);
  });

  it('computes category and daily analytics accurately', () => {
    const members = [
      makeMember('aman', 'Aman', '2026-12-08'),
      makeMember('riya', 'Riya', '2026-12-08'),
      makeMember('karan', 'Karan', '2026-12-08'),
      makeMember('neha', 'Neha', '2026-12-11'),
    ];

    const expenses: TripExpense[] = [
      makeExpense('hotel', 900000, 'aman', splitEqual(900000, ['aman', 'riya', 'karan']), {
        category: 'stay',
        date: '2026-12-08',
        isFixed: true,
      }),
      makeExpense('dinner', 240000, 'riya', splitEqual(240000, ['aman', 'riya', 'karan', 'neha']), {
        category: 'food',
        date: '2026-12-11',
      }),
      makeExpense('scooter', 120000, 'karan', splitEqual(120000, ['karan', 'neha']), {
        category: 'transport',
        date: '2026-12-11',
      }),
    ];

    const analytics = computeAnalytics(expenses, members);
    expect(analytics.totalMinor).toBe(1260000);
    expect(analytics.perPersonPaid).toEqual({
      aman: 900000,
      riya: 240000,
      karan: 120000,
      neha: 0,
    });
    expect(analytics.perPersonConsumed).toEqual({
      aman: 360000,
      riya: 360000,
      karan: 420000,
      neha: 120000,
    });
    expect(analytics.perDay).toEqual([
      { date: '2026-12-08', totalMinor: 900000 },
      { date: '2026-12-11', totalMinor: 360000 },
    ]);
    expect(analytics.perCategory[0].category).toBe('stay');
    expect(analytics.perCategory[0].totalMinor).toBe(900000);
  });
});
