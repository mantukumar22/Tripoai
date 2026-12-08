'use client';

import React, { useMemo, useState } from 'react';
import {
  Activity,
  BedDouble,
  Car,
  Compass,
  Lock,
  ShoppingBag,
  Ticket,
  Utensils,
  X,
} from 'lucide-react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { useTrip } from '@/components/trip/TripContext';
import { useFirebase } from '@/components/FirebaseProvider';
import { useToast } from '@/components/ToastProvider';
import { Avatar } from '@/components/ui/Avatar';
import { db, handleFirestoreError, OperationType } from '@/lib/firebase';
import { toCalendarDay, todayCalendarDay } from '@/lib/dates';
import {
  eligibleMembers,
  formatMoney,
  fromMinorUnits,
  getCurrencySymbol,
  splitEqual,
  toMinorUnits,
  validateExact,
} from '@/lib/money';
import type { ExpenseCategory, SplitType, Trip, TripExpense, TripMember } from '@/lib/types';

export const CATEGORY_META: Record<
  ExpenseCategory,
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  stay: { label: 'Stay', icon: BedDouble },
  food: { label: 'Food', icon: Utensils },
  transport: { label: 'Transport', icon: Car },
  activities: { label: 'Activities', icon: Ticket },
  shopping: { label: 'Shopping', icon: ShoppingBag },
  other: { label: 'Other', icon: Compass },
};

interface ExpenseModalProps {
  open: boolean;
  onClose: () => void;
  editingExpense?: TripExpense | null;
}

export function ExpenseModal({
  open,
  onClose,
  editingExpense = null,
}: ExpenseModalProps) {
  const { trip, members, currentMember, isAdmin } = useTrip();

  if (!open || !trip) return null;

  return (
    <ExpenseModalInner
      key={`${trip.id}-${editingExpense?.id ?? 'new'}`}
      trip={trip}
      members={members}
      currentMember={currentMember}
      isAdmin={isAdmin}
      editingExpense={editingExpense}
      onClose={onClose}
    />
  );
}

function getDefaultExpenseDate(trip: Trip): string {
  const today = todayCalendarDay();
  if (trip.startDate && today < trip.startDate) return trip.startDate;
  if (trip.endDate && today > trip.endDate) return trip.endDate;
  return today;
}

function ExpenseModalInner({
  trip,
  members,
  currentMember,
  isAdmin,
  editingExpense,
  onClose,
}: {
  trip: Trip;
  members: TripMember[];
  currentMember: TripMember | null;
  isAdmin: boolean;
  editingExpense: TripExpense | null;
  onClose: () => void;
}) {
  const { user } = useFirebase();
  const { showToast } = useToast();

  const initialDate = editingExpense
    ? editingExpense.date
    : getDefaultExpenseDate(trip);

  const [amountInput, setAmountInput] = useState(
    editingExpense ? String(fromMinorUnits(editingExpense.amountMinor)) : ''
  );
  const [title, setTitle] = useState(editingExpense?.title ?? '');
  const [category, setCategory] = useState<ExpenseCategory>(
    editingExpense?.category ?? 'food'
  );
  const [date, setDate] = useState(initialDate);
  const [paidBy, setPaidBy] = useState(
    editingExpense?.paidBy ?? currentMember?.id ?? members[0]?.id ?? ''
  );
  const [splitType, setSplitType] = useState<SplitType>(
    editingExpense?.splitType ?? 'equal'
  );
  const [isFixed, setIsFixed] = useState(editingExpense?.isFixed ?? false);
  const [adminOverride, setAdminOverride] = useState(
    editingExpense?.adminOverride ?? false
  );
  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    if (editingExpense) return Object.keys(editingExpense.shares);
    return eligibleMembers(members, initialDate).eligible.map((m) => m.id);
  });
  const [exactInputs, setExactInputs] = useState<Record<string, string>>(() => {
    if (!editingExpense) return {};
    const exactMap: Record<string, string> = {};
    for (const [mId, minor] of Object.entries(editingExpense.shares)) {
      exactMap[mId] = String(fromMinorUnits(minor));
    }
    return exactMap;
  });
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const eligibility = useMemo(() => eligibleMembers(members, date), [members, date]);

  const handleDateChange = (nextDate: string) => {
    setDate(nextDate);
    if (!editingExpense) {
      const { eligible } = eligibleMembers(members, nextDate);
      setSelectedIds(eligible.map((m) => m.id));
      setAdminOverride(false);
    }
  };

  const toggleParticipant = (memberId: string, isEligible: boolean) => {
    if (!isEligible && !isAdmin) return;
    if (!isEligible && isAdmin && !adminOverride) {
      setAdminOverride(true);
    }
    setSelectedIds((prev) =>
      prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId]
    );
  };

  const totalMinor = toMinorUnits(amountInput);
  const currency = trip.currency || 'INR';

  const exactSharesMinor = useMemo(() => {
    const map: Record<string, number> = {};
    for (const id of selectedIds) {
      map[id] = toMinorUnits(exactInputs[id] || '0');
    }
    return map;
  }, [selectedIds, exactInputs]);

  const exactValidation = useMemo(
    () => validateExact(totalMinor, exactSharesMinor),
    [totalMinor, exactSharesMinor]
  );

  const isClosed = trip.status === 'closed';

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (isClosed) {
      setErrorMsg('This trip is closed. An admin must reopen it to modify expenses.');
      return;
    }

    const trimmedTitle = title.trim();
    if (!amountInput || totalMinor <= 0) {
      setErrorMsg('Please enter an amount greater than 0.');
      return;
    }
    if (!trimmedTitle) {
      setErrorMsg('Please enter an expense title.');
      return;
    }
    if (!paidBy) {
      setErrorMsg('Please select who paid.');
      return;
    }
    if (selectedIds.length === 0) {
      setErrorMsg('Select at least one participant to split with.');
      return;
    }

    const ineligibleSet = new Set(eligibility.ineligible.map((item) => item.member.id));
    const includesIneligible = selectedIds.some((id) => ineligibleSet.has(id));
    if (includesIneligible && !isAdmin) {
      setErrorMsg('Only the trip admin can override late-joiner/early-leaver eligibility.');
      return;
    }

    let finalShares: Record<string, number>;
    if (splitType === 'equal') {
      finalShares = splitEqual(totalMinor, selectedIds);
    } else {
      if (!exactValidation.valid) {
        setErrorMsg(
          exactValidation.error ||
            'Exact split amounts must add up to the total expense.'
        );
        return;
      }
      finalShares = exactSharesMinor;
    }

    if (!user) {
      setErrorMsg('Please sign in first.');
      return;
    }

    setSaving(true);
    try {
      const batch = writeBatch(db);
      const expenseId =
        editingExpense?.id ||
        `exp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const expRef = doc(db, 'trips', trip.id, 'expenses', expenseId);
      const actorName = currentMember?.name || 'Member';
      const normalizedDate = toCalendarDay(date) || todayCalendarDay();

      if (editingExpense) {
        batch.update(expRef, {
          title: trimmedTitle.slice(0, 140),
          amountMinor: totalMinor,
          category,
          date: normalizedDate,
          paidBy,
          splitType,
          shares: finalShares,
          isFixed,
          adminOverride: includesIneligible && isAdmin,
        });
        batch.set(doc(db, 'trips', trip.id, 'activity', `act_${Date.now()}`), {
          actorName: actorName.slice(0, 80),
          action: `updated ${trimmedTitle.slice(0, 60)} (${formatMoney(totalMinor, currency)})`,
          type: 'expense',
          createdBy: user.uid,
          createdAt: serverTimestamp(),
        });
      } else {
        batch.set(expRef, {
          title: trimmedTitle.slice(0, 140),
          amountMinor: totalMinor,
          category,
          date: normalizedDate,
          paidBy,
          splitType,
          shares: finalShares,
          isFixed,
          adminOverride: includesIneligible && isAdmin,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
        });
        batch.set(doc(db, 'trips', trip.id, 'activity', `act_${Date.now()}`), {
          actorName: actorName.slice(0, 80),
          action: `added ${trimmedTitle.slice(0, 60)} ${formatMoney(totalMinor, currency)}`,
          type: 'expense',
          createdBy: user.uid,
          createdAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(
          err,
          editingExpense ? OperationType.UPDATE : OperationType.CREATE,
          `trips/${trip.id}/expenses/${expenseId}`
        );
      }

      showToast(
        editingExpense
          ? 'Expense updated!'
          : `Added ${trimmedTitle} (${formatMoney(totalMinor, currency)})`,
        'success'
      );
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save expense.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="expense-modal-title"
      className="fixed inset-0 z-[75] flex items-end md:items-center justify-center bg-black/50 backdrop-blur-[2px]"
    >
      <div className="w-full md:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl md:rounded-2xl bg-white dark:bg-[#15221B] border border-[#E3E2DA] dark:border-[#24362C] shadow-2xl">
        <div className="sticky top-0 z-10 bg-white/95 dark:bg-[#15221B]/95 backdrop-blur-md px-5 py-4 border-b border-[#ECEAE2] dark:border-[#223329] flex items-center justify-between">
          <h2
            id="expense-modal-title"
            className="text-base font-bold text-[#1A241E] dark:text-[#EDF2EE]"
          >
            {editingExpense ? 'Edit Expense' : 'Quick Add Expense'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close expense modal"
            className="p-2 min-w-[44px] min-h-[44px] rounded-xl text-[#5C665E] hover:bg-[#F3F2EC] dark:text-[#A3B5AA] dark:hover:bg-[#1E2E25] flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-5">
          <div className="rounded-2xl bg-[#F6F5F0] dark:bg-[#0E1712] border border-[#E3E2DA] dark:border-[#24362C] p-4">
            <label
              htmlFor="expense-amount"
              className="block text-xs font-semibold text-[#4A5A50] dark:text-[#9AA89F] mb-1"
            >
              Amount ({currency})
            </label>
            <div className="flex items-center gap-2">
              <span className="text-2xl font-bold text-[#1F3D2B] dark:text-[#86C79F]">
                {getCurrencySymbol(currency)}
              </span>
              <input
                id="expense-amount"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0.01"
                required
                autoFocus
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="0.00"
                className="w-full bg-transparent text-3xl font-bold font-tabular text-[#1A241E] dark:text-white placeholder:text-[#A8B0A9] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="expense-title"
              className="block text-xs font-semibold text-[#34453B] dark:text-[#B8C7BE] mb-1.5"
            >
              Title / Description
            </label>
            <input
              id="expense-title"
              type="text"
              required
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Rooftop dinner, Heritage haveli, Train tickets"
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#F8F7F3] dark:bg-[#0E1712] border border-[#D8D6CD] dark:border-[#2C4035] text-sm text-[#1A241E] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1F3D2B]"
            />
          </div>

          <div>
            <span className="block text-xs font-semibold text-[#34453B] dark:text-[#B8C7BE] mb-2">
              Category
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(CATEGORY_META) as ExpenseCategory[]).map((catKey) => {
                const { label, icon: Icon } = CATEGORY_META[catKey];
                const active = category === catKey;
                return (
                  <button
                    key={catKey}
                    type="button"
                    onClick={() => setCategory(catKey)}
                    className={`flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#1F3D2B] text-white border-[#1F3D2B] dark:bg-[#2F6846] dark:border-[#2F6846]'
                        : 'bg-[#F8F7F3] dark:bg-[#0E1712] text-[#34453B] dark:text-[#B8C7BE] border-[#D8D6CD] dark:border-[#2C4035] hover:bg-[#ECEAE2]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="expense-date"
                className="block text-xs font-semibold text-[#34453B] dark:text-[#B8C7BE] mb-1.5"
              >
                Expense Date
              </label>
              <input
                id="expense-date"
                type="date"
                required
                value={date}
                onChange={(e) => handleDateChange(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#F8F7F3] dark:bg-[#0E1712] border border-[#D8D6CD] dark:border-[#2C4035] text-sm font-tabular text-[#1A241E] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1F3D2B]"
              />
            </div>

            <div>
              <label
                htmlFor="expense-paid-by"
                className="block text-xs font-semibold text-[#34453B] dark:text-[#B8C7BE] mb-1.5"
              >
                Paid By
              </label>
              <select
                id="expense-paid-by"
                value={paidBy}
                onChange={(e) => setPaidBy(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#F8F7F3] dark:bg-[#0E1712] border border-[#D8D6CD] dark:border-[#2C4035] text-sm font-medium text-[#1A241E] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1F3D2B]"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} {m.id === currentMember?.id ? '(You)' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2.5 cursor-pointer select-none min-h-[44px]">
              <input
                type="checkbox"
                checked={isFixed}
                onChange={(e) => setIsFixed(e.target.checked)}
                className="w-4 h-4 accent-[#1F3D2B] rounded"
              />
              <span className="text-xs font-semibold text-[#1A241E] dark:text-[#EDF2EE]">
                Fixed / pre-booked cost (hotel, tickets, rental)
              </span>
            </label>

            <div className="inline-flex p-1 rounded-xl bg-[#F1F0EA] dark:bg-[#0E1712] border border-[#E3E2DA] dark:border-[#24362C]">
              <button
                type="button"
                onClick={() => setSplitType('equal')}
                className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  splitType === 'equal'
                    ? 'bg-white dark:bg-[#1E3127] text-[#1A241E] dark:text-white shadow-sm'
                    : 'text-[#5C665E] dark:text-[#9AA89F]'
                }`}
              >
                Equal Split
              </button>
              <button
                type="button"
                onClick={() => setSplitType('exact')}
                className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  splitType === 'exact'
                    ? 'bg-white dark:bg-[#1E3127] text-[#1A241E] dark:text-white shadow-sm'
                    : 'text-[#5C665E] dark:text-[#9AA89F]'
                }`}
              >
                Exact Amounts
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#34453B] dark:text-[#B8C7BE]">
                Split Among ({selectedIds.length} selected)
              </span>
              {splitType === 'exact' && (
                <span
                  className={`text-xs font-tabular font-semibold ${
                    exactValidation.valid
                      ? 'text-[#15803D] dark:text-emerald-400'
                      : 'text-[#DC2626] dark:text-rose-400'
                  }`}
                >
                  {exactValidation.valid
                    ? 'Exact sum matched'
                    : exactValidation.diffMinor > 0
                    ? `Remaining: ${formatMoney(exactValidation.diffMinor, currency)}`
                    : `Over by: ${formatMoney(Math.abs(exactValidation.diffMinor), currency)}`}
                </span>
              )}
            </div>

            {isAdmin && eligibility.ineligible.length > 0 && (
              <label className="flex items-center gap-2 text-xs text-[#4A5A50] dark:text-[#A3B5AA] bg-[#F8F7F3] dark:bg-[#0E1712] border border-[#E3E2DA] dark:border-[#24362C] rounded-xl px-3 py-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={adminOverride}
                  onChange={(e) => setAdminOverride(e.target.checked)}
                  className="w-4 h-4 accent-[#1F3D2B]"
                />
                <span>Admin override: allow including non-eligible members on this expense</span>
              </label>
            )}

            <div className="divide-y divide-[#F0EFE9] dark:divide-[#203027] rounded-xl border border-[#E3E2DA] dark:border-[#24362C] overflow-hidden">
              {members.map((m) => {
                const ineligEntry = eligibility.ineligible.find((x) => x.member.id === m.id);
                const isEligible = !ineligEntry;
                const canToggle = isEligible || (isAdmin && adminOverride);
                const checked = selectedIds.includes(m.id);

                return (
                  <div
                    key={m.id}
                    className={`flex items-center justify-between gap-3 px-3.5 py-2.5 min-h-[52px] ${
                      !isEligible && !adminOverride
                        ? 'bg-[#F8F7F3]/70 dark:bg-[#101914]/70 opacity-60'
                        : 'bg-white dark:bg-[#15221B]'
                    }`}
                  >
                    <label
                      className={`flex items-center gap-3 flex-1 min-w-0 ${
                        canToggle ? 'cursor-pointer' : 'cursor-not-allowed'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={!canToggle}
                        onChange={() => toggleParticipant(m.id, isEligible)}
                        className="w-4 h-4 accent-[#1F3D2B] rounded shrink-0"
                      />
                      <Avatar name={m.name} id={m.id} size="sm" muted={!isEligible} />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#1A241E] dark:text-[#EDF2EE] truncate">
                          {m.name}
                        </p>
                        {!isEligible && (
                          <p className="text-[11px] text-[#B45309] dark:text-amber-400">
                            {ineligEntry?.reason === 'joined_after'
                              ? `joined after this date (${toCalendarDay(m.joinedAt)})`
                              : `left before this date (${toCalendarDay(m.leftAt || '')})`}
                          </p>
                        )}
                      </div>
                    </label>

                    {checked && splitType === 'equal' && totalMinor > 0 && (
                      <span className="text-xs font-tabular font-semibold text-[#4A5A50] dark:text-[#A3B5AA] shrink-0">
                        {formatMoney(
                          splitEqual(totalMinor, selectedIds)[m.id] ?? 0,
                          currency
                        )}
                      </span>
                    )}

                    {checked && splitType === 'exact' && (
                      <input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0"
                        aria-label={`Exact share for ${m.name}`}
                        value={exactInputs[m.id] ?? ''}
                        onChange={(e) =>
                          setExactInputs((prev) => ({
                            ...prev,
                            [m.id]: e.target.value,
                          }))
                        }
                        placeholder="0.00"
                        className="w-24 min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#F8F7F3] dark:bg-[#0E1712] border border-[#D8D6CD] dark:border-[#2C4035] text-right text-sm font-tabular text-[#1A241E] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1F3D2B]"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {isClosed && (
            <div className="flex items-center gap-2 text-xs font-medium text-[#B45309] dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-xl px-3.5 py-2.5">
              <Lock className="w-4 h-4 shrink-0" />
              <span>Trip is closed. Reopen in Summary to edit expenses.</span>
            </div>
          )}

          {errorMsg && (
            <p
              role="alert"
              className="text-xs font-medium text-[#DC2626] dark:text-rose-400 bg-[#FEF2F2] dark:bg-[#2A1215] border border-[#FECACA] dark:border-[#7F1D1D] rounded-xl px-3.5 py-2.5"
            >
              {errorMsg}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 min-h-[44px] rounded-xl border border-[#D8D6CD] dark:border-[#2C4035] text-sm font-medium text-[#1A241E] dark:text-[#EDF2EE] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || isClosed}
              className="inline-flex items-center gap-2 px-6 py-2.5 min-h-[44px] rounded-full bg-[#1F3D2B] hover:bg-[#162E20] dark:bg-[#2F6846] text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
            >
              <Activity className="w-4 h-4" />
              <span>{saving ? 'Saving...' : editingExpense ? 'Save Changes' : 'Save Expense'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
