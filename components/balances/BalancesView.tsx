'use client';

import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Scale,
  Shield,
  UserCheck,
  UserMinus,
  Users,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { useTrip } from '@/components/trip/TripContext';
import { useFirebase } from '@/components/FirebaseProvider';
import { useToast } from '@/components/ToastProvider';
import { Avatar } from '@/components/ui/Avatar';
import { db, handleFirestoreError, OperationType } from '@/lib/firebase';
import { formatShortDate, toCalendarDay, todayCalendarDay } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import type { TripMember } from '@/lib/types';

export function BalancesView() {
  const {
    tripId,
    trip,
    members,
    balances,
    settlements,
    memberMap,
    currentMember,
    isAdmin,
  } = useTrip();
  const { user } = useFirebase();
  const { showToast } = useToast();

  const [leavingMember, setLeavingMember] = useState<TripMember | null>(null);
  const [leaveDateTime, setLeaveDateTime] = useState('');
  const [updatingMember, setUpdatingMember] = useState(false);

  const currency = trip?.currency || 'INR';

  const handleMarkLeft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leavingMember || !user) return;
    setUpdatingMember(true);
    const path = `trips/${tripId}/members/${leavingMember.id}`;
    try {
      await updateDoc(doc(db, 'trips', tripId, 'members', leavingMember.id), {
        leftAt: leaveDateTime,
      });
      await setDoc(doc(db, 'trips', tripId, 'activity', `act_leave_${Date.now()}`), {
        actorName: (currentMember?.name || 'Admin').slice(0, 80),
        action: `marked ${leavingMember.name} as left from ${toCalendarDay(leaveDateTime)}`,
        type: 'member',
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });
      showToast(
        `${leavingMember.name} marked inactive from ${toCalendarDay(leaveDateTime)}.`,
        'info'
      );
      setLeavingMember(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    } finally {
      setUpdatingMember(false);
    }
  };

  const handleReactivateMember = async (member: TripMember) => {
    if (!user) return;
    const path = `trips/${tripId}/members/${member.id}`;
    try {
      await updateDoc(doc(db, 'trips', tripId, 'members', member.id), {
        leftAt: null,
      });
      showToast(`${member.name} is active on the trip again.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-[#1A241E] dark:text-[#F4F7F5]">
          Live Net Balances
        </h2>
        <p className="text-sm text-[#5C665E] dark:text-[#9AA89F] mt-0.5">
          Updated automatically in real time as expenses are added or edited.
        </p>
      </div>

      {/* Live Balances Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {balances.map((b) => {
          const member = memberMap[b.memberId];
          const isPositive = b.netMinor > 0;
          const isNegative = b.netMinor < 0;

          return (
            <div
              key={b.memberId}
              className="rounded-2xl bg-white dark:bg-[#15221B] border border-[#E3E2DA] dark:border-[#24362C] p-5 flex items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <Avatar
                  name={member?.name || 'Member'}
                  id={b.memberId}
                  size="lg"
                  muted={Boolean(member?.leftAt)}
                />
                <div className="min-w-0">
                  <p className="text-base font-bold text-[#1A241E] dark:text-[#EDF2EE] truncate">
                    {member?.name || 'Member'}{' '}
                    {member?.id === currentMember?.id ? '(You)' : ''}
                  </p>
                  <p className="text-xs text-[#5C665E] dark:text-[#9AA89F] mt-0.5">
                    Paid{' '}
                    <span className="font-tabular font-medium">
                      {formatMoney(b.paidMinor, currency)}
                    </span>{' '}
                    · Share{' '}
                    <span className="font-tabular font-medium">
                      {formatMoney(b.consumedMinor, currency)}
                    </span>
                  </p>
                </div>
              </div>

              <div className="text-right shrink-0">
                <p
                  className={`text-lg font-bold font-tabular ${
                    isPositive
                      ? 'text-[#15803D] dark:text-emerald-400'
                      : isNegative
                      ? 'text-[#DC2626] dark:text-rose-400'
                      : 'text-[#5C665E] dark:text-[#9AA89F]'
                  }`}
                >
                  {formatMoney(b.netMinor, currency, { showSign: true })}
                </p>
                <p
                  className={`text-[11px] font-semibold ${
                    isPositive
                      ? 'text-[#15803D] dark:text-emerald-400'
                      : isNegative
                      ? 'text-[#DC2626] dark:text-rose-400'
                      : 'text-[#5C665E] dark:text-[#9AA89F]'
                  }`}
                >
                  {isPositive ? 'Gets back' : isNegative ? 'Owes group' : 'Settled'}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Live Settlement Preview */}
      <section className="rounded-2xl bg-white dark:bg-[#15221B] border border-[#E3E2DA] dark:border-[#24362C] p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-[#1F3D2B] dark:text-[#86C79F]" />
            <h3 className="text-base font-bold text-[#1A241E] dark:text-[#EDF2EE]">
              Minimum-Transfer Settlement Preview
            </h3>
          </div>
          <span className="text-xs font-tabular font-semibold text-[#5C665E] dark:text-[#9AA89F]">
            {settlements.length}{' '}
            {settlements.length === 1 ? 'transaction' : 'transactions'}
          </span>
        </div>

        {settlements.length === 0 ? (
          <div className="flex items-center gap-2 text-sm text-[#15803D] dark:text-emerald-400 py-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>Everyone is completely settled up right now.</span>
          </div>
        ) : (
          <ul className="divide-y divide-[#F0EFE9] dark:divide-[#203027]">
            {settlements.map((tx, idx) => {
              const fromMember = memberMap[tx.from];
              const toMember = memberMap[tx.to];
              return (
                <li
                  key={`${tx.from}-${tx.to}-${idx}`}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 text-sm min-w-0">
                    <Avatar name={fromMember?.name || '?'} id={tx.from} size="sm" />
                    <span className="font-semibold text-[#1A241E] dark:text-white truncate">
                      {fromMember?.name || 'Member'}
                    </span>
                    <ArrowRight className="w-4 h-4 text-[#6B7870] shrink-0" />
                    <Avatar name={toMember?.name || '?'} id={tx.to} size="sm" />
                    <span className="font-semibold text-[#1A241E] dark:text-white truncate">
                      {toMember?.name || 'Member'}
                    </span>
                  </div>
                  <span className="font-tabular font-bold text-sm sm:text-base text-[#1F3D2B] dark:text-[#86C79F] shrink-0">
                    {formatMoney(tx.amountMinor, currency)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Group Members & Mid-Trip Leave Management */}
      <section className="rounded-2xl bg-white dark:bg-[#15221B] border border-[#E3E2DA] dark:border-[#24362C] p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#1F3D2B] dark:text-[#86C79F]" />
            <h3 className="text-base font-bold text-[#1A241E] dark:text-[#EDF2EE]">
              Travelers &amp; Join/Leave Timeline
            </h3>
          </div>
          <span className="text-xs text-[#5C665E] dark:text-[#9AA89F]">
            {members.length} members
          </span>
        </div>

        <div className="divide-y divide-[#F0EFE9] dark:divide-[#203027]">
          {members.map((m) => (
            <div
              key={m.id}
              className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Avatar name={m.name} id={m.id} size="md" muted={Boolean(m.leftAt)} />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-[#1A241E] dark:text-[#EDF2EE]">
                      {m.name}
                    </span>
                    {m.role === 'admin' && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1F3D2B] dark:text-[#86C79F]">
                        <Shield className="w-3 h-3" />
                        Admin
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#5C665E] dark:text-[#9AA89F]">
                    Joined {formatShortDate(m.joinedAt)}
                    {m.leftAt
                      ? ` · Left ${formatShortDate(m.leftAt)} (excluded from later expenses)`
                      : ' · Active'}
                  </p>
                </div>
              </div>

              {isAdmin && m.role !== 'admin' && (
                <div className="shrink-0">
                  {m.leftAt ? (
                    <button
                      type="button"
                      onClick={() => handleReactivateMember(m)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border border-[#D8D6CD] dark:border-[#2C4035] text-xs font-semibold text-[#1A241E] dark:text-[#EDF2EE] hover:bg-[#F6F5F0] dark:hover:bg-[#1E2E25] cursor-pointer"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Mark Active</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setLeavingMember(m);
                        setLeaveDateTime(`${todayCalendarDay()}T18:00`);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border border-[#D8D6CD] dark:border-[#2C4035] text-xs font-semibold text-[#4A5A50] dark:text-[#A3B5AA] hover:text-[#DC2626] hover:border-[#FECACA] cursor-pointer"
                    >
                      <UserMinus className="w-3.5 h-3.5" />
                      <span>Mark Left</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Mark Member Left Modal */}
      {leavingMember && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
        >
          <form
            onSubmit={handleMarkLeft}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#15221B] border border-[#E3E2DA] dark:border-[#24362C] p-6 shadow-xl space-y-4"
          >
            <h3 className="text-lg font-bold text-[#1A241E] dark:text-[#EDF2EE]">
              Mark {leavingMember.name} as Left
            </h3>
            <p className="text-xs text-[#5C665E] dark:text-[#9AA89F] leading-relaxed">
              {leavingMember.name} will still be included in expenses dated on or before their leave date, and excluded automatically from later expenses.
            </p>
            <div>
              <label
                htmlFor="leave-datetime"
                className="block text-xs font-semibold text-[#34453B] dark:text-[#B8C7BE] mb-1.5"
              >
                Leave Date &amp; Time
              </label>
              <input
                id="leave-datetime"
                type="datetime-local"
                required
                value={leaveDateTime}
                onChange={(e) => setLeaveDateTime(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#F8F7F3] dark:bg-[#0E1712] border border-[#D8D6CD] dark:border-[#2C4035] text-sm font-tabular text-[#1A241E] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1F3D2B]"
              />
            </div>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setLeavingMember(null)}
                className="px-4 py-2.5 min-h-[44px] rounded-xl border border-[#D8D6CD] dark:border-[#2C4035] text-sm font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={updatingMember}
                className="px-5 py-2.5 min-h-[44px] rounded-full bg-[#1F3D2B] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
              >
                {updatingMember ? 'Saving...' : 'Confirm Leave Date'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
