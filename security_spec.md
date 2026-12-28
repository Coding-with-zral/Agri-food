# Security Specification — CropMind AI Firestore Rules

## 1. Data Invariants
- All data is strictly private per authenticated, email-verified user (`request.auth != null && request.auth.token.email_verified == true`).
- `users/{userId}` may only be read, created, updated, or deleted by `userId == request.auth.uid`. Listing `users` is forbidden. No email PII is stored in `users/{userId}`.
- `scans/{scanId}` must always have `ownerId == request.auth.uid` on create, `incoming().ownerId == existing().ownerId` on update, and `resource.data.ownerId == request.auth.uid` on get, list, and delete.
- Timestamps (`createdAt`, `updatedAt`) must equal `request.time` on create; `createdAt` is immutable on update and `updatedAt` must equal `request.time` on update.
- All IDs match `^[a-zA-Z0-9_\-]+$` with length `<= 128`.
- All strings enforce explicit `.size()` bounds and all lists (`organicTreatment`, `chemicalTreatment`, `preventionTips`) enforce `.size() <= 10` plus first-element string check when non-empty.
- On `scans` updates, only `fieldName`, `fieldNote`, and `updatedAt` may change via `affectedKeys().hasOnly(...)`.

## 2. Dirty Dozen Adversarial Payloads (all must return PERMISSION_DENIED)
1. **Unauthenticated read of `/scans`**: `{}` with `auth: null`.
2. **Unverified email write to `/scans/scan1`**: valid scan body with `auth.token.email_verified: false`.
3. **Identity spoofing on create `/scans/scan2`**: `{ "ownerId": "victim_uid", ... }` by `attacker_uid`.
4. **Cross-user list query on `/scans`**: `list` without `where('ownerId', '==', uid)`.
5. **Cross-user get on `/users/victim_uid`**: `get` by `attacker_uid`.
6. **List users collection `/users`**: any authenticated user.
7. **Shadow field on create `/scans/scan3`**: valid scan body plus `"isAdmin": true`.
8. **ID poisoning on create `/scans/<200 chars>`**: document ID > 128 chars or containing invalid chars.
9. **Client-spoofed timestamp on create `/scans/scan4`**: `{ "createdAt": "2020-01-01T00:00:00Z", ... }`.
10. **Immutable ownerId reassignment on update `/scans/scan1`**: `{ "ownerId": "other_uid", "updatedAt": request.time }`.
11. **Value poisoning on update `/scans/scan1`**: `{ "fieldNote": "<1000-char string>", "updatedAt": request.time }`.
12. **Unbounded array on create `/scans/scan5`**: `{ "organicTreatment": ["a",... (11 items)], ... }`.
