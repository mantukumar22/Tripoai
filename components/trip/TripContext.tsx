'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import { useFirebase } from '@/components/FirebaseProvider';
import {
  AnonymousAuthDisabledError,
  db,
  handleFirestoreError,
  OperationType,
  timestampToMs,
} from '@/lib/firebase';
import { computeAnalytics, computeBalances, simplifyDebts } from '@/lib/money';
import { saveTripMembership } from '@/lib/storage';
import type {
  ActivityItem,
  MemberBalance,
  SettlementTransaction,
  Trip,
  TripAnalytics,
  TripExpense,
  TripMember,
  TripStop,
} from '@/lib/types';

interface TripContextValue {
  tripId: string;
  trip: Trip | null;
  members: TripMember[];
  stops: TripStop[];
  expenses: TripExpense[];
  activity: ActivityItem[];
  loading: boolean;
  accessError: 'none' | 'unauthenticated' | 'anonymous_disabled' | 'not_member' | 'not_found';
  currentMember: TripMember | null;
  isAdmin: boolean;
  balances: MemberBalance[];
  settlements: SettlementTransaction[];
  analytics: TripAnalytics;
  memberMap: Record<string, TripMember>;
  retryAuthWithGoogle: () => Promise<void>;
}

const emptyAnalytics: TripAnalytics = {
  totalMinor: 0,
  perPersonPaid: {},
  perPersonConsumed: {},
  perCategory: [],
  perDay: [],
};

const TripContext = createContext<TripContextValue>({
  tripId: '',
  trip: null,
  members: [],
  stops: [],
  expenses: [],
  activity: [],
  loading: true,
  accessError: 'none',
  currentMember: null,
  isAdmin: false,
  balances: [],
  settlements: [],
  analytics: emptyAnalytics,
  memberMap: {},
  retryAuthWithGoogle: async () => {},
});

export function TripProvider({
  tripId,
  children,
}: {
  tripId: string;
  children: React.ReactNode;
}) {
  const { user, authReady, ensureAuthenticated, loginWithGoogle } = useFirebase();

  const [trip, setTrip] = useState<Trip | null>(null);
  const [members, setMembers] = useState<TripMember[]>([]);
  const [stops, setStops] = useState<TripStop[]>([]);
  const [expenses, setExpenses] = useState<TripExpense[]>([]);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [loadedTripId, setLoadedTripId] = useState<string | null>(null);
  const [accessError, setAccessError] = useState<TripContextValue['accessError']>('none');

  // Ensure user is authenticated when entering a trip workspace
  useEffect(() => {
    if (!authReady || user) return;
    let cancelled = false;
    ensureAuthenticated().catch((err) => {
      if (cancelled) return;
      if (err instanceof AnonymousAuthDisabledError) {
        setAccessError('anonymous_disabled');
      } else {
        setAccessError('unauthenticated');
      }
      setLoadedTripId(tripId);
    });
    return () => {
      cancelled = true;
    };
  }, [authReady, user, tripId, ensureAuthenticated]);

  const uid = user?.uid ?? null;

  // Real-time Firestore onSnapshot subscriptions
  useEffect(() => {
    if (!authReady || !uid || !tripId) return;

    const tripPath = `trips/${tripId}`;
    const unsubTrip = onSnapshot(
      doc(db, 'trips', tripId),
      (snap) => {
        if (!snap.exists()) {
          setTrip(null);
          setAccessError('not_found');
          setLoadedTripId(tripId);
          return;
        }
        const d = snap.data();
        setTrip({
          id: snap.id,
          name: String(d.name ?? ''),
          origin: String(d.origin ?? ''),
          destination: String(d.destination ?? ''),
          startDate: String(d.startDate ?? ''),
          endDate: String(d.endDate ?? ''),
          currency: String(d.currency ?? 'INR'),
          joinCode: String(d.joinCode ?? ''),
          status: d.status === 'closed' ? 'closed' : 'open',
          createdBy: String(d.createdBy ?? ''),
          createdAt: timestampToMs(d.createdAt),
        });
        setAccessError('none');
        setLoadedTripId(tripId);
      },
      (err) => {
        const msg = err?.message || '';
        if (msg.includes('permission') || msg.includes('Missing or insufficient')) {
          setAccessError('not_member');
          setLoadedTripId(tripId);
          return;
        }
        handleFirestoreError(err, OperationType.GET, tripPath);
      }
    );

    const membersPath = `trips/${tripId}/members`;
    const unsubMembers = onSnapshot(
      query(collection(db, 'trips', tripId, 'members'), limit(100)),
      (snap) => {
        const list: TripMember[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name ?? 'Traveler'),
            role: data.role === 'admin' ? 'admin' : 'member',
            joinedAt: String(data.joinedAt ?? ''),
            leftAt: data.leftAt ? String(data.leftAt) : null,
            uid: String(data.uid ?? d.id),
          };
        });
        list.sort((a, b) => a.joinedAt.localeCompare(b.joinedAt) || a.name.localeCompare(b.name));
        setMembers(list);
      },
      (err) => {
        const msg = err?.message || '';
        if (msg.includes('permission') || msg.includes('Missing or insufficient')) {
          return;
        }
        handleFirestoreError(err, OperationType.LIST, membersPath);
      }
    );

    const stopsPath = `trips/${tripId}/stops`;
    const unsubStops = onSnapshot(
      query(collection(db, 'trips', tripId, 'stops'), orderBy('order', 'asc'), limit(100)),
      (snap) => {
        const list: TripStop[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name ?? ''),
            order: typeof data.order === 'number' ? data.order : 0,
            arrival: String(data.arrival ?? ''),
            departure: String(data.departure ?? ''),
            stayMinutes: typeof data.stayMinutes === 'number' ? data.stayMinutes : 0,
            notes: String(data.notes ?? ''),
            modeToNext: data.modeToNext ?? null,
            lat: typeof data.lat === 'number' ? data.lat : null,
            lng: typeof data.lng === 'number' ? data.lng : null,
          };
        });
        setStops(list);
      },
      (err) => {
        const msg = err?.message || '';
        if (msg.includes('permission') || msg.includes('Missing or insufficient')) {
          return;
        }
        handleFirestoreError(err, OperationType.LIST, stopsPath);
      }
    );

    const expensesPath = `trips/${tripId}/expenses`;
    const unsubExpenses = onSnapshot(
      query(
        collection(db, 'trips', tripId, 'expenses'),
        orderBy('date', 'desc'),
        limit(250)
      ),
      (snap) => {
        const list: TripExpense[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: String(data.title ?? ''),
            amountMinor: typeof data.amountMinor === 'number' ? data.amountMinor : 0,
            category: data.category ?? 'other',
            date: String(data.date ?? ''),
            paidBy: String(data.paidBy ?? ''),
            splitType: data.splitType === 'exact' ? 'exact' : 'equal',
            shares: (data.shares as Record<string, number>) ?? {},
            isFixed: Boolean(data.isFixed),
            adminOverride: Boolean(data.adminOverride),
            createdBy: String(data.createdBy ?? ''),
            createdAt: timestampToMs(data.createdAt),
          };
        });
        list.sort(
          (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt
        );
        setExpenses(list);
      },
      (err) => {
        const msg = err?.message || '';
        if (msg.includes('permission') || msg.includes('Missing or insufficient')) {
          return;
        }
        handleFirestoreError(err, OperationType.LIST, expensesPath);
      }
    );

    const activityPath = `trips/${tripId}/activity`;
    const unsubActivity = onSnapshot(
      query(
        collection(db, 'trips', tripId, 'activity'),
        orderBy('createdAt', 'desc'),
        limit(30)
      ),
      (snap) => {
        const list: ActivityItem[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            actorName: String(data.actorName ?? 'Member'),
            action: String(data.action ?? ''),
            type: data.type ?? 'trip',
            createdBy: String(data.createdBy ?? ''),
            createdAt: timestampToMs(data.createdAt),
          };
        });
        setActivity(list);
      },
      (err) => {
        const msg = err?.message || '';
        if (msg.includes('permission') || msg.includes('Missing or insufficient')) {
          return;
        }
        handleFirestoreError(err, OperationType.LIST, activityPath);
      }
    );

    return () => {
      unsubTrip();
      unsubMembers();
      unsubStops();
      unsubExpenses();
      unsubActivity();
    };
  }, [authReady, uid, tripId]);

  const currentMember = useMemo(() => {
    if (!uid) return null;
    return members.find((m) => m.uid === uid || m.id === uid) ?? null;
  }, [members, uid]);

  const isAdmin = useMemo(() => {
    if (!uid) return false;
    return currentMember?.role === 'admin' || trip?.createdBy === uid;
  }, [currentMember, trip?.createdBy, uid]);

  useEffect(() => {
    if (!trip || !currentMember) return;
    saveTripMembership({
      tripId: trip.id,
      joinCode: trip.joinCode,
      tripName: trip.name,
      origin: trip.origin,
      destination: trip.destination,
      startDate: trip.startDate,
      endDate: trip.endDate,
      currency: trip.currency,
      memberId: currentMember.id,
      memberName: currentMember.name,
      role: currentMember.role,
      lastVisitedAt: Date.now(),
    });
  }, [trip, currentMember]);

  const memberMap = useMemo(() => {
    const map: Record<string, TripMember> = {};
    for (const m of members) {
      map[m.id] = m;
    }
    return map;
  }, [members]);

  const balances = useMemo(() => computeBalances(expenses, members), [expenses, members]);
  const settlements = useMemo(() => simplifyDebts(balances), [balances]);
  const analytics = useMemo(() => computeAnalytics(expenses, members), [expenses, members]);

  const retryAuthWithGoogle = useCallback(async () => {
    await loginWithGoogle();
    setAccessError('none');
  }, [loginWithGoogle]);

  const loading = !authReady || (loadedTripId !== tripId && accessError === 'none');
  const effectiveAccessError =
    user && (accessError === 'anonymous_disabled' || accessError === 'unauthenticated')
      ? 'none'
      : accessError;

  return (
    <TripContext.Provider
      value={{
        tripId,
        trip,
        members,
        stops,
        expenses,
        activity,
        loading,
        accessError: effectiveAccessError,
        currentMember,
        isAdmin,
        balances,
        settlements,
        analytics,
        memberMap,
        retryAuthWithGoogle,
      }}
    >
      {children}
    </TripContext.Provider>
  );
}

export function useTrip() {
  return useContext(TripContext);
}
