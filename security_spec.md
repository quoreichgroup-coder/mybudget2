# MyBudget Firestore Security Specification (Phase 0)

## 1. Security Architecture & Core Invariants

1. **Zero-Trust Default**: `match /{document=**} { allow read, write: if false; }` at the top of `match /databases/{database}/documents`.
2. **Strict Tenant Isolation**: Every user's profile and financial data is stored strictly under `/users/{userId}` and its subcollections. No user can read, list, create, update, or delete another user's profile or budget records.
3. **Verified Identity Gate**: All writes require `request.auth != null && request.auth.token.email_verified == true`.
4. **No PII Enumeration**: `allow list: if false;` on `/users/{userId}` prevents listing other users' emails or profiles.
5. **Master Parent Gate**: All subcollection creates and updates verify `exists(/databases/$(database)/documents/users/$(userId))` so orphaned subcollection data cannot be created without a valid parent user document.
6. **Immutable Ownership & Timestamps**:
   - On `create`: `ownerId == request.auth.uid && ownerId == userId`, `createdAt == request.time`, `updatedAt == request.time`, exact field whitelist (`hasAll` + `hasOnly`).
   - On `update`: `ownerId` and `createdAt` (and `uid` / `monthKey` where applicable) are strictly immutable, `updatedAt == request.time`, and `affectedKeys().hasOnly(...)` restricts mutations to explicitly allowed fields.
7. **Strict Data Validation**:
   - Every string field enforces `.size()` bounds.
   - All numeric amounts enforce finite range checks (`amount > 0 && amount <= 10000000000` for transactions/transfers/goals/rules/debts/projects; `paidAmount <= totalAmount` for debts; `fromWallet != toWallet` for transfers).
   - All date strings enforce `YYYY-MM-DD` regex (`^\\d{4}-\\d{2}-\\d{2}$`); monthly budget IDs enforce `YYYY-MM` (`^\\d{4}-\\d{2}$`).
   - All single-document `get`, `create`, `update`, `delete` rules enforce `isValidId(docId)` (`^[a-zA-Z0-9_\\-]+$`, length `1..128`). `list` rules omit `isValidId` to preserve query compatibility and check `resource.data.ownerId == request.auth.uid`.
   - Arrays (`customCategories <= 40`, `quickPresets <= 25`) and maps (`categoryBudgets <= 60`, `categories <= 60`) are strictly bounded.

## 2. Dirty Dozen Negative Attack Vectors (Must All Be DENIED)

1. **Unauthenticated Read/Write**: Anonymous caller reads `/users/alice/transactions/tx1` or creates a transaction.
2. **Cross-Tenant Read/List**: Authenticated user `bob` tries to `get` or `list` `/users/alice/transactions`.
3. **Cross-Tenant Write / Ownership Spoofing**: `bob` writes under `/users/bob/transactions/tx1` with `ownerId: 'alice'`.
4. **User Enumeration (PII Leak)**: Authenticated user `bob` attempts `list` on `/users`.
5. **Unverified Email Write**: Authenticated user with `email_verified: false` tries to create a transaction or profile.
6. **Mass Assignment / Extra Field Injection**: `alice` creates a transaction with an unexpected field `isAdmin: true` or `role: 'admin'`.
7. **Timestamp Forgery**: `alice` creates a transaction with `createdAt: Timestamp(2020-01-01)` instead of `request.time`, or attempts to mutate `createdAt` on update.
8. **Ownership Hijacking on Update**: `alice` updates an existing transaction trying to change `ownerId` or `clientCreatedAt`.
9. **Financial Integrity Bypass**: Negative or zero transaction `amount` (`-5000` or `0`), `paidAmount > totalAmount` on a debt, or `fromWallet == toWallet` on a wallet transfer.
10. **Storage / DoS Flooding**: `title` > 120 chars, `note` > 500 chars, `customCategories.size() > 40`, `quickPresets.size() > 25`, or `categories.size() > 60`.
11. **Malformed Document ID / Path Injection**: Creating a document with an invalid ID containing spaces, slashes, or length > 128, or creating `/users/alice/monthlyBudgets/not-a-month`.
12. **Orphan Subcollection Write**: Authenticated user creates `/users/alice/transactions/tx1` before `/users/alice` profile document exists.
