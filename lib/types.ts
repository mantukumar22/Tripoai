export type TripStatus = 'open' | 'closed';

export type MemberRole = 'admin' | 'member';

export type TravelMode = 'car' | 'bus' | 'train' | 'flight' | 'bike' | 'walk';

export type ExpenseCategory =
  | 'stay'
  | 'food'
  | 'transport'
  | 'activities'
  | 'shopping'
  | 'other';

export type SplitType = 'equal' | 'exact';

export interface Trip {
  id: string;
  name: string;
  origin: string;
  destination: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  currency: string; // e.g. 'INR', 'USD', 'EUR'
  joinCode: string; // 6-char uppercase alphanumeric
  status: TripStatus;
  createdBy: string; // Firebase Auth uid
  createdAt: number; // epoch ms
}

export interface TripCodeLookup {
  tripId: string;
  name: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  currency: string;
  joinCode: string;
  createdBy: string;
  createdAt: number;
}

export interface TripMember {
  id: string; // uid for real user or stable member id for seeded/invited member
  name: string;
  role: MemberRole;
  joinedAt: string; // ISO timestamp or YYYY-MM-DDTHH:mm
  leftAt: string | null; // ISO timestamp or null if still active
  uid: string;
}

export interface TripStop {
  id: string;
  name: string;
  order: number; // float order for O(1) middle insertion (e.g. 1.5 between 1 and 2)
  arrival: string; // ISO local datetime string YYYY-MM-DDTHH:mm or ''
  departure: string; // ISO local datetime string YYYY-MM-DDTHH:mm or ''
  stayMinutes: number;
  notes: string;
  modeToNext: TravelMode | null; // travel mode to the next stop in order
  lat?: number | null;
  lng?: number | null;
}

export interface TripExpense {
  id: string;
  title: string;
  amountMinor: number; // integer minor units (e.g. paise)
  category: ExpenseCategory;
  date: string; // YYYY-MM-DD
  paidBy: string; // memberId
  splitType: SplitType;
  shares: Record<string, number>; // memberId -> integer minor units
  isFixed: boolean;
  adminOverride: boolean;
  createdBy: string; // auth uid
  createdAt: number; // epoch ms
}

export interface ActivityItem {
  id: string;
  actorName: string;
  action: string; // e.g. "added Dinner ₹2,400"
  type: 'trip' | 'route' | 'expense' | 'member';
  createdBy: string;
  createdAt: number;
}

export interface MemberBalance {
  memberId: string;
  paidMinor: number;
  consumedMinor: number;
  netMinor: number; // positive = gets back, negative = owes
}

export interface SettlementTransaction {
  from: string; // debtor memberId
  to: string; // creditor memberId
  amountMinor: number;
}

export interface CategoryBreakdown {
  category: ExpenseCategory;
  totalMinor: number;
  percentage: number;
}

export interface DailySpending {
  date: string; // YYYY-MM-DD
  totalMinor: number;
}

export interface TripAnalytics {
  totalMinor: number;
  perPersonPaid: Record<string, number>;
  perPersonConsumed: Record<string, number>;
  perCategory: CategoryBreakdown[];
  perDay: DailySpending[];
}

export interface LocalTripMembership {
  tripId: string;
  joinCode: string;
  tripName: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  currency: string;
  memberId: string;
  memberName: string;
  role: MemberRole;
  lastVisitedAt: number;
}

export interface StopSuggestion {
  stopName: string;
  placesToVisit: { name: string; why: string }[];
  localFood: { dish: string; note: string }[];
  travelTips: string;
  estimatedTransitNote: string;
}
