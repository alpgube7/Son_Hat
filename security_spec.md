# Security Specification — Son Hat: Sektör 07

## 1. Data Invariants
1. **Owner-Only Progression (`/players/{uid}`)**: A player profile, cloud inventory, and upgrade tree can only be read, created, or updated by the verified Google-authenticated user whose `request.auth.uid == uid`. No cross-user reads or listing of `/players` are allowed.
2. **4-Player Room Cap & Atomic Membership (`/rooms/{roomId}`)**: A co-op room holds at most 4 members (`maxPlayers == 4`, `memberUids.size() <= 4`, `playerCount == memberUids.size()`). `hostUid` and `createdAt` are immutable after creation.
3. **Master Gate Subcollection (`/rooms/{roomId}/members/{memberUid}`)**: A member document cannot exist without its parent room, and reading/writing member documents requires the caller to be in the parent room's `memberUids` (verified via `get()` / `getAfter()`).
4. **Terminal State Locking**: Once a room reaches `status == 'finished'`, no further updates are permitted.
5. **Strict Server Timestamps & Bounded Payloads**: `createdAt`/`joinedAt` must equal `request.time` on create; `updatedAt` must equal `request.time` on every write; every string and array has strict upper size bounds and regex ID validation.

## 2. The "Dirty Dozen" Attack Payloads (Must All Return `PERMISSION_DENIED`)
1. **Cross-User Profile Read**: User B executes `get('/players/userA')`.
2. **Profile Collection Scraping**: Any user executes `list('/players')`.
3. **Profile Identity Spoofing**: User A creates `/players/userA` with `{ uid: 'userB', ... }`.
4. **Profile Shadow Field Injection**: User A updates `/players/userA` with extra ghost field `{ isAdmin: true }`.
5. **Profile Unverified Email Write**: Unverified auth token (`email_verified: false`) attempts write to `/players/userA`.
6. **Client Timestamp Forgery**: User A creates `/players/userA` with client-supplied `createdAt: Timestamp(2020-01-01)`.
7. **Room Over-Capacity Join**: 5th user attempts to join a 4/4 room (`memberUids.size() == 5`).
8. **Room Host Hijack**: Non-host member attempts to update `hostUid` or `status: 'playing'` on `/rooms/room1`.
9. **Terminal Room Tampering**: Host attempts to mutate a room whose `status == 'finished'`.
10. **Path ID Poisoning**: Attacker writes to `/rooms/invalid$id!with*badchars` or 200-char ID.
11. **Orphaned Room Member**: Attacker creates `/rooms/nonexistent/members/userA` without parent room membership.
12. **Private Playing Room Scraping**: Non-member executes `list('/rooms')` without `status == 'waiting'` / `memberUids` match.
