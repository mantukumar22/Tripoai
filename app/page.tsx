'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Compass,
  GitBranch,
  MapPin,
  Scale,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { TopNav } from '@/components/TopNav';
import { SkyAtmosphere } from '@/components/SkyAtmosphere';
import { useFirebase } from '@/components/FirebaseProvider';
import { useToast } from '@/components/ToastProvider';
import { AnonymousAuthDisabledError } from '@/lib/firebase';
import { formatDateRange } from '@/lib/dates';
import { seedDemoRajasthanTrip } from '@/lib/seed';
import { getSavedTrips, removeSavedTrip } from '@/lib/storage';
import type { LocalTripMembership } from '@/lib/types';

const FEATURED_CIRCUITS = [
  {
    title: 'Jaipur & Amber Ridge',
    region: 'Rajasthan, India',
    subtitle: 'Palace forts, morning bazaar walks, heritage stays',
    image: '/images/dest-jaipur-palace.jpg',
    origin: 'Delhi',
    destination: 'Jaipur',
  },
  {
    title: 'Pushkar Sacred Valley',
    region: 'Aravalli Hills, India',
    subtitle: 'Lakeside ghats, scooter trails, rooftop dinners',
    image: '/images/dest-pushkar-valley.jpg',
    origin: 'Jaipur',
    destination: 'Pushkar',
  },
  {
    title: 'Udaipur Lake Circuit',
    region: 'Mewar, India',
    subtitle: 'Golden-hour boat crossings and courtyard feasts',
    image: '/images/dest-udaipur-lake.jpg',
    origin: 'Pushkar',
    destination: 'Udaipur',
  },
];

export default function HomePage() {
  const router = useRouter();
  const { ensureAuthenticated, loginWithGoogle } = useFirebase();
  const { showToast } = useToast();

  const [savedTrips, setSavedTrips] = useState<LocalTripMembership[]>([]);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [seedingDemo, setSeedingDemo] = useState(false);
  const [showGoogleFallback, setShowGoogleFallback] = useState(false);

  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      setSavedTrips(getSavedTrips());
    });
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCodeInput.trim().toUpperCase();
    if (!cleaned) {
      router.push('/join');
      return;
    }
    router.push(`/join/${cleaned}`);
  };

  const handleTryDemo = async (useGoogle = false) => {
    setSeedingDemo(true);
    setShowGoogleFallback(false);
    try {
      const authedUser = useGoogle
        ? await loginWithGoogle()
        : await ensureAuthenticated();
      const membership = await seedDemoRajasthanTrip(authedUser.uid);
      setSavedTrips(getSavedTrips());
      showToast('Rajasthan Heritage Circuit demo is ready!', 'success');
      router.push(`/trip/${membership.tripId}/route`);
    } catch (err) {
      if (err instanceof AnonymousAuthDisabledError) {
        setShowGoogleFallback(true);
        showToast(
          'Anonymous sign-in is disabled in Firebase Console. Click "Continue with Google" to launch the demo.',
          'info'
        );
      } else {
        const msg = err instanceof Error ? err.message : 'Could not launch demo trip.';
        showToast(msg, 'error');
      }
    } finally {
      setSeedingDemo(false);
    }
  };

  const handleRemoveSaved = (tripId: string) => {
    setSavedTrips(removeSavedTrip(tripId));
    showToast('Removed trip shortcut from this device.', 'info');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F5F0] dark:bg-[#0D1510]">
      <TopNav />

      <main className="flex-1">
        {/* HERO SECTION — TerraGo Misty Lake Aesthetic + Moving Clouds & Soaring Birds */}
        <section className="relative overflow-hidden border-b border-[#E3E2DA] dark:border-[#223228]">
          <div className="relative min-h-[560px] lg:min-h-[640px] flex items-center">
            <Image
              src="/images/hero-mountain-lake.jpg"
              alt="Traveler overlooking misty emerald mountains and tranquil lake"
              fill
              priority
              sizes="100vw"
              referrerPolicy="no-referrer"
              className="object-cover object-center"
            />
            {/* Measured gradient scrim for WCAG AA contrast on left copy */}
            <div className="absolute inset-0 bg-gradient-to-r from-[#F6F5F0]/95 via-[#F6F5F0]/82 to-[#F6F5F0]/15 dark:from-[#0D1510]/94 dark:via-[#0D1510]/80 dark:to-[#0D1510]/20 z-[1]" />

            {/* Animated Clouds & Flying Birds in the Sky */}
            <SkyAtmosphere variant="hero" />

            <div className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-14 lg:py-20">
              <div className="max-w-xl space-y-6">
                <p className="text-xs font-semibold tracking-[0.18em] uppercase text-[#3A5A45] dark:text-[#84B896]">
                  Explore · Split Fairly · Travel Together
                </p>

                <h1 className="text-4xl sm:text-5xl lg:text-[56px] font-bold leading-[1.08] tracking-tight text-[#14231A] dark:text-[#F4F7F5] [text-wrap:balance]">
                  Shared Journeys{' '}
                  <span className="font-editorial italic font-medium text-[#2A523A] dark:text-[#86C79F] block sm:inline">
                    for Effortless
                  </span>{' '}
                  Settlements
                </h1>

                <p className="text-base sm:text-lg text-[#3D4C43] dark:text-[#B8C7BE] leading-relaxed max-w-lg">
                  Map multi-stop routes with per-leg travel modes, welcome friends joining mid-trip
                  fairly, and settle every shared expense with minimum transfers.
                </p>

                {/* Primary CTA & Demo Launcher */}
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link
                    href="/create"
                    className="inline-flex items-center gap-2.5 px-6 py-3.5 min-h-[48px] rounded-full bg-[#1F3D2B] hover:bg-[#152B1E] dark:bg-[#2F6846] dark:hover:bg-[#255438] text-white text-sm font-semibold shadow-sm transition-colors whitespace-nowrap"
                  >
                    <span>Plan Your Trip</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>

                  <button
                    type="button"
                    suppressHydrationWarning
                    disabled={seedingDemo}
                    onClick={() => handleTryDemo(false)}
                    className="inline-flex items-center gap-2 px-5 py-3.5 min-h-[48px] rounded-full bg-white/90 hover:bg-white dark:bg-[#17261E]/90 dark:hover:bg-[#1E3127] text-[#1A241E] dark:text-[#EDF2EE] border border-[#D4D2C7] dark:border-[#2C4035] text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
                  >
                    <Sparkles className="w-4 h-4 text-[#2F6846] dark:text-[#7AC496]" />
                    <span>{seedingDemo ? 'Preparing Rajasthan Demo...' : 'Try Demo (Rajasthan Trip)'}</span>
                  </button>
                </div>

                {showGoogleFallback && (
                  <div className="rounded-2xl bg-white/95 dark:bg-[#15221B]/95 border border-[#D4D2C7] dark:border-[#2C4035] p-4 space-y-2.5 shadow-sm">
                    <p className="text-xs text-[#3D4C43] dark:text-[#B8C7BE]">
                      Anonymous guest auth is not yet enabled in Firebase Console. Sign in with Google
                      to launch the Rajasthan demo immediately:
                    </p>
                    <button
                      type="button"
                      suppressHydrationWarning
                      onClick={() => handleTryDemo(true)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#1F3D2B] text-white text-xs font-semibold hover:bg-[#162E20] cursor-pointer"
                    >
                      Continue with Google
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {/* Quick Join Code Input */}
                <form
                  suppressHydrationWarning
                  onSubmit={handleJoinSubmit}
                  className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-2 max-w-md"
                >
                  <label htmlFor="home-join-code" className="sr-only">
                    Enter 6-character trip join code
                  </label>
                  <input
                    id="home-join-code"
                    type="text"
                    suppressHydrationWarning
                    maxLength={6}
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                    placeholder="Have a 6-char code? e.g. RAJ420"
                    className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-white/95 dark:bg-[#15221B]/95 border border-[#D4D2C7] dark:border-[#2C4035] text-sm font-tabular tracking-wider uppercase text-[#1A241E] dark:text-white placeholder:normal-case placeholder:tracking-normal placeholder:font-sans placeholder:text-[#6B7870] focus:outline-none focus:ring-2 focus:ring-[#1F3D2B]"
                  />
                  <button
                    type="submit"
                    suppressHydrationWarning
                    className="px-5 py-2.5 min-h-[44px] rounded-xl bg-[#EAE8DF] hover:bg-[#DFDDD2] dark:bg-[#1F3227] dark:hover:bg-[#273E31] text-[#1A241E] dark:text-[#EDF2EE] text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Join Trip
                  </button>
                </form>

                {/* Subtle hero footer highlights matching reference */}
                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-3 text-xs font-medium text-[#34453B] dark:text-[#9BB0A3]">
                  <span className="inline-flex items-center gap-1.5">
                    <GitBranch className="w-3.5 h-3.5 text-[#1F3D2B] dark:text-[#7AC496]" />
                    Multi-Stop Timelines
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[#1F3D2B] dark:text-[#7AC496]" />
                    Mid-Trip Joiner Fairness
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Scale className="w-3.5 h-3.5 text-[#1F3D2B] dark:text-[#7AC496]" />
                    Minimum Transfers
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* MY TRIPS (Persisted locally for quick return) */}
        <section id="my-trips" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1A241E] dark:text-[#F4F7F5]">
                My Trips
              </h2>
              <p className="text-sm text-[#5C665E] dark:text-[#9AA89F] mt-1">
                Resume collaborative routes and live balances saved on this browser.
              </p>
            </div>
            <Link
              href="/create"
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-full border border-[#D4D2C7] dark:border-[#2C4035] text-sm font-medium text-[#1A241E] dark:text-[#EDF2EE] hover:bg-white dark:hover:bg-[#15221B] transition-colors self-start sm:self-auto whitespace-nowrap"
            >
              <span>Create New Trip</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {savedTrips.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#15221B] border border-[#E3E2DA] dark:border-[#24362C] p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              <div className="space-y-1.5">
                <h3 className="text-base font-semibold text-[#1A241E] dark:text-[#EDF2EE]">
                  No saved trips yet
                </h3>
                <p className="text-sm text-[#5C665E] dark:text-[#9AA89F] max-w-xl">
                  Start a custom multi-stop itinerary, enter a friend&apos;s 6-character join code,
                  or launch the pre-filled Rajasthan Trip to explore late-joiner splitting right away.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  type="button"
                  suppressHydrationWarning
                  disabled={seedingDemo}
                  onClick={() => handleTryDemo(false)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-full bg-[#1F3D2B] text-white text-sm font-semibold hover:bg-[#162E20] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{seedingDemo ? 'Creating...' : 'Try Rajasthan Demo'}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {savedTrips.map((t) => (
                <div
                  key={t.tripId}
                  className="rounded-2xl bg-white dark:bg-[#15221B] border border-[#E3E2DA] dark:border-[#24362C] p-5 flex flex-col justify-between gap-4 hover:border-[#B6C4B9] dark:hover:border-[#3A5A46] transition-colors"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="text-base font-semibold text-[#1A241E] dark:text-[#EDF2EE] leading-snug">
                        {t.tripName}
                      </h3>
                      <span className="font-tabular text-xs font-semibold text-[#3A5A45] dark:text-[#84B896] shrink-0">
                        {t.joinCode}
                      </span>
                    </div>
                    <p className="text-sm text-[#4A5A50] dark:text-[#A3B5AA]">
                      {t.origin} → {t.destination}
                    </p>
                    <p className="text-xs text-[#6B7870] dark:text-[#86978D]">
                      {formatDateRange(t.startDate, t.endDate)} · {t.currency} · Joined as{' '}
                      {t.memberName} ({t.role})
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-[#F0EFE9] dark:border-[#203027]">
                    <button
                      type="button"
                      suppressHydrationWarning
                      onClick={() => handleRemoveSaved(t.tripId)}
                      aria-label={`Remove ${t.tripName} from My Trips`}
                      className="p-2 min-w-[40px] min-h-[40px] rounded-lg text-[#7A867E] hover:text-[#DC2626] hover:bg-[#FEF2F2] dark:hover:bg-[#2A1215] transition-colors flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <Link
                      href={`/trip/${t.tripId}/route`}
                      className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-full bg-[#1F3D2B] text-white text-xs font-semibold hover:bg-[#162E20] dark:bg-[#2F6846] dark:hover:bg-[#255438] transition-colors whitespace-nowrap"
                    >
                      <span>Open Workspace</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* FEATURED DESTINATIONS — Matching TerraGo Card Grid */}
        <section
          id="featured-circuits"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1A241E] dark:text-[#F4F7F5]">
                Inspiring Group Routes
              </h2>
              <p className="text-sm text-[#5C665E] dark:text-[#9AA89F] mt-1">
                Launch a curated leg template or start your own custom itinerary in seconds.
              </p>
            </div>
            <Link
              href="/create"
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-full border border-[#D4D2C7] dark:border-[#2C4035] text-xs font-semibold text-[#1A241E] dark:text-[#EDF2EE] hover:bg-white dark:hover:bg-[#15221B] transition-colors self-start sm:self-auto whitespace-nowrap"
            >
              <span>Custom Route</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {FEATURED_CIRCUITS.map((dest) => (
              <Link
                key={dest.title}
                href={`/create?origin=${encodeURIComponent(dest.origin)}&destination=${encodeURIComponent(dest.destination)}`}
                className="group rounded-2xl bg-white dark:bg-[#15221B] border border-[#E3E2DA] dark:border-[#24362C] overflow-hidden hover:border-[#B6C4B9] dark:hover:border-[#3A5A46] transition-colors flex flex-col"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#DCE4DE] dark:bg-[#1D2D24]">
                  <Image
                    src={dest.image}
                    alt={dest.title}
                    fill
                    sizes="(max-width: 768px) 100vw, 33vw"
                    referrerPolicy="no-referrer"
                    className="object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                </div>
                <div className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-sm font-semibold text-[#1A241E] dark:text-[#EDF2EE]">
                      <MapPin className="w-3.5 h-3.5 text-[#1F3D2B] dark:text-[#7AC496] shrink-0" />
                      <span className="truncate">{dest.title}</span>
                    </div>
                    <p className="text-xs text-[#5C665E] dark:text-[#9AA89F] mt-0.5 truncate">
                      {dest.region} · {dest.subtitle}
                    </p>
                  </div>
                  <span className="w-9 h-9 rounded-full bg-[#1F3D2B] text-white flex items-center justify-center shrink-0 group-hover:bg-[#152B1E] dark:bg-[#2F6846] transition-colors">
                    <ArrowRight className="w-4 h-4" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* FOREST PANORAMIC IMPACT BAND — Matching TerraGo "Travel That Makes a Difference" */}
        <section
          id="how-it-works"
          className="relative my-8 overflow-hidden bg-[#1D3526] text-white"
        >
          <div className="absolute inset-0 opacity-25">
            <Image
              src="/images/forest-impact-panorama.jpg"
              alt="Misty pine forest and layered mountain ridges panorama"
              fill
              sizes="100vw"
              referrerPolicy="no-referrer"
              className="object-cover object-center"
            />
          </div>
          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-16 text-center space-y-10">
            <div className="max-w-2xl mx-auto space-y-2">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
                Engineered for Fair Group Math
              </h2>
              <p className="text-sm sm:text-base text-white/80">
                Deterministic integer paise arithmetic, calendar-day joiner eligibility, and minimum-cash-flow settlement.
              </p>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 max-w-5xl mx-auto">
              <div className="space-y-1">
                <p className="font-tabular text-3xl sm:text-4xl font-bold">1 Paise</p>
                <p className="text-xs text-white/75">Exact integer minor-unit rounding</p>
              </div>
              <div className="space-y-1">
                <p className="font-tabular text-3xl sm:text-4xl font-bold">Day-Exact</p>
                <p className="text-xs text-white/75">Late-joiner & early-leaver filtering</p>
              </div>
              <div className="space-y-1">
                <p className="font-tabular text-3xl sm:text-4xl font-bold">6 Modes</p>
                <p className="text-xs text-white/75">Train, cab, bus, flight, bike & walk</p>
              </div>
              <div className="space-y-1">
                <p className="font-tabular text-3xl sm:text-4xl font-bold">Min-Flow</p>
                <p className="text-xs text-white/75">Circular-debt clearing transfers</p>
              </div>
            </div>
          </div>
        </section>

        {/* BOTTOM SCENIC OVERLOOK CTA — Matching TerraGo Bottom Banner */}
        <section className="relative overflow-hidden border-t border-[#E3E2DA] dark:border-[#223228]">
          <div className="relative min-h-[360px] flex items-center">
            <Image
              src="/images/login-scenic-overlook.jpg"
              alt="Traveler seated on mountain ridge overlooking winding valley river"
              fill
              sizes="100vw"
              referrerPolicy="no-referrer"
              className="object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#F6F5F0]/95 via-[#F6F5F0]/80 to-transparent dark:from-[#0D1510]/94 dark:via-[#0D1510]/78 dark:to-transparent z-[1]" />
            <SkyAtmosphere variant="banner" />

            <div className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-14">
              <div className="max-w-md space-y-5">
                <p className="text-xs font-semibold tracking-[0.18em] uppercase text-[#3A5A45] dark:text-[#84B896]">
                  Collaborate in Real Time
                </p>
                <h2 className="text-3xl sm:text-4xl font-bold leading-tight text-[#14231A] dark:text-[#F4F7F5] [text-wrap:balance]">
                  Ready to Travel{' '}
                  <span className="font-editorial italic font-medium text-[#2A523A] dark:text-[#86C79F]">
                    Without Spreadsheets?
                  </span>
                </h2>
                <p className="text-sm text-[#3D4C43] dark:text-[#B8C7BE] leading-relaxed">
                  Create a trip in 30 seconds and invite your companions with one shareable 6-character code.
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <Link
                    href="/create"
                    className="inline-flex items-center gap-2 px-6 py-3 min-h-[44px] rounded-full bg-[#1F3D2B] hover:bg-[#152B1E] dark:bg-[#2F6846] text-white text-sm font-semibold transition-colors"
                  >
                    <span>Plan Your Trip</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <Link
                    href="/join"
                    className="inline-flex items-center gap-2 px-5 py-3 min-h-[44px] rounded-full bg-white/90 hover:bg-white dark:bg-[#15221B] text-[#1A241E] dark:text-[#EDF2EE] border border-[#D4D2C7] dark:border-[#2C4035] text-sm font-semibold transition-colors"
                  >
                    <span>Join With Code</span>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E3E2DA] dark:border-[#223228] bg-[#F6F5F0] dark:bg-[#0D1510]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#5C665E] dark:text-[#86978D]">
          <div className="flex items-center gap-2 font-medium text-[#1A241E] dark:text-[#EDF2EE]">
            <Compass className="w-4 h-4 text-[#1F3D2B] dark:text-[#7AC496]" />
            <span>TripSplit — Collaborative Multi-Stop Route &amp; Expense Planner</span>
          </div>
          <div className="flex items-center gap-5">
            <Link href="/create" className="hover:underline">
              Create Trip
            </Link>
            <Link href="/join" className="hover:underline">
              Join Trip
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
