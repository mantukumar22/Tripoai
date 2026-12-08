import { compareCalendarDays, toCalendarDay } from './dates';
import type {
  CategoryBreakdown,
  DailySpending,
  ExpenseCategory,
  MemberBalance,
  SettlementTransaction,
  TripAnalytics,
  TripExpense,
  TripMember,
} from './types';

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'stay',
  'food',
  'transport',
  'activities',
  'shopping',
  'other',
];

const CURRENCY_SYMBOLS: Record<string, string> = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
  JPY: '¥',
  AED: 'AED ',
  THB: '฿',
  SGD: 'S$',
};

export function getCurrencySymbol(currency = 'INR'): string {
  return CURRENCY_SYMBOLS[currency.toUpperCase()] ?? `${currency.toUpperCase()} `;
}

export function toMinorUnits(majorAmount: number | string): number {
  const num = typeof majorAmount === 'string' ? parseFloat(majorAmount) : majorAmount;
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round((num + Number.EPSILON) * 100);
}

export function fromMinorUnits(minorAmount: number): number {
  return Math.round(minorAmount) / 100;
}

export function formatMoney(
  minorAmount: number,
  currency = 'INR',
  options?: { alwaysDecimals?: boolean; showSign?: boolean }
): string {
  const rounded = Math.round(minorAmount);
  const absMinor = Math.abs(rounded);
  const hasDecimals = absMinor % 100 !== 0 || Boolean(options?.alwaysDecimals);
  const major = absMinor / 100;

  const locale = currency.toUpperCase() === 'INR' ? 'en-IN' : 'en-US';
  const formattedNumber = major.toLocaleString(locale, {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  });

  const symbol = getCurrencySymbol(currency);
  const sign = rounded < 0 ? '-' : options?.showSign && rounded > 0 ? '+' : '';
  return `${sign}${symbol}${formattedNumber}`;
}

/**
 * Splits totalMinor equally across participantIds using floor division,
 * distributing remainder +1 minor unit each to the first participants in stable order.
 * Guaranteed: sum of returned shares === totalMinor.
 */
export function splitEqual(
  totalMinor: number,
  participantIds: string[]
): Record<string, number> {
  if (!Number.isInteger(totalMinor) || totalMinor < 0) {
    throw new Error('totalMinor must be a non-negative integer');
  }
  const uniqueIds: string[] = [];
  const seen = new Set<string>();
  for (const id of participantIds) {
    if (id && !seen.has(id)) {
      seen.add(id);
      uniqueIds.push(id);
    }
  }
  if (uniqueIds.length === 0) {
    throw new Error('At least one participant is required for splitEqual');
  }

  const count = uniqueIds.length;
  const baseShare = Math.floor(totalMinor / count);
  const remainder = totalMinor % count;

  const shares: Record<string, number> = {};
  for (let i = 0; i < count; i++) {
    shares[uniqueIds[i]] = baseShare + (i < remainder ? 1 : 0);
  }
  return shares;
}

/**
 * Validates that exact shares are non-negative integers summing exactly to totalMinor.
 */
export function validateExact(
  totalMinor: number,
  shares: Record<string, number>
): { valid: boolean; sumMinor: number; diffMinor: number; error?: string } {
  if (!Number.isInteger(totalMinor) || totalMinor < 0) {
    return {
      valid: false,
      sumMinor: 0,
      diffMinor: totalMinor,
      error: 'Total amount must be a non-negative integer in minor units.',
    };
  }

  let sumMinor = 0;
  for (const [memberId, value] of Object.entries(shares)) {
    if (!Number.isInteger(value) || value < 0) {
      return {
        valid: false,
        sumMinor,
        diffMinor: totalMinor - sumMinor,
        error: `Share for ${memberId} must be a non-negative integer.`,
      };
    }
    sumMinor += value;
  }

  const diffMinor = totalMinor - sumMinor;
  if (diffMinor !== 0) {
    return {
      valid: false,
      sumMinor,
      diffMinor,
      error:
        diffMinor > 0
          ? `Exact shares are short by ${diffMinor} minor units.`
          : `Exact shares exceed total by ${Math.abs(diffMinor)} minor units.`,
    };
  }

  return { valid: true, sumMinor, diffMinor: 0 };
}

export type IneligibilityReason = 'joined_after' | 'left_before';

export function getMemberEligibility(
  member: TripMember,
  expenseDate: string
): { eligible: boolean; reason?: IneligibilityReason } {
  const expenseDay = toCalendarDay(expenseDate);
  const joinedDay = toCalendarDay(member.joinedAt);

  if (joinedDay && expenseDay && compareCalendarDays(joinedDay, expenseDay) > 0) {
    return { eligible: false, reason: 'joined_after' };
  }

  if (member.leftAt) {
    const leftDay = toCalendarDay(member.leftAt);
    if (leftDay && expenseDay && compareCalendarDays(expenseDay, leftDay) > 0) {
      return { eligible: false, reason: 'left_before' };
    }
  }

  return { eligible: true };
}

/**
 * Applies the late-joiner and early-leaver rule by calendar day:
 * eligible iff joinedAt <= expenseDate AND (leftAt is null OR expenseDate <= leftAt).
 */
export function eligibleMembers(
  members: TripMember[],
  expenseDate: string
): {
  eligible: TripMember[];
  ineligible: { member: TripMember; reason: IneligibilityReason }[];
} {
  const eligible: TripMember[] = [];
  const ineligible: { member: TripMember; reason: IneligibilityReason }[] = [];

  for (const member of members) {
    const check = getMemberEligibility(member, expenseDate);
    if (check.eligible) {
      eligible.push(member);
    } else if (check.reason) {
      ineligible.push({ member, reason: check.reason });
    }
  }

  return { eligible, ineligible };
}

/**
 * Computes net balances for all members:
 * For each expense: payer gets +amountMinor, each participant gets -shareMinor.
 * Sum of all netMinor balances equals 0 (assuming valid expense shares).
 */
export function computeBalances(
  expenses: TripExpense[],
  members: TripMember[]
): MemberBalance[] {
  const paidMap = new Map<string, number>();
  const consumedMap = new Map<string, number>();
  const orderedIds: string[] = [];
  const seen = new Set<string>();

  const registerId = (id: string) => {
    if (id && !seen.has(id)) {
      seen.add(id);
      orderedIds.push(id);
      paidMap.set(id, 0);
      consumedMap.set(id, 0);
    }
  };

  for (const member of members) {
    registerId(member.id);
  }

  for (const expense of expenses) {
    registerId(expense.paidBy);
    paidMap.set(
      expense.paidBy,
      (paidMap.get(expense.paidBy) ?? 0) + expense.amountMinor
    );

    for (const [participantId, shareMinor] of Object.entries(expense.shares)) {
      registerId(participantId);
      consumedMap.set(
        participantId,
        (consumedMap.get(participantId) ?? 0) + shareMinor
      );
    }
  }

  return orderedIds.map((memberId) => {
    const paidMinor = paidMap.get(memberId) ?? 0;
    const consumedMinor = consumedMap.get(memberId) ?? 0;
    return {
      memberId,
      paidMinor,
      consumedMinor,
      netMinor: paidMinor - consumedMinor,
    };
  });
}

/**
 * Greedy minimum-cash-flow settlement:
 * Splits balances into creditors (> 0) and debtors (< 0),
 * repeatedly matching the largest debtor with the largest creditor.
 * Handles circular debts cleanly and minimizes transaction count.
 */
export function simplifyDebts(
  balances: MemberBalance[]
): SettlementTransaction[] {
  const creditors: { memberId: string; amount: number }[] = [];
  const debtors: { memberId: string; amount: number }[] = [];

  for (const b of balances) {
    if (b.netMinor > 0) {
      creditors.push({ memberId: b.memberId, amount: b.netMinor });
    } else if (b.netMinor < 0) {
      debtors.push({ memberId: b.memberId, amount: Math.abs(b.netMinor) });
    }
  }

  const transactions: SettlementTransaction[] = [];

  while (creditors.length > 0 && debtors.length > 0) {
    creditors.sort(
      (a, b) => b.amount - a.amount || a.memberId.localeCompare(b.memberId)
    );
    debtors.sort(
      (a, b) => b.amount - a.amount || a.memberId.localeCompare(b.memberId)
    );

    const maxCreditor = creditors[0];
    const maxDebtor = debtors[0];
    const settleAmount = Math.min(maxCreditor.amount, maxDebtor.amount);

    if (settleAmount > 0) {
      transactions.push({
        from: maxDebtor.memberId,
        to: maxCreditor.memberId,
        amountMinor: settleAmount,
      });
    }

    maxCreditor.amount -= settleAmount;
    maxDebtor.amount -= settleAmount;

    if (maxCreditor.amount === 0) creditors.shift();
    if (maxDebtor.amount === 0) debtors.shift();
  }

  return transactions;
}

/**
 * Computes aggregate analytics: total, per-person paid & consumed,
 * per-category breakdown, and per-day spending trend.
 */
export function computeAnalytics(
  expenses: TripExpense[],
  members: TripMember[]
): TripAnalytics {
  let totalMinor = 0;
  const perPersonPaid: Record<string, number> = {};
  const perPersonConsumed: Record<string, number> = {};
  const categoryTotals: Record<ExpenseCategory, number> = {
    stay: 0,
    food: 0,
    transport: 0,
    activities: 0,
    shopping: 0,
    other: 0,
  };
  const dayTotals = new Map<string, number>();

  for (const m of members) {
    perPersonPaid[m.id] = 0;
    perPersonConsumed[m.id] = 0;
  }

  for (const expense of expenses) {
    totalMinor += expense.amountMinor;
    perPersonPaid[expense.paidBy] =
      (perPersonPaid[expense.paidBy] ?? 0) + expense.amountMinor;

    for (const [memberId, shareMinor] of Object.entries(expense.shares)) {
      perPersonConsumed[memberId] =
        (perPersonConsumed[memberId] ?? 0) + shareMinor;
    }

    const cat: ExpenseCategory = EXPENSE_CATEGORIES.includes(expense.category)
      ? expense.category
      : 'other';
    categoryTotals[cat] += expense.amountMinor;

    const day = toCalendarDay(expense.date) || 'Unknown';
    dayTotals.set(day, (dayTotals.get(day) ?? 0) + expense.amountMinor);
  }

  const perCategory: CategoryBreakdown[] = EXPENSE_CATEGORIES.map((category) => {
    const catTotal = categoryTotals[category];
    return {
      category,
      totalMinor: catTotal,
      percentage: totalMinor > 0 ? Math.round((catTotal / totalMinor) * 1000) / 10 : 0,
    };
  })
    .filter((item) => item.totalMinor > 0)
    .sort((a, b) => b.totalMinor - a.totalMinor);

  const perDay: DailySpending[] = Array.from(dayTotals.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, total]) => ({ date, totalMinor: total }));

  return {
    totalMinor,
    perPersonPaid,
    perPersonConsumed,
    perCategory,
    perDay,
  };
}
