# TripSplit

**TripSplit** is a collaborative group trip planner with multi-stop route timelines, per-leg travel modes, real-time expense splitting, mid-trip joiner/leaver fairness rules, and minimum-transaction debt settlement.

---

## Core Features

- **Trip & Group Management**
  - Create a trip with origin, destination, start/end dates, and base currency (default `INR`).
  - Auto-generated 6-character join code and shareable `/join/[code]` link.
  - Guest sign-in via Firebase Anonymous Auth (plus Google Sign-In support) recording exact `joinedAt` timestamps.
  - Admin controls to mark a member as left/inactive from a given date/time (`leftAt`), close or reopen a trip, and manage overrides.
  - Real-time synchronization across all connected travelers via Firestore `onSnapshot`.
  - Quick-return `"My Trips"` persisted locally in `localStorage`.

- **Multi-Stop Route Planning**
  - Ordered list of origin, intermediate stops, and final destination stored in individual Firestore documents.
  - Float `order` field (`1, 2, 2.5, 3`) for inserting a stop in the middle without rewriting sibling documents; automatic re-normalization when gaps shrink below `1e-4`.
  - Drag-and-drop and Up/Down button reordering, arrival/departure schedules, stay duration calculation, and notes.
  - Per-leg travel mode selector (`car`, `bus`, `train`, `flight`, `bike`, `walk`) between consecutive stops.

- **Expense Tracking**
  - Quick-add bottom sheet / modal (`+` FAB) with amount-first entry, category chips (`stay`, `food`, `transport`, `activities`, `shopping`, `other`), date, payer, and split selector.
  - **Equal** split (integer floor + stable remainder distribution) and **Exact** split (live remaining-amount validation).
  - **Fixed / pre-booked cost** toggle for upfront hotels, tickets, and rentals.
  - Edit/delete permissions enforced in both UI and Firestore rules (authors edit their own; admin edits all; locked when trip is closed).

- **Live Balances & End-of-Trip Settlement**
  - Real-time net balance per traveler (gets back vs. owes).
  - Admin **Close Trip** confirmation workflow locking expenses for settlement (with Reopen option).
  - Recharts analytics: category donut chart, day-wise spending bar chart, paid vs. consumed grouped bar chart, and per-person ledger table.
  - Copyable plain-text **Share Summary** button.

---

## Extra Features Implemented

1. **Pre-filled Demo Trip ("Try Demo — Rajasthan Trip")**: Seeds *Delhi → Jaipur → Ajmer (order 2.5) → Pushkar → Udaipur* with Aman (admin), Riya, Karan, and Day-4 late joiner Neha, plus a ₹9,000 pre-booked hotel, ₹2,400 dinner, and ₹1,200 scooter rental.
2. **Optional AI Stop Suggestions (`/api/suggest`)**: Uses Gemini (`gemini-4-hydrogen` via `@google/genai`) server-side to suggest places to visit, local dishes, and transit timing per stop—gracefully degrading if `GEMINI_API_KEY` is absent. Never used for money calculations.
3. **Interactive OpenStreetMap / Leaflet Route Map**: Free map with numbered stop markers, route polyline, and popups (zero API key required), with graceful offline fallback.
4. **Export Settlement Image (PNG) & Print / PDF**: Client-side HTML5 Canvas PNG export and print-ready summary view alongside clipboard sharing.
5. **Real-Time Activity Feed**: Live stream of route edits, member joins/leaves, and expense updates.
6. **Light & Dark Mode**: Persisted dual-theme design inspired by eco-travel editorial aesthetics.

---

## Tech Stack

- **Framework**: Next.js 15 (App Router, TypeScript)
- **Styling**: Tailwind CSS v4 (`Fraunces` + `Plus Jakarta Sans` + `JetBrains Mono`)
- **Database & Auth**: Firebase Firestore (`onSnapshot`, `writeBatch`) + Firebase Anonymous Auth & Google Auth
- **Charts**: Recharts
- **Maps**: OpenStreetMap + Leaflet
- **Icons**: `lucide-react`
- **Testing**: Vitest (pure money logic & security spec tests)
- **Optional AI**: `@google/genai` (server-side only in `/app/api/suggest/route.ts`)

---

## How Late-Joiner Logic & Debt Settlement Work

### 1. Late-Joiner & Early-Leaver Rule (`eligibleMembers` in `/lib/money.ts`)
When logging or editing an expense on calendar day `D`:
- Every traveler's `joinedAt` and optional `leftAt` are normalized to calendar days (`YYYY-MM-DD`).
- A member is **eligible** if and only if:
  `joinedAt <= D` **AND** (`leftAt === null` **OR** `D <= leftAt`).
- Non-eligible members are excluded from default participant selection and displayed greyed out with a clear reason (`joined after this date` or `left before this date`).
- Only the trip **Admin** can toggle an explicit override (`adminOverride: true`) to include a non-eligible traveler on a specific pre-booked or special expense.

### 2. Integer Minor-Unit Arithmetic & Settlement Algorithm (`/lib/money.ts`)
- **Zero Floating-Point Drift**: All monetary values are stored and calculated strictly as integer minor units (e.g., paise: `₹100.00` = `10000`).
- **Deterministic Equal Split (`splitEqual`)**: Divides `totalMinor` by `N` using `Math.floor(totalMinor / N)`, then distributes the remainder `totalMinor % N` one minor unit each to the first participants in stable order. Shares always sum exactly to `totalMinor`.
- **Net Balances (`computeBalances`)**: For every expense, the payer receives `+amountMinor` and each participant receives `-shareMinor`. If the payer is also a participant, their own share is naturally netted (`+total - ownShare`). The sum of all net balances is invariant at `0`.
- **Minimum-Cash-Flow Settlement (`simplifyDebts`)**: Separates members into creditors (`netMinor > 0`) and debtors (`netMinor < 0`). In each iteration, it matches the largest debtor with the largest creditor, settles `min(|debt|, credit)`, and removes settled parties. Circular debts (e.g., `A → B → C → A`) cancel out completely before any transaction is emitted, minimizing total transfers.

---

## Setup Steps & Environment Variables

### 1. Install & Run Locally
```bash
npm install
npm test      # Runs Vitest unit tests in lib/money.test.ts
npm run dev   # Starts Next.js on http://localhost:3000
```

### 2. Environment Variables (`.env.example`)
Copy `.env.example` to `.env.local` for local development or configure in Vercel Project Settings:

| Variable | Required | Description |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | Optional | Server-only key for `/api/suggest` stop recommendations. App works fully without it. |
| `APP_URL` | Optional | Public URL of your deployment (e.g., `https://tripsplit.vercel.app`). |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | For Vercel | Firebase Web API key (optional locally if `firebase-applet-config.json` is present). |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | For Vercel | Firebase Auth domain. |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | For Vercel | Firebase project ID. |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | For Vercel | Firebase storage bucket. |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | For Vercel | Firebase sender ID. |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | For Vercel | Firebase app ID. |
| `NEXT_PUBLIC_FIREBASE_FIRESTORE_DATABASE_ID` | For Vercel | Firestore database ID (use `(default)` on standard Firebase projects). |

---

## Screenshots

- **Home & Hero**: *Placeholder — `docs/screenshots/home-hero.png` (Misty mountain lake hero with animated sky clouds & soaring birds, My Trips, Rajasthan Demo launcher)*
- **Join / Login Overlook**: *Placeholder — `docs/screenshots/join-overlook.png` (Scenic overlook backdrop with 6-character code lookup & guest auth)*
- **Route Timeline & Map**: *Placeholder — `docs/screenshots/route-timeline.png` (Ordered stops with float insertion, travel mode leg selectors, Leaflet map & AI stop guide)*
- **Expense Quick-Add & Late-Joiner Rule**: *Placeholder — `docs/screenshots/expense-modal.png` (Bottom sheet showing eligible vs. greyed-out Day-4 joiner & exact split counter)*
- **Summary & Settlement**: *Placeholder — `docs/screenshots/summary-settlement.png` (Recharts donut/bar charts, minimum-transfer settlement list, PNG export)*
