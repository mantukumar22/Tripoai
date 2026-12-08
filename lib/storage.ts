import type { LocalTripMembership } from './types';

const TRIPS_KEY = 'tripsplit_my_trips_v1';
const THEME_KEY = 'tripsplit_theme_v1';

export function getSavedTrips(): LocalTripMembership[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(TRIPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as LocalTripMembership[];
    if (!Array.isArray(parsed)) return [];
    return parsed.sort((a, b) => b.lastVisitedAt - a.lastVisitedAt);
  } catch {
    return [];
  }
}

export function saveTripMembership(entry: LocalTripMembership): LocalTripMembership[] {
  if (typeof window === 'undefined') return [];
  const existing = getSavedTrips().filter((t) => t.tripId !== entry.tripId);
  const updated = [entry, ...existing].slice(0, 20);
  try {
    window.localStorage.setItem(TRIPS_KEY, JSON.stringify(updated));
  } catch {
    // ignore storage quota errors
  }
  return updated;
}

export function removeSavedTrip(tripId: string): LocalTripMembership[] {
  if (typeof window === 'undefined') return [];
  const updated = getSavedTrips().filter((t) => t.tripId !== tripId);
  try {
    window.localStorage.setItem(TRIPS_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
  return updated;
}

export function getSavedTheme(): 'light' | 'dark' | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem(THEME_KEY);
    return val === 'dark' || val === 'light' ? val : null;
  } catch {
    return null;
  }
}

export function setSavedTheme(theme: 'light' | 'dark'): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    // ignore
  }
}
