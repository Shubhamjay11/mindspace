# MindSpace Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every document inside `/users/{userId}` and all 11 workspace subcollections (`settings`, `projects`, `tasks`, `subtasks`, `notes`, `ideas`, `brainDumps`, `projectLinks`, `reviews`, `aiConversations`, `activityLogs`) MUST belong strictly to `request.auth.uid == userId`, with `ownerId == request.auth.uid` (or `uid == request.auth.uid` on `/users/{userId}`).
2. **Master Gate Continuity**: Single-document reads/writes on any workspace subcollection verify parent `/users/{userId}` exists (`get(...)` check confirming `uid == request.auth.uid`). List queries enforce `resource.data.ownerId == request.auth.uid` directly without `get()` lookups.
3. **Email Verification Enforcement**: All writes (and profile/PII operations) require `request.auth.token.email_verified == true`.
4. **Immutable Ownership & Creation Timestamps**: `ownerId` / `uid` and `createdAt` can never be reassigned on update; `createdAt` must equal `request.time` on create and `updatedAt` must equal `request.time` on create and update.
5. **Bounded Payloads & Typed Lists**: Every string enforces `.size()` limits, every list enforces a bounded `.size()` (e.g., `<= 20`, `<= 50`, `<= 100`), and `isValidId()` rejects malformed or oversized IDs.
6. **Terminal State Guard**: Archived projects (`status == 'Archived'`) cannot be modified unless explicitly unarchiving via the restore action (`status` changing away from `'Archived'`).

## 2. Adversarial "Dirty Dozen" Payloads (Must All Yield `PERMISSION_DENIED`)
1. **Unauthenticated Profile Read**: Unauthenticated client requests `GET /users/user_a`.
2. **Cross-User Profile Hijack**: Authenticated User B attempts `CREATE /users/user_a` with `uid: "user_a"`.
3. **UID Spoof Inside Own Path**: User A attempts `CREATE /users/user_a` with `{ uid: "user_b", ... }`.
4. **Unverified Email Write**: User A with `email_verified: false` attempts `CREATE /users/user_a/tasks/task_1`.
5. **Shadow Ghost Field Injection**: User A attempts `CREATE /users/user_a/tasks/task_1` including extra field `isAdmin: true`.
6. **Update Key Escalation**: User A updates `/users/user_a/tasks/task_1` attempting to mutate `ownerId` or inject an unknown key `shadowRole`.
7. **Timestamp Forgery on Create**: User A sets `createdAt: "1999-01-01T00:00:00Z"` instead of `request.time`.
8. **Oversized ID Poisoning**: User A writes to `/users/user_a/notes/${'x'.repeat(200)}`.
9. **Oversized String Exhaustion**: User A creates a note with `title` length 5,000 (> max 300).
10. **Unbounded Array Bomb**: User A writes `tags` array with 50 items (> max 20).
11. **PII Directory Scraping**: Signed-in User B runs `LIST /users`.
12. **Subtask Task-ReferenceTampering / Cross-User List**: User B runs `LIST /users/user_a/tasks` without matching `request.auth.uid`.
