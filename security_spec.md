# BPOPP SMAMIO Security Specification

## 1. Data Invariants
1. A user account at `/users/{userId}` can only be read or mutated by the authenticated verified owner (`request.auth.uid == userId`) or the bootstrapped school admin (`smam10gkb@gmail.com` with `email_verified == true`).
2. A workspace at `/workspaces/{workspaceId}` must always have an immutable `ownerId` matching the creator's UID and server-validated `createdAt` / `updatedAt` timestamps.
3. Subcollections (`members`, `accountCodes`, `transactions`, `honorMembers`, `monthlyAttendance`) enforce the Master Gate: the parent `/workspaces/{workspaceId}` must exist, and access is restricted to the workspace owner, bootstrapped school admin, or an existing member in `/workspaces/{workspaceId}/members/{request.auth.uid}`.
4. Users cannot self-assign membership or elevate roles in `/workspaces/{workspaceId}/members/{memberUid}`; only the workspace owner or bootstrapped admin may write member records.
5. Every string and array enforces strict bounded `.size()` checks and regex patterns (`isValidId`, `YYYY-MM-DD`, `YYYY-MM`) to prevent ID poisoning or oversized documents.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read/write to `/workspaces/smamio_shared`.
2. Signed-in user with `email_verified: false` attempting to create or update a workspace or transaction.
3. Non-owner creating `/workspaces/ws_victim` with `ownerId: "victim_uid"` (identity spoofing).
4. Authenticated user attempting to read another user's private PII at `/users/other_uid`.
5. Non-member attempting `allow list` query on `/workspaces` or `/workspaces/ws_victim/transactions`.
6. Ghost/shadow field injection on create: sending `{ ..., isAdmin: true }` on `/workspaces/{id}/transactions/{txId}`.
7. Mutating immutable `ownerId` or `createdAt` during workspace update.
8. Client-spoofed timestamp (`createdAt != request.time` or `updatedAt != request.time`).
9. Document ID poisoning: creating `/workspaces/invalid$id!` or `1500`-char ID failing `isValidId()`.
10. Collaborator with `viewer` role attempting to create/update/delete a transaction.
11. Collaborator with `editor` role attempting to add themselves or promote role in `/workspaces/{id}/members/{uid}`.
12. Unbounded array/string DoS payload: sending `holidays` list with > 100 entries or `uraian` > 300 chars.
