'use client';

import React, { Suspense, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, ArrowRight, Calendar, Compass, MapPin, UserCheck } from 'lucide-react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { TopNav } from '@/components/TopNav';
import { SkyAtmosphere } from '@/components/SkyAtmosphere';
import { useFirebase } from '@/components/FirebaseProvider';
import { useToast } from '@/components/ToastProvider';
import {
  AnonymousAuthDisabledError,
  db,
  handleFirestoreError,
  OperationType,
} from '@/lib/firebase';
import { todayCalendarDay } from '@/lib/dates';
import { saveTripMembership } from '@/lib/storage';
import type { LocalTripMembership } from '@/lib/types';

const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'THB', 'SGD', 'JPY'];

function generateJoinCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return out;
}

function CreateTripForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { ensureAuthenticated, loginWithGoogle } = useFirebase();
  const { showToast } = useToast();

  const initialOrigin = searchParams.get('origin') || '';
  const initialDestination = searchParams.get('destination') || '';

  const [tripName, setTripName] = useState(
    initialOrigin && initialDestination
      ? `${initialOrigin} to ${initialDestination} Trip`
      : ''
  );
  const [origin, setOrigin] = useState(initialOrigin);
  const [destination, setDestination] = useState(initialDestination);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [currency, setCurrency] = useState('INR');
  const [displayName, setDisplayName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [needsGoogleFallback, setNeedsGoogleFallback] = useState(false);

  React.useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      const today = todayCalendarDay();
      setStartDate((prev) => prev || today);
      setEndDate((prev) => prev || today);
    });
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handleSubmit = async (e: React.FormEvent, useGoogle = false) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmedName = tripName.trim();
    const trimmedOrigin = origin.trim();
    const trimmedDest = destination.trim();
    const trimmedMember = displayName.trim();

    if (!trimmedName || !trimmedOrigin || !trimmedDest || !trimmedMember) {
      setErrorMsg('Please fill in trip name, origin, destination, and your display name.');
      return;
    }
    if (endDate < startDate) {
      setErrorMsg('End date cannot be earlier than start date.');
      return;
    }

    setSubmitting(true);
    setNeedsGoogleFallback(false);

    try {
      const authedUser = useGoogle
        ? await loginWithGoogle()
        : await ensureAuthenticated();
      const uid = authedUser.uid;
      const tripRef = doc(db, 'trips', `trip_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`);
      const tripId = tripRef.id;
      const joinCode = generateJoinCode();

      const batch = writeBatch(db);

      batch.set(tripRef, {
        name: trimmedName.slice(0, 100),
        origin: trimmedOrigin.slice(0, 100),
        destination: trimmedDest.slice(0, 100),
        startDate,
        endDate,
        currency,
        joinCode,
        status: 'open',
        createdBy: uid,
        createdAt: serverTimestamp(),
      });

      batch.set(doc(db, 'tripCodes', joinCode), {
        tripId,
        name: trimmedName.slice(0, 100),
        origin: trimmedOrigin.slice(0, 100),
        destination: trimmedDest.slice(0, 100),
        startDate,
        endDate,
        currency,
        joinCode,
        createdBy: uid,
        createdAt: serverTimestamp(),
      });

      batch.set(doc(db, 'trips', tripId, 'members', uid), {
        name: trimmedMember.slice(0, 80),
        role: 'admin',
        joinedAt: new Date().toISOString().slice(0, 16),
        leftAt: null,
        uid,
      });

      batch.set(doc(db, 'trips', tripId, 'stops', 'stop_origin'), {
        name: trimmedOrigin.slice(0, 120),
        order: 1,
        arrival: `${startDate}T08:00`,
        departure: `${startDate}T09:00`,
        stayMinutes: 60,
        notes: 'Trip starting point.',
        modeToNext: 'car',
      });

      batch.set(doc(db, 'trips', tripId, 'stops', 'stop_destination'), {
        name: trimmedDest.slice(0, 120),
        order: 2,
        arrival: `${endDate}T12:00`,
        departure: `${endDate}T18:00`,
        stayMinutes: 360,
        notes: 'Final destination.',
        modeToNext: null,
      });

      batch.set(doc(db, 'trips', tripId, 'activity', `act_${Date.now()}`), {
        actorName: trimmedMember.slice(0, 80),
        action: `created ${trimmedName.slice(0, 80)} (${trimmedOrigin} → ${trimmedDest})`,
        type: 'trip',
        createdBy: uid,
        createdAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `trips/${tripId}`);
      }

      const localEntry: LocalTripMembership = {
        tripId,
        joinCode,
        tripName: trimmedName,
        origin: trimmedOrigin,
        destination: trimmedDest,
        startDate,
        endDate,
        currency,
        memberId: uid,
        memberName: trimmedMember,
        role: 'admin',
        lastVisitedAt: Date.now(),
      };
      saveTripMembership(localEntry);

      showToast(`Trip created! Share code ${joinCode} with your group.`, 'success');
      router.push(`/trip/${tripId}/route`);
    } catch (err) {
      if (err instanceof AnonymousAuthDisabledError) {
        setNeedsGoogleFallback(true);
        setErrorMsg(
          'Anonymous sign-in is disabled in Firebase Console. Click "Create with Google" below or enable Anonymous Auth.'
        );
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to create trip.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F5F0] dark:bg-[#0D1510]">
      <TopNav />

      <main className="flex-1 relative overflow-hidden">
        <div className="relative min-h-[calc(100vh-4rem)] flex items-center py-10 px-4 sm:px-6 lg:px-8">
          <Image
            src="/images/login-scenic-overlook.jpg"
            alt="Scenic mountain overlook backdrop"
            fill
            sizes="100vw"
            referrerPolicy="no-referrer"
            className="object-cover object-center opacity-35 dark:opacity-20"
          />
          <SkyAtmosphere variant="login" />

          <div className="relative z-10 max-w-2xl mx-auto w-full rounded-2xl bg-white/95 dark:bg-[#15221B]/95 backdrop-blur-md border border-[#E3E2DA] dark:border-[#24362C] p-6 sm:p-8 shadow-sm space-y-6">
            <div className="flex items-center justify-between gap-4">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4A5A50] dark:text-[#9AA89F] hover:text-[#1A241E] dark:hover:text-white"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Home
              </Link>
              <span className="text-xs font-medium text-[#3A5A45] dark:text-[#84B896]">
                Admin Setup
              </span>
            </div>

            <div className="space-y-1.5">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1A241E] dark:text-[#F4F7F5]">
                Plan a New{' '}
                <span className="font-editorial italic font-medium text-[#2A523A] dark:text-[#86C79F]">
                  Group Expedition
                </span>
              </h1>
              <p className="text-sm text-[#5C665E] dark:text-[#9AA89F]">
                We&apos;ll generate a 6-character join code and shareable link so your group can add stops and log expenses together.
              </p>
            </div>

            <form suppressHydrationWarning onSubmit={(e) => handleSubmit(e, false)} className="space-y-4">
              <div>
                <label
                  htmlFor="trip-name"
                  className="block text-xs font-semibold text-[#34453B] dark:text-[#B8C7BE] mb-1.5"
                >
                  Trip Name
                </label>
                <div className="relative">
                  <Compass className="w-4 h-4 text-[#6B7870] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="trip-name"
                    type="text"
                    suppressHydrationWarning
                    required
                    maxLength={100}
                    value={tripName}
                    onChange={(e) => setTripName(e.target.value)}
                    placeholder="e.g. Rajasthan Winter Circuit"
                    className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl bg-[#F8F7F3] dark:bg-[#0E1712] border border-[#D8D6CD] dark:border-[#2C4035] text-sm text-[#1A241E] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1F3D2B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="trip-origin"
                    className="block text-xs font-semibold text-[#34453B] dark:text-[#B8C7BE] mb-1.5"
                  >
                    Origin City
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-[#6B7870] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="trip-origin"
                      type="text"
                      suppressHydrationWarning
                      required
                      maxLength={100}
                      value={origin}
                      onChange={(e) => setOrigin(e.target.value)}
                      placeholder="e.g. Delhi"
                      className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl bg-[#F8F7F3] dark:bg-[#0E1712] border border-[#D8D6CD] dark:border-[#2C4035] text-sm text-[#1A241E] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1F3D2B]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="trip-destination"
                    className="block text-xs font-semibold text-[#34453B] dark:text-[#B8C7BE] mb-1.5"
                  >
                    Final Destination
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-[#6B7870] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="trip-destination"
                      type="text"
                      suppressHydrationWarning
                      required
                      maxLength={100}
                      value={destination}
                      onChange={(e) => setDestination(e.target.value)}
                      placeholder="e.g. Udaipur"
                      className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl bg-[#F8F7F3] dark:bg-[#0E1712] border border-[#D8D6CD] dark:border-[#2C4035] text-sm text-[#1A241E] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1F3D2B]"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label
                    htmlFor="trip-start"
                    className="block text-xs font-semibold text-[#34453B] dark:text-[#B8C7BE] mb-1.5"
                  >
                    Start Date
                  </label>
                  <div className="relative">
                    <Calendar className="w-4 h-4 text-[#6B7870] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="trip-start"
                      type="date"
                      suppressHydrationWarning
                      required
                      value={startDate}
                      onChange={(e) => {
                        setStartDate(e.target.value);
                        if (endDate < e.target.value) setEndDate(e.target.value);
                      }}
                      className="w-full min-h-[44px] pl-10 pr-3 py-2.5 rounded-xl bg-[#F8F7F3] dark:bg-[#0E1712] border border-[#D8D6CD] dark:border-[#2C4035] text-sm font-tabular text-[#1A241E] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1F3D2B]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="trip-end"
                    className="block text-xs font-semibold text-[#34453B] dark:text-[#B8C7BE] mb-1.5"
                  >
                    End Date
                  </label>
                  <div className="relative">
                    <Calendar className="w-4 h-4 text-[#6B7870] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="trip-end"
                      type="date"
                      suppressHydrationWarning
                      required
                      min={startDate}
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full min-h-[44px] pl-10 pr-3 py-2.5 rounded-xl bg-[#F8F7F3] dark:bg-[#0E1712] border border-[#D8D6CD] dark:border-[#2C4035] text-sm font-tabular text-[#1A241E] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1F3D2B]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="trip-currency"
                    className="block text-xs font-semibold text-[#34453B] dark:text-[#B8C7BE] mb-1.5"
                  >
                    Base Currency
                  </label>
                  <select
                    id="trip-currency"
                    suppressHydrationWarning
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#F8F7F3] dark:bg-[#0E1712] border border-[#D8D6CD] dark:border-[#2C4035] text-sm font-semibold text-[#1A241E] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1F3D2B]"
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="creator-name"
                  className="block text-xs font-semibold text-[#34453B] dark:text-[#B8C7BE] mb-1.5"
                >
                  Your Display Name (Trip Admin)
                </label>
                <div className="relative">
                  <UserCheck className="w-4 h-4 text-[#6B7870] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="creator-name"
                    type="text"
                    suppressHydrationWarning
                    required
                    maxLength={80}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Aman"
                    className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl bg-[#F8F7F3] dark:bg-[#0E1712] border border-[#D8D6CD] dark:border-[#2C4035] text-sm text-[#1A241E] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1F3D2B]"
                  />
                </div>
              </div>

              {errorMsg && (
                <p
                  role="alert"
                  className="text-xs font-medium text-[#DC2626] dark:text-rose-400 bg-[#FEF2F2] dark:bg-[#2A1215] border border-[#FECACA] dark:border-[#7F1D1D] rounded-xl px-3.5 py-2.5"
                >
                  {errorMsg}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                {needsGoogleFallback && (
                  <button
                    type="button"
                    suppressHydrationWarning
                    disabled={submitting}
                    onClick={(e) => handleSubmit(e, true)}
                    className="inline-flex items-center gap-2 px-5 py-3 min-h-[44px] rounded-full bg-white dark:bg-[#1D2D24] border border-[#1F3D2B] text-[#1F3D2B] dark:text-[#86C79F] text-sm font-semibold hover:bg-[#F6F5F0] cursor-pointer"
                  >
                    <span>Create with Google</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}

                <button
                  type="submit"
                  suppressHydrationWarning
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-6 py-3 min-h-[48px] rounded-full bg-[#1F3D2B] hover:bg-[#162E20] dark:bg-[#2F6846] dark:hover:bg-[#255438] text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
                >
                  <span>{submitting ? 'Creating Trip...' : 'Create Trip & Get Join Code'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function CreateTripPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F6F5F0] dark:bg-[#0D1510]" />}>
      <CreateTripForm />
    </Suspense>
  );
}
