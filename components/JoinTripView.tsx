'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Compass,
  KeyRound,
  UserPlus,
} from 'lucide-react';
import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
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
import { formatDateRange } from '@/lib/dates';
import { saveTripMembership } from '@/lib/storage';
import type { LocalTripMembership, TripCodeLookup } from '@/lib/types';

export function JoinTripView({ initialCode = '' }: { initialCode?: string }) {
  const router = useRouter();
  const { user, ensureAuthenticated, loginWithGoogle } = useFirebase();
  const { showToast } = useToast();

  const [joinCode, setJoinCode] = useState(initialCode.toUpperCase());
  const [displayName, setDisplayName] = useState('');
  const [lookup, setLookup] = useState<TripCodeLookup | null>(null);
  const [lookupStatus, setLookupStatus] = useState<'idle' | 'loading' | 'found' | 'not_found'>('idle');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [needsGoogleFallback, setNeedsGoogleFallback] = useState(false);

  useEffect(() => {
    const cleaned = joinCode.trim().toUpperCase();
    if (cleaned.length !== 6) return;

    let cancelled = false;
    const runLookup = async () => {
      setLookupStatus('loading');
      setErrorMsg('');
      try {
        await ensureAuthenticated();
        const snap = await getDoc(doc(db, 'tripCodes', cleaned));
        if (cancelled) return;
        if (snap.exists()) {
          setLookup(snap.data() as TripCodeLookup);
          setLookupStatus('found');
        } else {
          setLookup(null);
          setLookupStatus('not_found');
        }
      } catch (err) {
        if (cancelled) return;
        if (err instanceof AnonymousAuthDisabledError) {
          setNeedsGoogleFallback(true);
          setLookupStatus('idle');
        } else {
          setLookupStatus('not_found');
        }
      }
    };

    const timer = setTimeout(() => {
      void runLookup();
    }, 50);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [joinCode, ensureAuthenticated]);

  const handleJoin = async (e: React.FormEvent, useGoogle = false) => {
    e.preventDefault();
    setErrorMsg('');
    const cleanedCode = joinCode.trim().toUpperCase();
    const trimmedName = displayName.trim();

    if (cleanedCode.length !== 6) {
      setErrorMsg('Please enter the 6-character trip join code.');
      return;
    }
    if (!trimmedName) {
      setErrorMsg('Please enter your display name so the group knows who you are.');
      return;
    }

    setSubmitting(true);
    setNeedsGoogleFallback(false);

    try {
      const authedUser = useGoogle
        ? await loginWithGoogle()
        : await ensureAuthenticated();
      const uid = authedUser.uid;

      const codeSnap = await getDoc(doc(db, 'tripCodes', cleanedCode));
      if (!codeSnap.exists()) {
        setErrorMsg(`No trip found with code "${cleanedCode}". Double-check with your trip admin.`);
        setSubmitting(false);
        return;
      }

      const codeData = codeSnap.data() as TripCodeLookup;
      const tripId = codeData.tripId;
      const memberRef = doc(db, 'trips', tripId, 'members', uid);
      const existingMemberSnap = await getDoc(memberRef);

      let finalRole: 'admin' | 'member' = 'member';
      if (existingMemberSnap.exists()) {
        finalRole = (existingMemberSnap.data().role as 'admin' | 'member') || 'member';
        showToast(`Welcome back to ${codeData.name}!`, 'success');
      } else {
        const batch = writeBatch(db);
        const nowIso = new Date().toISOString().slice(0, 16);

        batch.set(memberRef, {
          name: trimmedName.slice(0, 80),
          role: 'member',
          joinedAt: nowIso,
          leftAt: null,
          uid,
        });

        batch.set(doc(db, 'trips', tripId, 'activity', `act_join_${Date.now()}`), {
          actorName: trimmedName.slice(0, 80),
          action: 'joined the trip',
          type: 'member',
          createdBy: uid,
          createdAt: serverTimestamp(),
        });

        try {
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `trips/${tripId}/members/${uid}`);
        }
        showToast(`Joined ${codeData.name}! Your join date has been recorded.`, 'success');
      }

      const membership: LocalTripMembership = {
        tripId,
        joinCode: cleanedCode,
        tripName: codeData.name,
        origin: codeData.origin,
        destination: codeData.destination,
        startDate: codeData.startDate,
        endDate: codeData.endDate,
        currency: codeData.currency,
        memberId: uid,
        memberName: trimmedName,
        role: finalRole,
        lastVisitedAt: Date.now(),
      };
      saveTripMembership(membership);
      router.push(`/trip/${tripId}/route`);
    } catch (err) {
      if (err instanceof AnonymousAuthDisabledError) {
        setNeedsGoogleFallback(true);
        setErrorMsg(
          'Anonymous guest auth is disabled in Firebase Console. Click "Sign in with Google & Join" below.'
        );
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to join trip.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F5F0] dark:bg-[#0D1510]">
      <TopNav />

      <main className="flex-1 relative overflow-hidden flex items-center">
        <Image
          src="/images/login-scenic-overlook.jpg"
          alt="Traveler looking out over green mountain valley at dawn"
          fill
          priority
          sizes="100vw"
          referrerPolicy="no-referrer"
          className="object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#F6F5F0]/92 via-[#F6F5F0]/75 to-[#F6F5F0]/45 dark:from-[#0D1510]/94 dark:via-[#0D1510]/82 dark:to-[#0D1510]/55 z-[1]" />
        <SkyAtmosphere variant="login" />

        <div className="relative z-10 max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          <div className="lg:col-span-6 space-y-5">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3A5A45] dark:text-[#84B896] hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to TripSplit
            </Link>

            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold leading-[1.1] tracking-tight text-[#14231A] dark:text-[#F4F7F5] [text-wrap:balance]">
              Join the Journey,{' '}
              <span className="font-editorial italic font-medium text-[#2A523A] dark:text-[#86C79F]">
                Split Fairly
              </span>{' '}
              from Day One
            </h1>

            <p className="text-sm sm:text-base text-[#3D4C43] dark:text-[#B8C7BE] leading-relaxed max-w-md">
              Enter your group&apos;s 6-character code and display name. TripSplit records your exact
              join timestamp so you are never charged for expenses logged before you arrived.
            </p>

            <div className="flex items-center gap-3 text-xs font-medium text-[#34453B] dark:text-[#9BB0A3]">
              <Compass className="w-4 h-4 text-[#1F3D2B] dark:text-[#7AC496]" />
              <span>Instant Anonymous Guest Access or Google Sign-In</span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="max-w-md ml-auto w-full rounded-2xl bg-white/95 dark:bg-[#15221B]/95 backdrop-blur-md border border-[#E3E2DA] dark:border-[#24362C] p-6 sm:p-8 shadow-lg space-y-5">
              <div className="space-y-1">
                <h2 className="text-xl font-bold text-[#1A241E] dark:text-[#F4F7F5]">
                  Enter Trip Workspace
                </h2>
                <p className="text-xs text-[#5C665E] dark:text-[#9AA89F]">
                  No password required — sign in as a guest or with Google.
                </p>
              </div>

              <form suppressHydrationWarning onSubmit={(e) => handleJoin(e, false)} className="space-y-4">
                <div>
                  <label
                    htmlFor="join-code"
                    className="block text-xs font-semibold text-[#34453B] dark:text-[#B8C7BE] mb-1.5"
                  >
                    6-Character Join Code
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-[#6B7870] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="join-code"
                      type="text"
                      suppressHydrationWarning
                      required
                      maxLength={6}
                      value={joinCode}
                      onChange={(e) => {
                        const next = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
                        setJoinCode(next);
                        if (next.length !== 6) {
                          setLookup(null);
                          setLookupStatus('idle');
                        }
                      }}
                      placeholder="e.g. RAJ420"
                      className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl bg-[#F8F7F3] dark:bg-[#0E1712] border border-[#D8D6CD] dark:border-[#2C4035] text-sm font-tabular tracking-[0.2em] uppercase text-[#1A241E] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1F3D2B]"
                    />
                  </div>
                </div>

                {lookupStatus === 'loading' && (
                  <p className="text-xs text-[#5C665E] dark:text-[#9AA89F]">
                    Looking up trip details...
                  </p>
                )}

                {lookupStatus === 'found' && lookup && (
                  <div className="rounded-xl bg-[#ECFDF5] dark:bg-[#0F291E] border border-[#A7F3D0] dark:border-[#166534] p-3.5 space-y-1">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#14532D] dark:text-[#86EFAC]">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{lookup.name}</span>
                    </div>
                    <p className="text-xs text-[#166534] dark:text-[#A7F3D0]">
                      {lookup.origin} → {lookup.destination} ·{' '}
                      {formatDateRange(lookup.startDate, lookup.endDate)} · {lookup.currency}
                    </p>
                  </div>
                )}

                {lookupStatus === 'not_found' && joinCode.length === 6 && (
                  <p className="text-xs font-medium text-[#B45309] dark:text-amber-400">
                    No trip found for code {joinCode}. Check the code with your admin.
                  </p>
                )}

                <div>
                  <label
                    htmlFor="member-display-name"
                    className="block text-xs font-semibold text-[#34453B] dark:text-[#B8C7BE] mb-1.5"
                  >
                    Your Display Name
                  </label>
                  <div className="relative">
                    <UserPlus className="w-4 h-4 text-[#6B7870] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="member-display-name"
                      type="text"
                      suppressHydrationWarning
                      required
                      maxLength={80}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="e.g. Neha"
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

                <div className="space-y-2.5 pt-1">
                  <button
                    type="submit"
                    suppressHydrationWarning
                    disabled={submitting}
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[48px] rounded-full bg-[#1F3D2B] hover:bg-[#162E20] dark:bg-[#2F6846] dark:hover:bg-[#255438] text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <span>{submitting ? 'Joining Trip...' : 'Join Trip Now'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  {(needsGoogleFallback || !user) && (
                    <button
                      type="button"
                      suppressHydrationWarning
                      disabled={submitting}
                      onClick={(e) => handleJoin(e, true)}
                      className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-full bg-[#F8F7F3] hover:bg-[#ECEAE2] dark:bg-[#1D2D24] dark:hover:bg-[#24382D] border border-[#D8D6CD] dark:border-[#2C4035] text-[#1A241E] dark:text-[#EDF2EE] text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <span>Sign in with Google &amp; Join</span>
                    </button>
                  )}
                </div>
              </form>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
