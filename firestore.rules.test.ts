/**
 * Phase 0 Firestore Security Rules Test Plan & Executable Specification.
 *
 * Designed for verification against the Firebase Rules Unit Testing emulator
 * (@firebase/rules-unit-testing) and audited directly against firestore.rules.
 */

export interface SecurityRuleTestCase {
  id: string;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  actor: 'unauthenticated' | 'owner_verified' | 'owner_unverified' | 'other_user_verified';
  payload?: Record<string, unknown>;
  expected: 'ALLOW' | 'DENY';
}

export const FIRESTORE_RULE_TEST_CASES: SecurityRuleTestCase[] = [
  // Positive paths
  {
    id: 'ALLOW-01',
    name: 'Verified user creates own profile with valid schema and server timestamps',
    operation: 'create',
    path: '/users/alice',
    actor: 'owner_verified',
    expected: 'ALLOW',
  },
  {
    id: 'ALLOW-02',
    name: 'Verified owner creates a valid FCFA transaction under own profile',
    operation: 'create',
    path: '/users/alice/transactions/tx-1001',
    actor: 'owner_verified',
    expected: 'ALLOW',
  },
  {
    id: 'ALLOW-03',
    name: 'Verified owner lists own transactions filtered by ownerId',
    operation: 'list',
    path: '/users/alice/transactions',
    actor: 'owner_verified',
    expected: 'ALLOW',
  },
  {
    id: 'ALLOW-04',
    name: 'Verified owner creates per-month budget doc with YYYY-MM key',
    operation: 'create',
    path: '/users/alice/monthlyBudgets/2026-12',
    actor: 'owner_verified',
    expected: 'ALLOW',
  },

  // Negative paths (Dirty Dozen)
  {
    id: 'DENY-01',
    name: 'Unauthenticated read on transactions is denied',
    operation: 'get',
    path: '/users/alice/transactions/tx-1001',
    actor: 'unauthenticated',
    expected: 'DENY',
  },
  {
    id: 'DENY-02',
    name: 'Cross-tenant read of another user transactions is denied',
    operation: 'get',
    path: '/users/alice/transactions/tx-1001',
    actor: 'other_user_verified',
    expected: 'DENY',
  },
  {
    id: 'DENY-03',
    name: 'Cross-tenant list of another user transactions is denied',
    operation: 'list',
    path: '/users/alice/transactions',
    actor: 'other_user_verified',
    expected: 'DENY',
  },
  {
    id: 'DENY-04',
    name: 'Listing /users collection for PII harvesting is strictly denied',
    operation: 'list',
    path: '/users',
    actor: 'owner_verified',
    expected: 'DENY',
  },
  {
    id: 'DENY-05',
    name: 'Unverified email user write is denied',
    operation: 'create',
    path: '/users/alice/transactions/tx-1002',
    actor: 'owner_unverified',
    expected: 'DENY',
  },
  {
    id: 'DENY-06',
    name: 'Mass assignment with extra role/isAdmin key is denied',
    operation: 'create',
    path: '/users/alice/transactions/tx-1003',
    actor: 'owner_verified',
    payload: { isAdmin: true },
    expected: 'DENY',
  },
  {
    id: 'DENY-07',
    name: 'Client-forged createdAt timestamp is denied',
    operation: 'create',
    path: '/users/alice/transactions/tx-1004',
    actor: 'owner_verified',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'DENY',
  },
  {
    id: 'DENY-08',
    name: 'Mutating immutable ownerId on update is denied',
    operation: 'update',
    path: '/users/alice/transactions/tx-1001',
    actor: 'owner_verified',
    payload: { ownerId: 'bob' },
    expected: 'DENY',
  },
  {
    id: 'DENY-09',
    name: 'Negative transaction amount or identical transfer wallets is denied',
    operation: 'create',
    path: '/users/alice/transactions/tx-1005',
    actor: 'owner_verified',
    payload: { amount: -5000 },
    expected: 'DENY',
  },
  {
    id: 'DENY-10',
    name: 'Oversized string (> 120 chars title) is denied',
    operation: 'create',
    path: '/users/alice/transactions/tx-1006',
    actor: 'owner_verified',
    payload: { title: 'A'.repeat(200) },
    expected: 'DENY',
  },
  {
    id: 'DENY-11',
    name: 'Invalid monthly budget document key (non YYYY-MM) is denied',
    operation: 'create',
    path: '/users/alice/monthlyBudgets/invalid-key',
    actor: 'owner_verified',
    expected: 'DENY',
  },
  {
    id: 'DENY-12',
    name: 'Debt record where paidAmount exceeds totalAmount is denied',
    operation: 'create',
    path: '/users/alice/debts/debt-1',
    actor: 'owner_verified',
    payload: { totalAmount: 10000, paidAmount: 15000 },
    expected: 'DENY',
  },
];
