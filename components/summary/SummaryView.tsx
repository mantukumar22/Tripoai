'use client';

import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Lock,
  Printer,
  Unlock,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { useTrip } from '@/components/trip/TripContext';
import { useFirebase } from '@/components/FirebaseProvider';
import { useToast } from '@/components/ToastProvider';
import { Avatar } from '@/components/ui/Avatar';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { SummaryCharts } from '@/components/charts/SummaryCharts';
import { db, handleFirestoreError, OperationType } from '@/lib/firebase';
import { formatDateRange } from '@/lib/dates';
import { formatMoney } from '@/lib/money';

export function SummaryView() {
  const {
    tripId,
    trip,
    members,
    expenses,
    balances,
    settlements,
    analytics,
    memberMap,
    currentMember,
    isAdmin,
  } = useTrip();
  const { user } = useFirebase();
  const { showToast } = useToast();

  const [confirmToggleOpen, setConfirmToggleOpen] = useState(false);
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);

  if (!trip) return null;

  const currency = trip.currency || 'INR';
  const isClosed = trip.status === 'closed';
  const avgPerPersonMinor =
    members.length > 0 ? Math.round(analytics.totalMinor / members.length) : 0;

  const handleToggleTripStatus = async () => {
    if (!user || !isAdmin) return;
    setTogglingStatus(true);
    const nextStatus = isClosed ? 'open' : 'closed';
    const path = `trips/${tripId}`;
    try {
      await updateDoc(doc(db, 'trips', tripId), { status: nextStatus });
      await setDoc(doc(db, 'trips', tripId, 'activity', `act_status_${Date.now()}`), {
        actorName: (currentMember?.name || 'Admin').slice(0, 80),
        action: nextStatus === 'closed' ? 'closed the trip for settlement' : 'reopened the trip',
        type: 'trip',
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });
      showToast(
        nextStatus === 'closed'
          ? 'Trip closed! Expenses are locked and final settlement is ready.'
          : 'Trip reopened — members can log expenses again.',
        'success'
      );
      setConfirmToggleOpen(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    } finally {
      setTogglingStatus(false);
    }
  };

  const buildTextSummary = () => {
    const lines: string[] = [
      `TripSplit Settlement Summary — ${trip.name}`,
      `${trip.origin} -> ${trip.destination} (${formatDateRange(trip.startDate, trip.endDate)})`,
      `Total Trip Cost: ${formatMoney(analytics.totalMinor, currency)} across ${expenses.length} expenses`,
      '',
      'Per-Person Breakdown:',
      ...members.map((m) => {
        const paid = analytics.perPersonPaid[m.id] ?? 0;
        const consumed = analytics.perPersonConsumed[m.id] ?? 0;
        const net = paid - consumed;
        return `- ${m.name}: Paid ${formatMoney(paid, currency)} | Share ${formatMoney(
          consumed,
          currency
        )} | Net ${formatMoney(net, currency, { showSign: true })}`;
      }),
      '',
      'Settlement Plan (Minimum Transfers):',
      ...(settlements.length === 0
        ? ['- Everyone is settled up!']
        : settlements.map(
            (tx) =>
              `- ${memberMap[tx.from]?.name || tx.from} pays ${
                memberMap[tx.to]?.name || tx.to
              } ${formatMoney(tx.amountMinor, currency)}`
          )),
    ];
    return lines.join('\n');
  };

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(buildTextSummary());
      setCopiedSummary(true);
      showToast('Copied trip summary & settlement plan to clipboard!', 'success');
      setTimeout(() => setCopiedSummary(false), 2200);
    } catch {
      showToast('Clipboard access was denied by browser.', 'error');
    }
  };

  const handleExportImage = () => {
    const width = 960;
    const rowHeight = 36;
    const height = 420 + (members.length + settlements.length) * rowHeight;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background
    ctx.fillStyle = '#F6F5F0';
    ctx.fillRect(0, 0, width, height);

    // Header banner
    ctx.fillStyle = '#1F3D2B';
    ctx.fillRect(0, 0, width, 130);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(`TripSplit · ${trip.name}`, 44, 56);

    ctx.fillStyle = '#CFE3D6';
    ctx.font = '16px sans-serif';
    ctx.fillText(
      `${trip.origin} → ${trip.destination}  |  ${formatDateRange(
        trip.startDate,
        trip.endDate
      )}  |  Total: ${formatMoney(analytics.totalMinor, currency)}`,
      44,
      92
    );

    let y = 175;
    ctx.fillStyle = '#1A241E';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('Traveler Spend & Net Balance', 44, y);
    y += 32;

    ctx.font = '15px sans-serif';
    for (const m of members) {
      const paid = analytics.perPersonPaid[m.id] ?? 0;
      const consumed = analytics.perPersonConsumed[m.id] ?? 0;
      const net = paid - consumed;
      ctx.fillStyle = '#24322A';
      ctx.fillText(
        `${m.name}: Paid ${formatMoney(paid, currency)}  ·  Share ${formatMoney(
          consumed,
          currency
        )}  ·  Net ${formatMoney(net, currency, { showSign: true })}`,
        48,
        y
      );
      y += rowHeight;
    }

    y += 22;
    ctx.fillStyle = '#1A241E';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('Minimum-Transfer Settlement Plan', 44, y);
    y += 34;

    ctx.font = '16px sans-serif';
    if (settlements.length === 0) {
      ctx.fillStyle = '#15803D';
      ctx.fillText('All balances are settled!', 48, y);
    } else {
      for (const tx of settlements) {
        ctx.fillStyle = '#1F3D2B';
        ctx.fillText(
          `${memberMap[tx.from]?.name || tx.from} pays ${
            memberMap[tx.to]?.name || tx.to
          }  ${formatMoney(tx.amountMinor, currency)}`,
          48,
          y
        );
        y += rowHeight;
      }
    }

    const link = document.createElement('a');
    link.download = `${trip.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-settlement.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    showToast('Downloaded settlement image!', 'success');
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Header + Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-[#1A241E] dark:text-[#F4F7F5]">
            Trip Analysis &amp; Settlement
          </h2>
          <p className="text-sm text-[#5C665E] dark:text-[#9AA89F] mt-0.5">
            {trip.name} · {formatDateRange(trip.startDate, trip.endDate)} · Status:{' '}
            <span className="font-semibold text-[#1A241E] dark:text-white">
              {isClosed ? 'Closed (Locked)' : 'Open'}
            </span>
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleCopySummary}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-full bg-white dark:bg-[#15221B] border border-[#D8D6CD] dark:border-[#2C4035] text-xs font-semibold text-[#1A241E] dark:text-[#EDF2EE] hover:bg-[#F6F5F0] cursor-pointer whitespace-nowrap"
          >
            {copiedSummary ? (
              <Check className="w-4 h-4 text-[#15803D]" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
            <span>{copiedSummary ? 'Copied Summary' : 'Share Summary'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportImage}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-full bg-white dark:bg-[#15221B] border border-[#D8D6CD] dark:border-[#2C4035] text-xs font-semibold text-[#1A241E] dark:text-[#EDF2EE] hover:bg-[#F6F5F0] cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>Export PNG</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-full bg-white dark:bg-[#15221B] border border-[#D8D6CD] dark:border-[#2C4035] text-xs font-semibold text-[#1A241E] dark:text-[#EDF2EE] hover:bg-[#F6F5F0] cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            <span>Print / PDF</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setConfirmToggleOpen(true)}
              className={`inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-full text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap ${
                isClosed
                  ? 'bg-[#3A6B4C] hover:bg-[#2E573D]'
                  : 'bg-[#1F3D2B] hover:bg-[#162E20]'
              }`}
            >
              {isClosed ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
              <span>{isClosed ? 'Reopen Trip' : 'Close Trip'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Top KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white dark:bg-[#15221B] border border-[#E3E2DA] dark:border-[#24362C] p-4 space-y-1">
          <p className="text-xs text-[#5C665E] dark:text-[#9AA89F]">Total Trip Cost</p>
          <p className="text-2xl font-bold font-tabular text-[#1A241E] dark:text-[#F4F7F5]">
            {formatMoney(analytics.totalMinor, currency)}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#15221B] border border-[#E3E2DA] dark:border-[#24362C] p-4 space-y-1">
          <p className="text-xs text-[#5C665E] dark:text-[#9AA89F]">Avg. Per Member</p>
          <p className="text-2xl font-bold font-tabular text-[#1A241E] dark:text-[#F4F7F5]">
            {formatMoney(avgPerPersonMinor, currency)}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#15221B] border border-[#E3E2DA] dark:border-[#24362C] p-4 space-y-1">
          <p className="text-xs text-[#5C665E] dark:text-[#9AA89F]">Expenses Logged</p>
          <p className="text-2xl font-bold font-tabular text-[#1A241E] dark:text-[#F4F7F5]">
            {expenses.length}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#15221B] border border-[#E3E2DA] dark:border-[#24362C] p-4 space-y-1">
          <p className="text-xs text-[#5C665E] dark:text-[#9AA89F]">Min. Settlements</p>
          <p className="text-2xl font-bold font-tabular text-[#1F3D2B] dark:text-[#86C79F]">
            {settlements.length}
          </p>
        </div>
      </div>

      {/* Final Settlement Plan */}
      <section className="rounded-2xl bg-white dark:bg-[#15221B] border border-[#E3E2DA] dark:border-[#24362C] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-bold text-[#1A241E] dark:text-[#EDF2EE]">
              Optimal Settlement Plan
            </h3>
            <p className="text-xs text-[#5C665E] dark:text-[#9AA89F]">
              Exact transfers minimizing total transactions (circular debts cleared)
            </p>
          </div>
          <span className="text-xs font-tabular font-semibold text-[#1F3D2B] dark:text-[#86C79F]">
            {settlements.length} {settlements.length === 1 ? 'payment' : 'payments'}
          </span>
        </div>

        {settlements.length === 0 ? (
          <div className="flex items-center gap-2.5 text-sm font-medium text-[#15803D] dark:text-emerald-400 py-3">
            <CheckCircle2 className="w-5 h-5" />
            <span>
              {expenses.length === 0
                ? 'Log expenses to compute settlement transfers.'
                : 'All balances are zero — nobody owes anything!'}
            </span>
          </div>
        ) : (
          <div className="divide-y divide-[#F0EFE9] dark:divide-[#203027]">
            {settlements.map((tx, idx) => {
              const fromMember = memberMap[tx.from];
              const toMember = memberMap[tx.to];
              return (
                <div
                  key={`${tx.from}-${tx.to}-${idx}`}
                  className="py-3.5 flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar name={fromMember?.name || '?'} id={tx.from} size="sm" />
                    <p className="text-sm sm:text-base text-[#1A241E] dark:text-[#EDF2EE] truncate">
                      <span className="font-bold">{fromMember?.name || 'Member'}</span>{' '}
                      <span className="text-[#5C665E] dark:text-[#9AA89F]">pays</span>{' '}
                      <span className="font-bold">{toMember?.name || 'Member'}</span>
                    </p>
                    <ArrowRight className="w-4 h-4 text-[#6B7870] shrink-0 hidden sm:inline" />
                  </div>
                  <span className="font-tabular text-base sm:text-lg font-bold text-[#1F3D2B] dark:text-[#86C79F] shrink-0">
                    {formatMoney(tx.amountMinor, currency)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Recharts Visualizations */}
      <SummaryCharts analytics={analytics} members={members} currency={currency} />

      {/* Paid vs Consumed Detailed Table */}
      <section className="rounded-2xl bg-white dark:bg-[#15221B] border border-[#E3E2DA] dark:border-[#24362C] overflow-hidden">
        <div className="p-5 border-b border-[#ECEAE2] dark:border-[#203027]">
          <h3 className="text-base font-bold text-[#1A241E] dark:text-[#EDF2EE]">
            Per-Person Spend Ledger
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F8F7F3] dark:bg-[#111B15] text-xs font-semibold text-[#5C665E] dark:text-[#9AA89F]">
              <tr>
                <th className="px-5 py-3">Traveler</th>
                <th className="px-5 py-3 text-right">Paid</th>
                <th className="px-5 py-3 text-right">Consumed Share</th>
                <th className="px-5 py-3 text-right">Net Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EFE9] dark:divide-[#203027]">
              {balances.map((b) => {
                const m = memberMap[b.memberId];
                return (
                  <tr key={b.memberId}>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={m?.name || '?'} id={b.memberId} size="xs" />
                        <span className="font-medium text-[#1A241E] dark:text-[#EDF2EE]">
                          {m?.name || 'Member'}
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-right font-tabular text-[#34453B] dark:text-[#B8C7BE]">
                      {formatMoney(b.paidMinor, currency)}
                    </td>
                    <td className="px-5 py-3.5 text-right font-tabular text-[#34453B] dark:text-[#B8C7BE]">
                      {formatMoney(b.consumedMinor, currency)}
                    </td>
                    <td
                      className={`px-5 py-3.5 text-right font-tabular font-bold ${
                        b.netMinor > 0
                          ? 'text-[#15803D] dark:text-emerald-400'
                          : b.netMinor < 0
                          ? 'text-[#DC2626] dark:text-rose-400'
                          : 'text-[#5C665E] dark:text-[#9AA89F]'
                      }`}
                    >
                      {formatMoney(b.netMinor, currency, { showSign: true })}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <ConfirmDialog
        open={confirmToggleOpen}
        title={isClosed ? 'Reopen Trip?' : 'Close Trip & Lock Expenses?'}
        description={
          isClosed
            ? 'Reopening allows members to add or edit expenses again.'
            : 'Closing locks all expenses so everyone sees the final settlement plan. You can reopen the trip anytime as admin.'
        }
        confirmLabel={isClosed ? 'Reopen Trip' : 'Close Trip'}
        loading={togglingStatus}
        onConfirm={handleToggleTripStatus}
        onCancel={() => setConfirmToggleOpen(false)}
      />
    </div>
  );
}
