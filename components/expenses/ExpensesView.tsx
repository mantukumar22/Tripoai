'use client';

import React, { useMemo, useState } from 'react';
import {
  Activity,
  Edit3,
  Lock,
  Plus,
  Receipt,
  Search,
  Trash2,
} from 'lucide-react';
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { useTrip } from '@/components/trip/TripContext';
import { useFirebase } from '@/components/FirebaseProvider';
import { useToast } from '@/components/ToastProvider';
import { Avatar } from '@/components/ui/Avatar';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { CATEGORY_META, ExpenseModal } from '@/components/expenses/ExpenseModal';
import { db, handleFirestoreError, OperationType } from '@/lib/firebase';
import { formatShortDate } from '@/lib/dates';
import { EXPENSE_CATEGORIES, formatMoney } from '@/lib/money';
import type { ExpenseCategory, TripExpense } from '@/lib/types';

export function ExpensesView() {
  const {
    tripId,
    trip,
    expenses,
    activity,
    memberMap,
    currentMember,
    isAdmin,
    analytics,
  } = useTrip();
  const { user } = useFirebase();
  const { showToast } = useToast();

  const [categoryFilter, setCategoryFilter] = useState<'all' | ExpenseCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<TripExpense | null>(null);
  const [deletingExpense, setDeletingExpense] = useState<TripExpense | null>(null);
  const [deleting, setDeleting] = useState(false);

  const currency = trip?.currency || 'INR';
  const isClosed = trip?.status === 'closed';

  const filteredExpenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return expenses.filter((exp) => {
      if (categoryFilter !== 'all' && exp.category !== categoryFilter) return false;
      if (q) {
        const payerName = memberMap[exp.paidBy]?.name?.toLowerCase() ?? '';
        return (
          exp.title.toLowerCase().includes(q) ||
          payerName.includes(q) ||
          exp.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [expenses, categoryFilter, searchQuery, memberMap]);

  const canModifyExpense = (exp: TripExpense) => {
    if (isClosed) return false;
    return isAdmin || (user && exp.createdBy === user.uid);
  };

  const handleDelete = async () => {
    if (!deletingExpense || !user) return;
    setDeleting(true);
    const path = `trips/${tripId}/expenses/${deletingExpense.id}`;
    try {
      await deleteDoc(doc(db, 'trips', tripId, 'expenses', deletingExpense.id));
      await setDoc(doc(db, 'trips', tripId, 'activity', `act_del_${Date.now()}`), {
        actorName: (currentMember?.name || 'Member').slice(0, 80),
        action: `deleted ${deletingExpense.title.slice(0, 60)}`,
        type: 'expense',
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });
      showToast(`Deleted "${deletingExpense.title}".`, 'info');
      setDeletingExpense(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-[#1A241E] dark:text-[#F4F7F5]">
            Shared Expenses
          </h2>
          <p className="text-sm text-[#5C665E] dark:text-[#9AA89F] mt-0.5">
            Total logged:{' '}
            <span className="font-tabular font-semibold text-[#1A241E] dark:text-white">
              {formatMoney(analytics.totalMinor, currency)}
            </span>{' '}
            · {expenses.length} {expenses.length === 1 ? 'entry' : 'entries'}
          </p>
        </div>

        <button
          type="button"
          disabled={isClosed}
          onClick={() => {
            setEditingExpense(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-full bg-[#1F3D2B] hover:bg-[#162E20] dark:bg-[#2F6846] text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50 self-start sm:self-auto whitespace-nowrap"
        >
          {isClosed ? <Lock className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          <span>{isClosed ? 'Trip Closed' : 'Add Expense'}</span>
        </button>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              categoryFilter === 'all'
                ? 'bg-[#1F3D2B] text-white dark:bg-[#2F6846]'
                : 'bg-white dark:bg-[#15221B] text-[#4A5A50] dark:text-[#A3B5AA] border border-[#E3E2DA] dark:border-[#24362C]'
            }`}
          >
            All ({expenses.length})
          </button>
          {EXPENSE_CATEGORIES.map((cat) => {
            const { label } = CATEGORY_META[cat];
            const active = categoryFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#1F3D2B] text-white dark:bg-[#2F6846]'
                    : 'bg-white dark:bg-[#15221B] text-[#4A5A50] dark:text-[#A3B5AA] border border-[#E3E2DA] dark:border-[#24362C]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-64 shrink-0">
          <Search className="w-4 h-4 text-[#6B7870] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            aria-label="Search expenses"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search title or payer..."
            className="w-full min-h-[40px] pl-9 pr-3.5 py-2 rounded-xl bg-white dark:bg-[#15221B] border border-[#E3E2DA] dark:border-[#24362C] text-xs text-[#1A241E] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1F3D2B]"
          />
        </div>
      </div>

      {/* Expense List */}
      {expenses.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#15221B] border border-[#E3E2DA] dark:border-[#24362C] p-10 text-center space-y-3">
          <Receipt className="w-8 h-8 text-[#1F3D2B] dark:text-[#86C79F] mx-auto" />
          <h3 className="text-base font-semibold text-[#1A241E] dark:text-[#EDF2EE]">
            No expenses yet. Add the first one
          </h3>
          <p className="text-sm text-[#5C665E] dark:text-[#9AA89F] max-w-md mx-auto">
            Log hotels, shared dinners, train tickets, or scooter rentals. Late joiners are filtered automatically by date.
          </p>
          {!isClosed && (
            <button
              type="button"
              onClick={() => {
                setEditingExpense(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-full bg-[#1F3D2B] text-white text-sm font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add First Expense
            </button>
          )}
        </div>
      ) : filteredExpenses.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#15221B] border border-[#E3E2DA] dark:border-[#24362C] p-8 text-center text-sm text-[#5C665E] dark:text-[#9AA89F]">
          No expenses match your filter.
        </div>
      ) : (
        <div className="divide-y divide-[#ECEAE2] dark:divide-[#203027] rounded-2xl bg-white dark:bg-[#15221B] border border-[#E3E2DA] dark:border-[#24362C] overflow-hidden">
          {filteredExpenses.map((exp) => {
            const catMeta = CATEGORY_META[exp.category] ?? CATEGORY_META.other;
            const CatIcon = catMeta.icon;
            const payer = memberMap[exp.paidBy];
            const participantIds = Object.keys(exp.shares);
            const editable = canModifyExpense(exp);

            return (
              <div
                key={exp.id}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#FAF9F6] dark:hover:bg-[#18271F] transition-colors"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <span className="w-10 h-10 rounded-xl bg-[#F3F2EC] dark:bg-[#1E2E25] text-[#1F3D2B] dark:text-[#86C79F] flex items-center justify-center shrink-0">
                    <CatIcon className="w-4 h-4" />
                  </span>

                  <div className="min-w-0 space-y-1">
                    <p className="text-sm sm:text-base font-semibold text-[#1A241E] dark:text-[#EDF2EE] leading-snug">
                      {exp.title}
                    </p>
                    <p className="text-xs text-[#5C665E] dark:text-[#9AA89F]">
                      {formatShortDate(exp.date)} · {catMeta.label} · Paid by{' '}
                      <span className="font-semibold text-[#1A241E] dark:text-[#EDF2EE]">
                        {payer?.name || 'Member'}
                      </span>{' '}
                      · Split {exp.splitType} among {participantIds.length}
                      {exp.isFixed ? ' · Fixed pre-booked' : ''}
                      {exp.adminOverride ? ' · Admin override' : ''}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {participantIds.map((pid) => {
                        const member = memberMap[pid];
                        return (
                          <span
                            key={pid}
                            className="inline-flex items-center gap-1 text-[11px] text-[#4A5A50] dark:text-[#A3B5AA]"
                          >
                            <Avatar name={member?.name || '?'} id={pid} size="xs" />
                            <span>
                              {member?.name || 'Member'}:{' '}
                              <span className="font-tabular font-medium">
                                {formatMoney(exp.shares[pid] ?? 0, currency)}
                              </span>
                            </span>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-[#F0EFE9] dark:border-[#203027]">
                  <span className="text-base sm:text-lg font-bold font-tabular text-[#1A241E] dark:text-[#F4F7F5]">
                    {formatMoney(exp.amountMinor, currency)}
                  </span>

                  {editable && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingExpense(exp);
                          setModalOpen(true);
                        }}
                        aria-label={`Edit ${exp.title}`}
                        className="p-2 min-w-[40px] min-h-[40px] rounded-lg text-[#5C665E] hover:bg-[#EFECE4] dark:text-[#A3B5AA] dark:hover:bg-[#23372C] flex items-center justify-center cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingExpense(exp)}
                        aria-label={`Delete ${exp.title}`}
                        className="p-2 min-w-[40px] min-h-[40px] rounded-lg text-[#5C665E] hover:text-[#DC2626] hover:bg-[#FEF2F2] dark:text-[#A3B5AA] dark:hover:bg-[#2A1215] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Real-time Activity Feed (visible on mobile & desktop) */}
      <section className="rounded-2xl bg-white dark:bg-[#15221B] border border-[#E3E2DA] dark:border-[#24362C] p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-[#1A241E] dark:text-[#EDF2EE]">
          <Activity className="w-4 h-4 text-[#1F3D2B] dark:text-[#86C79F]" />
          <span>Live Trip Activity Feed</span>
        </div>
        {activity.length === 0 ? (
          <p className="text-xs text-[#5C665E] dark:text-[#9AA89F]">No activity logged yet.</p>
        ) : (
          <ul className="divide-y divide-[#F0EFE9] dark:divide-[#203027] text-xs">
            {activity.slice(0, 10).map((item) => (
              <li
                key={item.id}
                className="py-2 flex items-center justify-between gap-3 text-[#3D4C43] dark:text-[#B8C7BE]"
              >
                <span>
                  <strong className="text-[#1A241E] dark:text-white">{item.actorName}</strong>{' '}
                  {item.action}
                </span>
                <span className="text-[11px] text-[#7A867E] shrink-0">
                  {new Date(item.createdAt).toLocaleTimeString('en-IN', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ExpenseModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingExpense(null);
        }}
        editingExpense={editingExpense}
      />

      <ConfirmDialog
        open={Boolean(deletingExpense)}
        title={`Delete "${deletingExpense?.title}"?`}
        description="Balances and settlements will recalculate immediately for all travelers."
        confirmLabel="Delete Expense"
        destructive
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeletingExpense(null)}
      />
    </div>
  );
}
