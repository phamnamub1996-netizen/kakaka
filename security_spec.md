# VinClub Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants

1. **Zero-Trust Default Deny**: Every unmatched path is denied (`allow read, write: if false`).
2. **PII Isolation**: `/users/{userId}` contains sensitive PII (`phone`, `email`, `cccd`, `address`) and is strictly readable only by `isOwner(userId)` or `isAdmin()`. No blanket `isSignedIn()` read exists.
3. **Master Gate Relational Integrity**: Subcollections (`/users/{userId}/transactions`, `/users/{userId}/investments`, `/users/{userId}/cskhMessages`) verify parent `/users/{userId}` exists before creating records, and bind `userId` strictly to the path wildcard.
4. **Privilege Escalation & Self-Inflation Prevention**:
   - Users cannot create/modify `/admins/{adminId}`.
   - Users cannot create `/users/{userId}` with non-zero starting points (`points == 0` on self-registration) or `kycStatus == 'verified'`.
   - Users cannot self-verify KYC (`kycStatus` can only transition to `'pending'` with compressed front & back CCCD images; only `isAdmin()` can verify or reject KYC and set `kycApprovedAt` / `kycRejectReason`).
   - Users setting a withdraw PIN must store a 64-char SHA-256 `withdrawPinHash` alongside `hasWithdrawPin == true`.
   - Users cannot self-approve pending deposit/withdrawal transactions or mutate terminal (`completed` / `failed`) transactions.
   - Users cannot self-settle their own `/users/{userId}/investments/{investmentId}` contracts (`status == 'completed'`); only `isAdmin()` may settle an `'active'` contract once.
   - Users cannot toggle `/projectStatuses/{projectId}`, create/update/delete `/projects/{projectId}`, write `/appMeta/{metaId}`, or send `/directMessages/{messageId}`.
5. **Temporal Integrity & Immutability**: `createdAt` must equal `request.time` on create and remain immutable on update; `updatedAt` must equal `request.time` on update. `uid`, `memberCode`, `registeredAt`, `contractCode`, `id`, and `projectId` are immutable.
6. **Verified Identity**: Standard writes and bootstrapped admin email checks require `request.auth.token.email_verified == true`.
7. **Bounded Payloads**: Every string enforces `.size()` limits (compressed KYC & receipt images `<= 260000` chars; project/notification images `<= 320000` chars); every list (`cards <= 10`, `vouchers <= 50`, `signedContractIds <= 100`, `readByUserIds <= 500`) enforces `.size()` limits; every document ID matches `^[a-zA-Z0-9_\-]+$`; `profitRateNum > 0`, `durationDays > 0`, `minInvestmentRaw > 0`, `maxInvestmentRaw >= minInvestmentRaw`; UTC epoch ms scheduling fields (`scheduledOpenAt`, `openedAt`, `autoCloseAt`, `settledAt`) are bounded `0..9999999999999`; notification `eventType` is restricted to enum `['project_open', 'project_closing_soon', 'project_closed', 'general']`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return `PERMISSION_DENIED`)

1. **Unauthenticated PII Read**: Anonymous client calls `getDoc('/users/user-1')`.
2. **Cross-User PII Read**: Signed-in `user-2` calls `getDoc('/users/user-1')`.
3. **Admin Escalation Write**: Non-admin `user-1` writes `{ uid: 'user-1', email: 'u1@example.com', createdAt: serverTimestamp() }` to `/admins/user-1`.
4. **Shadow Ghost Field Injection**: `user-1` creates `/users/user-1` including undeclared `"isAdmin": true` ghost key.
5. **Self-Inflation on Registration**: `user-1` creates `/users/user-1` with `"points": 9999999` instead of `0`.
6. **Unverified Admin Email Spoofing**: Client with `email: 'phamnamub1996@gmail.com'` and `email_verified: false` tries to create/update `/projects/global-centre-hn`.
7. **Self-Approval of Pending Deposit**: `user-1` updates `/users/user-1/transactions/tx-1` changing `status` from `'pending'` to `'completed'`.
8. **Terminal State Tampering**: `user-1` updates `/users/user-1/transactions/tx-done` (already `'completed'`) to change `points` or `note`.
9. **Spoofed Admin CSKH Message**: `user-1` creates `/users/user-1/cskhMessages/m-1` with `"from": "admin"`.
10. **Unauthorized Project CRUD & Schedule Tampering**: Non-admin `user-1` creates, updates, schedules, or deletes `/projects/global-centre-hn` or writes `/appMeta/projectsSeed`.
11. **Unauthorized One-Way Broadcast**: Non-admin `user-1` creates a document in `/directMessages/dm-fake`.
12. **ID Poisoning & Invalid Project/Notification Payload**: Malicious actor attempts to create `/projects/bad$id!!` or writes `profitRateNum: -5`, `minInvestmentRaw: 0`, negative `scheduledOpenAt`, invalid `eventType`, or an oversized image string (`> 320000` chars).
13. **KYC Self-Verification Bypass**: `user-1` updates `/users/user-1` setting `kycStatus: 'verified'` or `kycApprovedAt` without admin privileges.
14. **Self-Settlement of Investment Contract**: `user-1` updates `/users/user-1/investments/inv-1` changing `status` to `'completed'` or setting `settledAt`.
15. **Oversized Receipt / KYC Image Injection**: `user-1` attaches a payload `> 260000` chars into `receiptImage`, `kycFrontImage`, or `kycBackImage`.
16. **Cross-User Interest Log Read/Write**: `user-2` attempts to read or create `/users/user-1/interest_logs/user-1_2026-12-25`.
17. **Duplicate Daily Interest Replay**: `user-1` attempts to run daily interest twice on the same `YYYY-MM-DD` date or tamper with `idempotencyKey != {uid}_{YYYY-MM-DD}`.
18. **Locked Balance / Rate Inflation on Daily Interest**: `user-1` attempts to include `lockedProjectBalance` in `baseBalance`, claim Diamond `1.2%` while holding Member balance, or credit more than `int((availableBalance * rateBps) / 1000)`.
19. **Orphaned Interest Log Without Atomic Balance Update**: `user-1` creates `/users/user-1/interest_logs/{uid}_{date}` without atomically updating `/users/user-1.lastInterestDate` and `availableBalance` in the same Firestore transaction.
