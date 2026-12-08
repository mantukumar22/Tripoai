'use client';

import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { splitEqual } from './money';
import { saveTripMembership } from './storage';
import type { LocalTripMembership } from './types';

function generateCode(length = 6): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

/**
 * Seeds the "Rajasthan Trip" demo workspace into Firestore in a single atomic batch.
 * Includes:
 * - Route: Delhi -> Jaipur -> Ajmer (inserted mid-route order 2.5) -> Pushkar -> Udaipur
 * - Travel modes: train, car, bus, car
 * - Members: Aman (admin, Day 1), Riya (Day 1), Karan (Day 1), Neha (Day 4 late joiner)
 * - Expenses: Hotel ₹9,000 fixed cost, Dinner ₹2,400, Scooter rental ₹1,200
 */
export async function seedDemoRajasthanTrip(uid: string): Promise<LocalTripMembership> {
  const tripRef = doc(db, 'trips', `rajasthan_${Date.now().toString(36)}`);
  const tripId = tripRef.id;
  const joinCode = generateCode(6);

  // Use deterministic relative dates around Dec 8–13, 2026 so Day 4 is Dec 11
  const startDate = '2026-12-08';
  const endDate = '2026-12-13';

  const batch = writeBatch(db);

  batch.set(tripRef, {
    name: 'Rajasthan Heritage Circuit',
    origin: 'Delhi',
    destination: 'Udaipur',
    startDate,
    endDate,
    currency: 'INR',
    joinCode,
    status: 'open',
    createdBy: uid,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'tripCodes', joinCode), {
    tripId,
    name: 'Rajasthan Heritage Circuit',
    origin: 'Delhi',
    destination: 'Udaipur',
    startDate,
    endDate,
    currency: 'INR',
    joinCode,
    createdBy: uid,
    createdAt: serverTimestamp(),
  });

  // Members: Aman (admin, current user uid), Riya, Karan, Neha (Day 4 late joiner)
  const members = [
    {
      id: uid,
      name: 'Aman',
      role: 'admin' as const,
      joinedAt: '2026-12-08T08:00',
      leftAt: null,
      uid,
    },
    {
      id: 'demo_riya',
      name: 'Riya',
      role: 'member' as const,
      joinedAt: '2026-12-08T08:15',
      leftAt: null,
      uid: 'demo_riya',
    },
    {
      id: 'demo_karan',
      name: 'Karan',
      role: 'member' as const,
      joinedAt: '2026-12-08T08:30',
      leftAt: null,
      uid: 'demo_karan',
    },
    {
      id: 'demo_neha',
      name: 'Neha',
      role: 'member' as const,
      joinedAt: '2026-12-11T10:00',
      leftAt: null,
      uid: 'demo_neha',
    },
  ];

  for (const m of members) {
    batch.set(doc(db, 'trips', tripId, 'members', m.id), {
      name: m.name,
      role: m.role,
      joinedAt: m.joinedAt,
      leftAt: m.leftAt,
      uid: m.uid,
    });
  }

  // Stops (Delhi -> Jaipur -> Ajmer [2.5] -> Pushkar -> Udaipur)
  const stops = [
    {
      id: 'stop_delhi',
      name: 'Delhi',
      order: 1,
      arrival: '2026-12-08T06:00',
      departure: '2026-12-08T07:00',
      stayMinutes: 60,
      notes: 'Board Shatabdi Express from New Delhi Railway Station.',
      modeToNext: 'train',
      lat: 28.6139,
      lng: 77.209,
    },
    {
      id: 'stop_jaipur',
      name: 'Jaipur',
      order: 2,
      arrival: '2026-12-08T11:30',
      departure: '2026-12-10T09:00',
      stayMinutes: 2730,
      notes: 'Amber Fort sunrise, Hawa Mahal walk, and dinner at Johari Bazaar.',
      modeToNext: 'car',
      lat: 26.9124,
      lng: 75.7873,
    },
    {
      id: 'stop_ajmer',
      name: 'Ajmer',
      order: 2.5,
      arrival: '2026-12-10T11:30',
      departure: '2026-12-10T14:30',
      stayMinutes: 180,
      notes: 'Inserted midpoint stop for Ana Sagar Lake promenade & chai.',
      modeToNext: 'bus',
      lat: 26.4499,
      lng: 74.6399,
    },
    {
      id: 'stop_pushkar',
      name: 'Pushkar',
      order: 3,
      arrival: '2026-12-10T15:15',
      departure: '2026-12-11T16:00',
      stayMinutes: 1485,
      notes: 'Neha joins on Day 4 morning! Sunset at Savitri Hill & ghat walk.',
      modeToNext: 'car',
      lat: 26.4897,
      lng: 74.5511,
    },
    {
      id: 'stop_udaipur',
      name: 'Udaipur',
      order: 4,
      arrival: '2026-12-11T21:00',
      departure: '2026-12-13T18:00',
      stayMinutes: 2700,
      notes: 'Lake Pichola boat ride, City Palace, and farewell lakeside dinner.',
      modeToNext: null,
      lat: 24.5854,
      lng: 73.7125,
    },
  ];

  for (const s of stops) {
    batch.set(doc(db, 'trips', tripId, 'stops', s.id), {
      name: s.name,
      order: s.order,
      arrival: s.arrival,
      departure: s.departure,
      stayMinutes: s.stayMinutes,
      notes: s.notes,
      modeToNext: s.modeToNext,
      lat: s.lat,
      lng: s.lng,
    });
  }

  // Expenses:
  // 1. Hotel ₹9,000 fixed cost on Day 1 (only Aman, Riya, Karan eligible — Neha joins Day 4!)
  // 2. Dinner ₹2,400 on Day 4 (all 4 eligible: Aman, Riya, Karan, Neha)
  // 3. Scooter rental ₹1,200 on Day 4 (Karan & Neha)
  const hotelShares = splitEqual(900000, [uid, 'demo_riya', 'demo_karan']);
  const dinnerShares = splitEqual(240000, [uid, 'demo_riya', 'demo_karan', 'demo_neha']);
  const scooterShares = splitEqual(120000, ['demo_karan', 'demo_neha']);

  batch.set(doc(db, 'trips', tripId, 'expenses', 'exp_hotel'), {
    title: 'Jaipur Heritage Haveli Stay (Pre-booked)',
    amountMinor: 900000,
    category: 'stay',
    date: '2026-12-08',
    paidBy: uid,
    splitType: 'equal',
    shares: hotelShares,
    isFixed: true,
    adminOverride: false,
    createdBy: uid,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'trips', tripId, 'expenses', 'exp_dinner'), {
    title: 'Pushkar Rooftop Dinner',
    amountMinor: 240000,
    category: 'food',
    date: '2026-12-11',
    paidBy: 'demo_riya',
    splitType: 'equal',
    shares: dinnerShares,
    isFixed: false,
    adminOverride: false,
    createdBy: uid,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'trips', tripId, 'expenses', 'exp_scooter'), {
    title: 'Scooter Rental in Pushkar',
    amountMinor: 120000,
    category: 'transport',
    date: '2026-12-11',
    paidBy: 'demo_karan',
    splitType: 'equal',
    shares: scooterShares,
    isFixed: false,
    adminOverride: false,
    createdBy: uid,
    createdAt: serverTimestamp(),
  });

  // Activity feed
  const activities = [
    {
      id: 'act_1',
      actorName: 'Aman',
      action: 'created Rajasthan Heritage Circuit & pre-booked Haveli ₹9,000',
      type: 'trip',
    },
    {
      id: 'act_2',
      actorName: 'Aman',
      action: 'added midpoint stop Ajmer between Jaipur and Pushkar',
      type: 'route',
    },
    {
      id: 'act_3',
      actorName: 'Neha',
      action: 'joined the trip on Day 4 (Dec 11)',
      type: 'member',
    },
    {
      id: 'act_4',
      actorName: 'Riya',
      action: 'added Pushkar Rooftop Dinner ₹2,400',
      type: 'expense',
    },
    {
      id: 'act_5',
      actorName: 'Karan',
      action: 'added Scooter Rental in Pushkar ₹1,200',
      type: 'expense',
    },
  ];

  for (const act of activities) {
    batch.set(doc(db, 'trips', tripId, 'activity', act.id), {
      actorName: act.actorName,
      action: act.action,
      type: act.type,
      createdBy: uid,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `trips/${tripId}`);
  }

  const membership: LocalTripMembership = {
    tripId,
    joinCode,
    tripName: 'Rajasthan Heritage Circuit',
    origin: 'Delhi',
    destination: 'Udaipur',
    startDate,
    endDate,
    currency: 'INR',
    memberId: uid,
    memberName: 'Aman',
    role: 'admin',
    lastVisitedAt: Date.now(),
  };

  saveTripMembership(membership);
  return membership;
}
