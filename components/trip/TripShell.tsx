'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowLeft,
  BarChart3,
  Check,
  Compass,
  Copy,
  Lock,
  Map as MapIcon,
  Moon,
  Plus,
  Receipt,
  Scale,
  Share2,
  Sun,
  Users,
} from 'lucide-react';
import { useTrip } from './TripContext';
import { useTheme } from '@/components/ThemeProvider';
import { useToast } from '@/components/ToastProvider';
import { WorkspaceSkeleton } from '@/components/ui/Skeleton';
import { Avatar } from '@/components/ui/Avatar';
import { ExpenseModal } from '@/components/expenses/ExpenseModal';
import { formatDateRange } from '@/lib/dates';

export function TripShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    tripId,
    trip,
    members,
    activity,
    loading,
    accessError,
    currentMember,
    retryAuthWithGoogle,
  } = useTrip();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();

  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const navItems = [
    { key: 'route', label: 'Route', href: `/trip/${tripId}/route`, icon: MapIcon },
    { key: 'expenses', label: 'Expenses', href: `/trip/${tripId}/expenses`, icon: Receipt },
    { key: 'balances', label: 'Balances', href: `/trip/${tripId}/balances`, icon: Scale },
    { key: 'summary', label: 'Summary', href: `/trip/${tripId}/summary`, icon: BarChart3 },
  ];

  const handleCopyInvite = async () => {
    if (!trip) return;
    const shareUrl = `${window.location.origin}/join/${trip.joinCode}`;
    try {
      await navigator.clipboard.writeText(
        `Join "${trip.name}" on TripSplit!\nCode: ${trip.joinCode}\nLink: ${shareUrl}`
      );
      setCopiedCode(true);
      showToast(`Copied invite code ${trip.joinCode} & link!`, 'success');
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      showToast(`Share code: ${trip.joinCode}`, 'info');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F6F5F0] dark:bg-[#0D1510]">
        <WorkspaceSkeleton />
      </div>
    );
  }

  if (accessError === 'anonymous_disabled') {
    return (
      <div className="min-h-screen bg-[#F6F5F0] dark:bg-[#0D1510] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl bg-white dark:bg-[#15221B] border border-[#E3E2DA] dark:border-[#24362C] p-6 space-y-4">
          <h1 className="text-xl font-bold text-[#1A241E] dark:text-white">
            Sign In to Open Trip
          </h1>
          <p className="text-sm text-[#4A5A50] dark:text-[#A3B5AA]">
            Anonymous guest auth is not yet enabled on this Firebase project. Sign in with Google to view and collaborate on this trip.
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => retryAuthWithGoogle()}
              className="px-5 py-2.5 min-h-[44px] rounded-full bg-[#1F3D2B] text-white text-sm font-semibold cursor-pointer"
            >
              Sign in with Google
            </button>
            <Link
              href="/"
              className="px-4 py-2.5 min-h-[44px] rounded-full border border-[#D8D6CD] dark:border-[#2C4035] text-sm font-medium flex items-center"
            >
              Back Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (accessError === 'not_member' || accessError === 'not_found' || !trip) {
    return (
      <div className="min-h-screen bg-[#F6F5F0] dark:bg-[#0D1510] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl bg-white dark:bg-[#15221B] border border-[#E3E2DA] dark:border-[#24362C] p-6 space-y-4 text-center">
          <Compass className="w-10 h-10 text-[#1F3D2B] dark:text-[#7AC496] mx-auto" />
          <h1 className="text-xl font-bold text-[#1A241E] dark:text-white">
            {accessError === 'not_found' ? 'Trip Not Found' : 'Join This Trip First'}
          </h1>
          <p className="text-sm text-[#4A5A50] dark:text-[#A3B5AA]">
            {accessError === 'not_found'
              ? 'This trip link does not exist or may have been removed.'
              : 'Only members of this trip can view its route and expenses. Use your 6-character join code to enter.'}
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <Link
              href="/join"
              className="px-5 py-2.5 min-h-[44px] rounded-full bg-[#1F3D2B] text-white text-sm font-semibold inline-flex items-center"
            >
              Join With Code
            </Link>
            <Link
              href="/"
              className="px-4 py-2.5 min-h-[44px] rounded-full border border-[#D8D6CD] dark:border-[#2C4035] text-sm font-medium inline-flex items-center"
            >
              Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#F6F5F0] dark:bg-[#0D1510]">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 lg:w-72 md:flex-col md:fixed md:inset-y-0 border-r border-[#E3E2DA] dark:border-[#223228] bg-white dark:bg-[#121D17] z-30">
        <div className="p-5 border-b border-[#ECEAE2] dark:border-[#203027] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-xs font-semibold text-[#4A5A50] dark:text-[#9AA89F] hover:text-[#1A241E] dark:hover:text-white"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>All Trips</span>
            </Link>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2 rounded-lg text-[#4A5A50] dark:text-[#9AA89F] hover:bg-[#F3F2EC] dark:hover:bg-[#1C2C23] cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>

          <div>
            <h1 className="text-lg font-bold text-[#1A241E] dark:text-[#F4F7F5] leading-snug">
              {trip.name}
            </h1>
            <p className="text-xs text-[#5C665E] dark:text-[#9AA89F] mt-1">
              {trip.origin} → {trip.destination}
            </p>
            <p className="text-xs text-[#6B7870] dark:text-[#86978D] mt-0.5">
              {formatDateRange(trip.startDate, trip.endDate)} · {trip.currency} ·{' '}
              {trip.status === 'closed' ? 'Closed' : 'Open'}
            </p>
          </div>

          <button
            type="button"
            onClick={handleCopyInvite}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 min-h-[40px] rounded-xl bg-[#F6F5F0] dark:bg-[#182820] border border-[#E3E2DA] dark:border-[#263A2E] text-xs font-semibold text-[#1A241E] dark:text-[#EDF2EE] hover:border-[#1F3D2B] transition-colors cursor-pointer"
          >
            <span className="font-tabular tracking-wider">Code: {trip.joinCode}</span>
            {copiedCode ? (
              <Check className="w-3.5 h-3.5 text-[#15803D]" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-[#5C665E]" />
            )}
          </button>
        </div>

        {/* Navigation Links */}
        <nav aria-label="Trip workspace sections" className="p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.key}
                href={item.href}
                className={`flex items-center gap-3 px-3.5 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-[#1F3D2B] text-white dark:bg-[#2F6846]'
                    : 'text-[#4A5A50] dark:text-[#A3B5AA] hover:bg-[#F3F2EC] dark:hover:bg-[#182820]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Members Strip */}
        <div className="px-5 py-3 border-t border-[#ECEAE2] dark:border-[#203027] space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-[#5C665E] dark:text-[#9AA89F]">
            <span className="inline-flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" />
              Travelers ({members.length})
            </span>
            {currentMember && (
              <span className="text-[11px] text-[#3A5A45] dark:text-[#84B896]">
                {currentMember.name}
              </span>
            )}
          </div>
          <div className="flex -space-x-1.5 overflow-hidden">
            {members.slice(0, 7).map((m) => (
              <div key={m.id} className="ring-2 ring-white dark:ring-[#121D17] rounded-full">
                <Avatar name={m.name} id={m.id} size="xs" muted={Boolean(m.leftAt)} />
              </div>
            ))}
          </div>
        </div>

        {/* Live Activity Feed Preview */}
        <div className="flex-1 overflow-y-auto px-5 py-3 border-t border-[#ECEAE2] dark:border-[#203027] space-y-2.5">
          <p className="text-xs font-semibold text-[#5C665E] dark:text-[#9AA89F]">
            Recent Activity
          </p>
          {activity.length === 0 ? (
            <p className="text-xs text-[#7A867E]">No updates yet.</p>
          ) : (
            <ul className="space-y-2 text-xs text-[#3D4C43] dark:text-[#A3B5AA]">
              {activity.slice(0, 5).map((item) => (
                <li key={item.id} className="leading-snug">
                  <span className="font-semibold text-[#1A241E] dark:text-[#EDF2EE]">
                    {item.actorName}
                  </span>{' '}
                  {item.action}
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:pl-64 lg:pl-72 flex flex-col min-h-screen">
        {/* Compact Mobile Top Header (obeys 15% sticky cap alongside bottom bar) */}
        <header className="md:hidden sticky top-0 z-30 h-13 bg-white/95 dark:bg-[#121D17]/95 backdrop-blur-md border-b border-[#E3E2DA] dark:border-[#223228] px-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Link
              href="/"
              aria-label="Back to home"
              className="p-2 -ml-1 rounded-lg text-[#4A5A50] dark:text-[#A3B5AA]"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#1A241E] dark:text-white truncate">
                {trip.name}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleCopyInvite}
              aria-label="Share trip invite code"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F6F5F0] dark:bg-[#182820] text-xs font-tabular font-semibold text-[#1A241E] dark:text-white cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>{trip.joinCode}</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle dark mode"
              className="p-2 rounded-lg text-[#4A5A50] dark:text-[#A3B5AA] cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Closed Trip Notice Banner */}
        {trip.status === 'closed' && (
          <div className="bg-amber-50 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-900 px-4 py-2.5 text-xs font-medium text-amber-900 dark:text-amber-200 flex items-center justify-center gap-2">
            <Lock className="w-3.5 h-3.5 shrink-0" />
            <span>
              This trip is closed — expenses are locked for final settlement.{' '}
              <Link href={`/trip/${tripId}/summary`} className="underline font-semibold">
                View Settlement
              </Link>
            </span>
          </div>
        )}

        <main className="flex-1 pb-24 md:pb-12">{children}</main>
      </div>

      {/* Floating Quick-Add "+" Button (when trip is open) */}
      {trip.status === 'open' && (
        <button
          type="button"
          onClick={() => setExpenseModalOpen(true)}
          aria-label="Quick add expense"
          className="no-print fixed right-4 bottom-20 md:bottom-8 md:right-8 z-40 inline-flex items-center gap-2 px-4 md:px-5 h-12 md:h-13 rounded-full bg-[#1F3D2B] hover:bg-[#162E20] dark:bg-[#2F6846] dark:hover:bg-[#255438] text-white shadow-lg transition-transform active:scale-95 cursor-pointer"
        >
          <Plus className="w-5 h-5" />
          <span className="text-sm font-semibold hidden sm:inline">Add Expense</span>
        </button>
      )}

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile workspace tabs"
        className="no-print md:hidden fixed bottom-0 inset-x-0 z-30 h-15 bg-white/95 dark:bg-[#121D17]/95 backdrop-blur-md border-t border-[#E3E2DA] dark:border-[#223228] grid grid-cols-4"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.key}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${
                active
                  ? 'text-[#1F3D2B] dark:text-[#86C79F]'
                  : 'text-[#6B7870] dark:text-[#86978D]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <ExpenseModal
        open={expenseModalOpen}
        onClose={() => setExpenseModalOpen(false)}
      />
    </div>
  );
}
