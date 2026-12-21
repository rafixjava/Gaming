# Security Specification — Cursed Duel

## Data Invariants
1. **Owner-Only Sukuna Vault (`/ownerAccess/{uid}`)**: Only a signed-in user whose verified Google email strictly equals `fatimrafidhaka@gmail.com` (`request.auth.token.email_verified == true`) can create or read their own `/ownerAccess/{uid}` document.
2. **Immutable Match Ownership (`/matches/{matchId}`)**: Every match record belongs to `ownerId == request.auth.uid` and requires a verified email to create. Updates and deletes are permanently denied.
3. **Strict Sukuna Match Authorization**: Any `/matches/{matchId}` document recording `p1Fighter == 'sukuna'` or `winnerFighter == 'sukuna'` MUST pass `isVerifiedOwner()`. `p2Fighter` may never be `'sukuna'`.
4. **Server Timestamp Integrity**: `unlockedAt` and `createdAt` must equal `request.time`.
5. **Strict Key & Type Bounds**: All string IDs match `^[a-zA-Z0-9_\-]+$` and `.size() <= 128`. Numeric bounds enforced for `p1Rounds` (0..2), `p2Rounds` (0..2), `durationSec` (0..3600), `domainsCast` (0..100).

## Dirty Dozen Adversarial Payloads (All Must Fail with PERMISSION_DENIED)
1. Non-owner reading `/ownerAccess/{ownerUid}`.
2. Spoofed unverified email (`email: 'fatimrafidhaka@gmail.com'`, `email_verified: false`) writing `/ownerAccess/{uid}`.
3. Owner writing `/ownerAccess/{otherUid}` (mismatched path UID).
4. Shadow field injection on `/ownerAccess/{uid}` (`{ ownerUid, role, unlockedAt, isAdmin: true }`).
5. Non-owner creating `/matches/{id}` with `p1Fighter: 'sukuna'`.
6. Owner creating `/matches/{id}` with `p2Fighter: 'sukuna'`.
7. Creating `/matches/{id}` with forged `ownerId` belonging to another user.
8. Creating `/matches/{id}` with client-supplied fake `createdAt` timestamp instead of `request.time`.
9. Creating `/matches/{id}` with shadow field `{ ..., cheat: true }`.
10. Creating `/matches/{id}` with out-of-bounds `p1Rounds: 99` or negative `durationSec: -5`.
11. Listing `/matches` without scoping `where('ownerId', '==', request.auth.uid)`.
12. Attempting to update or delete an existing `/matches/{id}` document.
