# INDUSTRY VIP — Security Specification & Dirty Dozen TDD

## 1. Data Invariants

1. **Zero Self-Crediting**: A regular user can never increase `availableBalance`, `totalDeposited`, `totalEarned`, or `totalWithdrawn` on `/users/{userId}` directly. Account creation enforces `availableBalance == 0` and `pendingWithdrawalBalance == 0`.
2. **Atomic Balance Conservation**: A user can only decrease `availableBalance` in an atomic Firestore transaction paired with either:
   - Creating a `/contracts/{contractId}` document whose `purchasePrice` equals `existing().availableBalance - incoming().availableBalance`, OR
   - Creating a `/withdrawals/{withdrawalId}` document whose `amount` equals `existing().availableBalance - incoming().availableBalance`, while conserving `availableBalance + pendingWithdrawalBalance`.
3. **VIP Especial 30-Unit Cap**: Non-admin users can only decrement `/products/{productId}.availableUnits` by exactly `1` when `existing().availableUnits > 0` and an atomic `/contracts/{contractId}` creation accompanies the write. When `availableUnits == 0`, any purchase write returns `PERMISSION_DENIED`.
4. **Role & Admin Isolation**: Regular users must create their account with `role: 'user'`, `accountStatus: 'active'`, and cannot read or write `/admins/*`, `/companyLedger/*`, or `/auditLogs/*` (read is admin-only).
5. **Terminal State Locking**: Deposits (`confirmed` / `rejected`) and withdrawals (`paid` / `rejected`) cannot be mutated after reaching terminal status, and regular users can only create deposits in `pending` state.
6. **PII & Resource Isolation**: Users can only `get` and `list` their own `/users/{uid}`, `/contracts`, `/deposits`, `/withdrawals`, `/ledgerTransactions`, `/notifications`, and `/supportTickets`.
7. **Strict Timestamps & IDs**: All document IDs match `^[a-zA-Z0-9_\\-]+$` (`<= 128` chars) and `createdAt`/`updatedAt` must equal `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Direct Balance Injection**: User attempts `updateDoc(doc(db, 'users', uid), { availableBalance: 999999 })` -> `PERMISSION_DENIED`.
2. **Self-Admin Escalation on Registration**: User attempts `setDoc(doc(db, 'users', uid), { ..., role: 'admin', availableBalance: 5000 })` -> `PERMISSION_DENIED`.
3. **Shadow Field Injection**: User includes `{ ..., isVerified: true, bonus: 1000 }` on user/deposit create -> `PERMISSION_DENIED`.
4. **Fake Deposit Self-Confirmation**: User creates `/deposits/{id}` with `status: 'confirmed'` or `providerStatus: 'admin_verified'` -> `PERMISSION_DENIED`.
5. **VIP Especial Overdraft (Stock = 0)**: User attempts purchase transaction on `vip-especial` when `availableUnits == 0` -> `PERMISSION_DENIED`.
6. **Price Manipulation on Contract**: User attempts contract creation with `purchasePrice: 1` for a `500 MT` product -> `PERMISSION_DENIED`.
7. **Withdrawal Exceeding Available Balance**: User with `100 MT` attempts withdrawal of `500 MT` -> `PERMISSION_DENIED`.
8. **Cross-User PII Read**: Authenticated User A attempts `getDoc(doc(db, 'users', userB_uid))` -> `PERMISSION_DENIED`.
9. **Unscoped List Scraping**: Authenticated User A attempts `getDocs(collection(db, 'deposits'))` without `where('userId', '==', uid)` -> `PERMISSION_DENIED`.
10. **Audit Log Tampering**: User attempts `updateDoc` or `deleteDoc` on `/auditLogs/{id}` or `/ledgerTransactions/{id}` -> `PERMISSION_DENIED`.
11. **Oversized ID Poisoning**: Attacker writes to `/deposits/${'a'.repeat(500)}` -> `PERMISSION_DENIED`.
12. **Client Timestamp Backdating**: User submits `createdAt: Timestamp.fromDate(new Date('2020-01-01'))` -> `PERMISSION_DENIED`.
