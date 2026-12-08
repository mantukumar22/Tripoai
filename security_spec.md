# TripSplit Firestore Security Specification (Phase 0)

## Data Invariants
1. A trip document at `/trips/{tripId}` can only be read or listed by its creator or a registered member in `/trips/{tripId}/members/{request.auth.uid}`.
2. A `/tripCodes/{joinCode}` document allows single-document `get` by signed-in users so a traveler with the 6-character code can resolve the trip, while `list` is strictly denied to prevent enumeration.
3. Self-joining `/trips/{tripId}/members/{memberId}` requires `memberId == request.auth.uid`, `uid == request.auth.uid`, and `role == 'member'` (unless the user is creating the trip as `createdBy == request.auth.uid`).
4. Only the trip admin (`members/{request.auth.uid}.role == 'admin'`) can change member roles, set `leftAt`, close/reopen the trip, or override late-joiner expense eligibility (`adminOverride: true`).
5. Expenses cannot be created, updated, or deleted once the parent trip reaches `status == 'closed'`.
6. Non-admin members can only update or delete expenses they created (`existing().createdBy == request.auth.uid`).
7. All document IDs (`tripId`, `joinCode`, `memberId`, `stopId`, `expenseId`, `activityId`) are validated with `isValidId` (`^[a-zA-Z0-9_\\-]+$`, length <= 128).
8. Server timestamps (`createdAt == request.time`) are enforced on `trips`, `tripCodes`, `expenses`, and `activity`.

## Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated read**: `get(/trips/trip1)` without auth -> DENIED.
2. **Non-member read**: Signed-in user `outsider` reading `/trips/trip1` or `/trips/trip1/expenses/e1` -> DENIED.
3. **Join code enumeration**: Signed-in user calling `list(/tripCodes)` -> DENIED.
4. **Self-escalation to admin on join**: User `u2` creating `/trips/trip1/members/u2` with `role: 'admin'` -> DENIED.
5. **Non-admin closing trip**: Regular member `u2` updating `/trips/trip1` `status: 'closed'` -> DENIED.
6. **Non-admin marking member left**: Regular member `u2` updating `/trips/trip1/members/u3` `leftAt: '2026-12-10'` -> DENIED.
7. **Writing expense on closed trip**: Even admin creating `/trips/trip1/expenses/e2` when `trip1.status == 'closed'` -> DENIED.
8. **Editing another member's expense**: Regular member `u2` updating `/trips/trip1/expenses/e1` where `createdBy == 'u1'` -> DENIED.
9. **Non-admin setting adminOverride**: Regular member `u2` creating expense with `adminOverride: true` -> DENIED.
10. **Shadow field injection**: Member adding `isVerified: true` to expense or stop payload -> DENIED by `hasOnly(...)`.
11. **Path ID poisoning**: Creating `/trips/bad..id/stops/s1` or 200-char doc ID -> DENIED by `isValidId()`.
12. **Client-forged timestamp**: Creating expense with `createdAt: '2020-01-01T00:00:00Z'` instead of `request.time` -> DENIED.
