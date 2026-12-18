import { User } from 'firebase/auth';
import {
  DocumentData,
  Unsubscribe,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase';
import {
  AppDataSnapshot,
  BudgetProject,
  BudgetSettings,
  CategoryBudgets,
  CategoryConfig,
  CategoryId,
  DebtKind,
  DebtRecord,
  MonthlyBudgetRecord,
  MonthlyBudgetsMap,
  PaymentMethod,
  QuickPreset,
  RecurringFrequency,
  RecurringRule,
  SavingsGoal,
  Transaction,
  TransactionType,
  WalletOpeningBalances,
  WalletTransfer,
} from '../types';
import { toISODate } from '../i18n';

const MAX_AMOUNT = 10_000_000_000;
const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_KEY_REGEX = /^\d{4}-\d{2}$/;
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{3,8}$/;
const VALID_WALLETS: PaymentMethod[] = ['cash', 'mobile_money', 'card', 'transfer'];

function sanitizeId(raw: string, prefix = 'doc'): string {
  const cleaned = (raw || '').replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  if (VALID_ID_REGEX.test(cleaned)) return cleaned;
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function sanitizeOptionalId(raw?: string): string {
  if (!raw) return '';
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  return VALID_ID_REGEX.test(cleaned) ? cleaned : '';
}

function sanitizeText(raw: string | undefined, maxLen: number, fallback = ''): string {
  const trimmed = (raw ?? '').trim().slice(0, maxLen);
  return trimmed.length > 0 ? trimmed : fallback;
}

function sanitizeISODate(raw: string | undefined, fallbackToday = true): string {
  if (raw && ISO_DATE_REGEX.test(raw)) return raw;
  return fallbackToday ? toISODate(new Date()) : '';
}

function sanitizeMonthKey(raw: string): string | null {
  return MONTH_KEY_REGEX.test(raw) ? raw : null;
}

function sanitizePositiveAmount(raw: number): number {
  const rounded = Math.round(Number(raw) || 0);
  return Math.min(MAX_AMOUNT, Math.max(1, rounded));
}

function sanitizeNonNegativeAmount(raw: number): number {
  const rounded = Math.round(Number(raw) || 0);
  return Math.min(MAX_AMOUNT, Math.max(0, rounded));
}

function sanitizeColor(raw: string | undefined): string {
  if (raw && HEX_COLOR_REGEX.test(raw)) return raw;
  return '#0F3D91';
}

function sanitizeWallet(raw: string | undefined): PaymentMethod {
  return VALID_WALLETS.includes(raw as PaymentMethod) ? (raw as PaymentMethod) : 'cash';
}

function sanitizeTxType(raw: string | undefined): TransactionType {
  return raw === 'income' ? 'income' : 'expense';
}

function sanitizeFrequency(raw: string | undefined): RecurringFrequency {
  if (raw === 'weekly' || raw === 'yearly') return raw;
  return 'monthly';
}

function sanitizeDebtKind(raw: string | undefined): DebtKind {
  if (raw === 'lent' || raw === 'tontine') return raw;
  return 'borrowed';
}

function sanitizeWalletOpeningBalances(raw?: Partial<WalletOpeningBalances>): WalletOpeningBalances {
  return {
    cash: sanitizeNonNegativeAmount(raw?.cash ?? 0),
    mobile_money: sanitizeNonNegativeAmount(raw?.mobile_money ?? 0),
    card: sanitizeNonNegativeAmount(raw?.card ?? 0),
    transfer: sanitizeNonNegativeAmount(raw?.transfer ?? 0),
  };
}

function sanitizeCategoryBudgets(raw?: CategoryBudgets): CategoryBudgets {
  const out: CategoryBudgets = {};
  if (!raw || typeof raw !== 'object') return out;
  let count = 0;
  for (const [k, v] of Object.entries(raw)) {
    if (count >= 60) break;
    const key = k.trim().slice(0, 64);
    const val = sanitizeNonNegativeAmount(v);
    if (key && val > 0) {
      out[key] = val;
      count++;
    }
  }
  return out;
}

function sanitizeCustomCategories(raw?: CategoryConfig[]): CategoryConfig[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 40).map((cat) => ({
    id: sanitizeId(String(cat.id), 'custom'),
    type: sanitizeTxType(cat.type),
    labelFr: sanitizeText(cat.labelFr, 40, 'Catégorie'),
    labelEn: sanitizeText(cat.labelEn, 40, 'Category'),
    color: sanitizeColor(cat.color),
    icon: cat.icon ?? 'more',
    isCustom: true,
  }));
}

function sanitizeQuickPresets(raw?: QuickPreset[]): QuickPreset[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 25).map((preset) => ({
    id: sanitizeId(preset.id, 'preset'),
    type: sanitizeTxType(preset.type),
    title: sanitizeText(preset.title, 60, 'Opération'),
    amount: sanitizePositiveAmount(preset.amount),
    category: sanitizeText(String(preset.category), 64, 'other_expense'),
    paymentMethod: sanitizeWallet(preset.paymentMethod),
  }));
}

function sanitizeClientTs(raw?: number): number {
  const n = Math.round(Number(raw) || Date.now());
  return Math.min(9_999_999_999_999, Math.max(0, n));
}

// =============================================================================
// USER PROFILE BOOTSTRAP
// =============================================================================
export async function ensureUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = sanitizeText(
    user.displayName ?? user.email?.split('@')[0],
    100,
    'Utilisateur'
  );
  const email = sanitizeText(user.email ?? '', 254, 'user@example.com');
  const photoURL =
    user.photoURL && user.photoURL.startsWith('https://')
      ? user.photoURL.slice(0, 500)
      : '';

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        email,
        photoURL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const data = snap.data();
      if (
        data.displayName !== displayName ||
        data.email !== email ||
        data.photoURL !== photoURL
      ) {
        await updateDoc(ref, {
          displayName,
          email,
          photoURL,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// =============================================================================
// REAL-TIME CLOUD SUBSCRIPTION
// =============================================================================
export interface CloudPreferencesPayload {
  settings: Partial<BudgetSettings>;
  categoryBudgets: CategoryBudgets;
  customCategories: CategoryConfig[];
  quickPresets: QuickPreset[];
}

export interface CloudSubscriptionCallbacks {
  onPreferences: (prefs: CloudPreferencesPayload | null) => void;
  onMonthlyBudgets: (map: MonthlyBudgetsMap) => void;
  onTransactions: (items: Transaction[]) => void;
  onSavingsGoals: (items: SavingsGoal[]) => void;
  onRecurringRules: (items: RecurringRule[]) => void;
  onWalletTransfers: (items: WalletTransfer[]) => void;
  onDebts: (items: DebtRecord[]) => void;
  onProjects: (items: BudgetProject[]) => void;
  onInitialHydrated: (summary: {
    hasPreferences: boolean;
    transactionCount: number;
    totalCloudDocs: number;
  }) => void;
  onError: (err: Error) => void;
}

function docToTransaction(id: string, d: DocumentData): Transaction {
  return {
    id,
    type: sanitizeTxType(d.type),
    amount: sanitizePositiveAmount(d.amount),
    title: sanitizeText(d.title, 120, 'Opération'),
    category: sanitizeText(d.category, 64, 'other_expense'),
    date: sanitizeISODate(d.date, true),
    paymentMethod: sanitizeWallet(d.paymentMethod),
    note: typeof d.note === 'string' && d.note.length > 0 ? d.note : undefined,
    recurringId: typeof d.recurringId === 'string' && d.recurringId.length > 0 ? d.recurringId : undefined,
    projectId: typeof d.projectId === 'string' && d.projectId.length > 0 ? d.projectId : undefined,
    createdAt: sanitizeClientTs(d.clientCreatedAt),
  };
}

function docToSavingsGoal(id: string, d: DocumentData): SavingsGoal {
  return {
    id,
    name: sanitizeText(d.name, 100, 'Objectif'),
    targetAmount: sanitizePositiveAmount(d.targetAmount),
    currentAmount: sanitizeNonNegativeAmount(d.currentAmount),
    deadline: typeof d.deadline === 'string' && d.deadline.length > 0 ? d.deadline : undefined,
    color: sanitizeColor(d.color),
    icon: (d.icon || 'piggy') as SavingsGoal['icon'],
    createdAt: sanitizeClientTs(d.clientCreatedAt),
  };
}

function docToRecurringRule(id: string, d: DocumentData): RecurringRule {
  return {
    id,
    type: sanitizeTxType(d.type),
    title: sanitizeText(d.title, 120, 'Récurrence'),
    amount: sanitizePositiveAmount(d.amount),
    category: sanitizeText(d.category, 64, 'other_expense'),
    paymentMethod: sanitizeWallet(d.paymentMethod),
    frequency: sanitizeFrequency(d.frequency),
    nextDueDate: sanitizeISODate(d.nextDueDate, true),
    active: Boolean(d.active),
    note: typeof d.note === 'string' && d.note.length > 0 ? d.note : undefined,
    lastAppliedDate:
      typeof d.lastAppliedDate === 'string' && d.lastAppliedDate.length > 0
        ? d.lastAppliedDate
        : undefined,
    createdAt: sanitizeClientTs(d.clientCreatedAt),
  };
}

function docToWalletTransfer(id: string, d: DocumentData): WalletTransfer {
  return {
    id,
    fromWallet: sanitizeWallet(d.fromWallet),
    toWallet: sanitizeWallet(d.toWallet),
    amount: sanitizePositiveAmount(d.amount),
    date: sanitizeISODate(d.date, true),
    note: typeof d.note === 'string' && d.note.length > 0 ? d.note : undefined,
    createdAt: sanitizeClientTs(d.clientCreatedAt),
  };
}

function docToDebtRecord(id: string, d: DocumentData): DebtRecord {
  return {
    id,
    kind: sanitizeDebtKind(d.kind),
    personName: sanitizeText(d.personName, 100, 'Contact'),
    totalAmount: sanitizePositiveAmount(d.totalAmount),
    paidAmount: sanitizeNonNegativeAmount(d.paidAmount),
    dueDate: typeof d.dueDate === 'string' && d.dueDate.length > 0 ? d.dueDate : undefined,
    paymentMethod: sanitizeWallet(d.paymentMethod),
    note: typeof d.note === 'string' && d.note.length > 0 ? d.note : undefined,
    createdAt: sanitizeClientTs(d.clientCreatedAt),
  };
}

function docToBudgetProject(id: string, d: DocumentData): BudgetProject {
  return {
    id,
    name: sanitizeText(d.name, 100, 'Projet'),
    budget: sanitizePositiveAmount(d.budget),
    color: sanitizeColor(d.color),
    icon: (d.icon || 'sparkles') as BudgetProject['icon'],
    startDate: typeof d.startDate === 'string' && d.startDate.length > 0 ? d.startDate : undefined,
    endDate: typeof d.endDate === 'string' && d.endDate.length > 0 ? d.endDate : undefined,
    note: typeof d.note === 'string' && d.note.length > 0 ? d.note : undefined,
    createdAt: sanitizeClientTs(d.clientCreatedAt),
  };
}

export function subscribeToUserCloudData(
  uid: string,
  callbacks: CloudSubscriptionCallbacks
): Unsubscribe {
  const readySet = new Set<string>();
  let hasPreferences = false;
  const collectionCounts: Record<string, number> = {};
  let hydratedNotified = false;

  const markReady = (key: string) => {
    readySet.add(key);
    if (!hydratedNotified && readySet.size === 8) {
      hydratedNotified = true;
      const transactionCount = collectionCounts.transactions ?? 0;
      const totalSubDocs = Object.values(collectionCounts).reduce((sum, n) => sum + n, 0);
      callbacks.onInitialHydrated({
        hasPreferences,
        transactionCount,
        totalCloudDocs: totalSubDocs + (hasPreferences ? 1 : 0),
      });
    }
  };

  const reportListenerError = (err: unknown, op: OperationType, path: string) => {
    try {
      handleFirestoreError(err, op, path);
    } catch (wrapped) {
      callbacks.onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
    }
  };

  const unsubs: Unsubscribe[] = [];

  // 1. Preferences
  const prefPath = `users/${uid}/settings/preferences`;
  unsubs.push(
    onSnapshot(
      doc(db, 'users', uid, 'settings', 'preferences'),
      (snap) => {
        if (snap.exists()) {
          hasPreferences = true;
          const d = snap.data();
          callbacks.onPreferences({
            settings: {
              language: d.language === 'en' ? 'en' : 'fr',
              theme: d.theme === 'dark' ? 'dark' : 'light',
              monthlyExpenseLimit: sanitizeNonNegativeAmount(d.monthlyExpenseLimit),
              privacyMode: Boolean(d.privacyMode),
              autoLockMinutes: Math.min(60, Math.max(0, Number(d.autoLockMinutes) || 0)),
              autoApplyRecurring: Boolean(d.autoApplyRecurring),
              walletOpeningBalances: sanitizeWalletOpeningBalances(d.walletOpeningBalances),
            },
            categoryBudgets: sanitizeCategoryBudgets(d.categoryBudgets),
            customCategories: sanitizeCustomCategories(d.customCategories),
            quickPresets: sanitizeQuickPresets(d.quickPresets),
          });
        } else {
          callbacks.onPreferences(null);
        }
        markReady('preferences');
      },
      (err) => reportListenerError(err, OperationType.GET, prefPath)
    )
  );

  // 2. Monthly Budgets
  const mbPath = `users/${uid}/monthlyBudgets`;
  unsubs.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'monthlyBudgets'), where('ownerId', '==', uid), limit(120)),
      (snap) => {
        const map: MonthlyBudgetsMap = {};
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          const key = sanitizeMonthKey(docSnap.id);
          if (key) {
            map[key] = {
              monthlyLimit: sanitizeNonNegativeAmount(d.monthlyLimit),
              categories: sanitizeCategoryBudgets(d.categories),
            };
          }
        });
        collectionCounts.monthlyBudgets = snap.size;
        callbacks.onMonthlyBudgets(map);
        markReady('monthlyBudgets');
      },
      (err) => reportListenerError(err, OperationType.LIST, mbPath)
    )
  );

  // 3. Transactions
  const txPath = `users/${uid}/transactions`;
  unsubs.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'transactions'), where('ownerId', '==', uid), limit(500)),
      (snap) => {
        const list = snap.docs
          .map((docSnap) => docToTransaction(docSnap.id, docSnap.data()))
          .sort((a, b) => {
            if (b.date !== a.date) return b.date.localeCompare(a.date);
            return b.createdAt - a.createdAt;
          });
        collectionCounts.transactions = list.length;
        callbacks.onTransactions(list);
        markReady('transactions');
      },
      (err) => reportListenerError(err, OperationType.LIST, txPath)
    )
  );

  // 4. Savings Goals
  const goalsPath = `users/${uid}/savingsGoals`;
  unsubs.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'savingsGoals'), where('ownerId', '==', uid), limit(100)),
      (snap) => {
        const list = snap.docs
          .map((docSnap) => docToSavingsGoal(docSnap.id, docSnap.data()))
          .sort((a, b) => b.createdAt - a.createdAt);
        collectionCounts.savingsGoals = list.length;
        callbacks.onSavingsGoals(list);
        markReady('savingsGoals');
      },
      (err) => reportListenerError(err, OperationType.LIST, goalsPath)
    )
  );

  // 5. Recurring Rules
  const recPath = `users/${uid}/recurringRules`;
  unsubs.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'recurringRules'), where('ownerId', '==', uid), limit(100)),
      (snap) => {
        const list = snap.docs
          .map((docSnap) => docToRecurringRule(docSnap.id, docSnap.data()))
          .sort((a, b) => b.createdAt - a.createdAt);
        collectionCounts.recurringRules = list.length;
        callbacks.onRecurringRules(list);
        markReady('recurringRules');
      },
      (err) => reportListenerError(err, OperationType.LIST, recPath)
    )
  );

  // 6. Wallet Transfers
  const trPath = `users/${uid}/walletTransfers`;
  unsubs.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'walletTransfers'), where('ownerId', '==', uid), limit(200)),
      (snap) => {
        const list = snap.docs
          .map((docSnap) => docToWalletTransfer(docSnap.id, docSnap.data()))
          .sort((a, b) => b.createdAt - a.createdAt);
        collectionCounts.walletTransfers = list.length;
        callbacks.onWalletTransfers(list);
        markReady('walletTransfers');
      },
      (err) => reportListenerError(err, OperationType.LIST, trPath)
    )
  );

  // 7. Debts
  const debtsPath = `users/${uid}/debts`;
  unsubs.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'debts'), where('ownerId', '==', uid), limit(150)),
      (snap) => {
        const list = snap.docs
          .map((docSnap) => docToDebtRecord(docSnap.id, docSnap.data()))
          .sort((a, b) => b.createdAt - a.createdAt);
        collectionCounts.debts = list.length;
        callbacks.onDebts(list);
        markReady('debts');
      },
      (err) => reportListenerError(err, OperationType.LIST, debtsPath)
    )
  );

  // 8. Projects
  const projPath = `users/${uid}/projects`;
  unsubs.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'projects'), where('ownerId', '==', uid), limit(100)),
      (snap) => {
        const list = snap.docs
          .map((docSnap) => docToBudgetProject(docSnap.id, docSnap.data()))
          .sort((a, b) => b.createdAt - a.createdAt);
        collectionCounts.projects = list.length;
        callbacks.onProjects(list);
        markReady('projects');
      },
      (err) => reportListenerError(err, OperationType.LIST, projPath)
    )
  );

  return () => {
    unsubs.forEach((u) => u());
  };
}

// =============================================================================
// CLOUD CRUD OPERATIONS
// =============================================================================
export async function upsertPreferencesCloud(
  uid: string,
  settings: BudgetSettings,
  categoryBudgets: CategoryBudgets,
  customCategories: CategoryConfig[],
  quickPresets: QuickPreset[]
): Promise<void> {
  const path = `users/${uid}/settings/preferences`;
  const ref = doc(db, 'users', uid, 'settings', 'preferences');
  const mutablePayload = {
    language: settings.language === 'en' ? 'en' : 'fr',
    theme: settings.theme === 'dark' ? 'dark' : 'light',
    monthlyExpenseLimit: sanitizeNonNegativeAmount(settings.monthlyExpenseLimit),
    privacyMode: Boolean(settings.privacyMode),
    autoLockMinutes: Math.min(60, Math.max(0, Math.round(settings.autoLockMinutes || 0))),
    autoApplyRecurring: Boolean(settings.autoApplyRecurring),
    walletOpeningBalances: sanitizeWalletOpeningBalances(settings.walletOpeningBalances),
    categoryBudgets: sanitizeCategoryBudgets(categoryBudgets),
    customCategories: sanitizeCustomCategories(customCategories),
    quickPresets: sanitizeQuickPresets(quickPresets),
    updatedAt: serverTimestamp(),
  };

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, mutablePayload);
    } else {
      await setDoc(ref, {
        ownerId: uid,
        ...mutablePayload,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function upsertMonthlyBudgetCloud(
  uid: string,
  ym: string,
  record: MonthlyBudgetRecord
): Promise<void> {
  const validYM = sanitizeMonthKey(ym);
  if (!validYM) return;
  const path = `users/${uid}/monthlyBudgets/${validYM}`;
  const ref = doc(db, 'users', uid, 'monthlyBudgets', validYM);
  const mutablePayload = {
    monthlyLimit: sanitizeNonNegativeAmount(record.monthlyLimit),
    categories: sanitizeCategoryBudgets(record.categories),
    updatedAt: serverTimestamp(),
  };

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, mutablePayload);
    } else {
      await setDoc(ref, {
        ownerId: uid,
        monthKey: validYM,
        ...mutablePayload,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function buildTransactionCreateData(uid: string, tx: Transaction) {
  return {
    ownerId: uid,
    type: sanitizeTxType(tx.type),
    amount: sanitizePositiveAmount(tx.amount),
    title: sanitizeText(tx.title, 120, 'Opération'),
    category: sanitizeText(String(tx.category), 64, 'other_expense'),
    date: sanitizeISODate(tx.date, true),
    paymentMethod: sanitizeWallet(tx.paymentMethod),
    note: sanitizeText(tx.note, 500, ''),
    recurringId: sanitizeOptionalId(tx.recurringId),
    projectId: sanitizeOptionalId(tx.projectId),
    clientCreatedAt: sanitizeClientTs(tx.createdAt),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

export async function upsertTransactionCloud(
  uid: string,
  tx: Transaction,
  isExisting: boolean
): Promise<void> {
  const docId = sanitizeId(tx.id, 'tx');
  const path = `users/${uid}/transactions/${docId}`;
  const ref = doc(db, 'users', uid, 'transactions', docId);
  try {
    if (isExisting) {
      await updateDoc(ref, {
        type: sanitizeTxType(tx.type),
        amount: sanitizePositiveAmount(tx.amount),
        title: sanitizeText(tx.title, 120, 'Opération'),
        category: sanitizeText(String(tx.category), 64, 'other_expense'),
        date: sanitizeISODate(tx.date, true),
        paymentMethod: sanitizeWallet(tx.paymentMethod),
        note: sanitizeText(tx.note, 500, ''),
        recurringId: sanitizeOptionalId(tx.recurringId),
        projectId: sanitizeOptionalId(tx.projectId),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, buildTransactionCreateData(uid, tx));
    }
  } catch (error) {
    handleFirestoreError(error, isExisting ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function batchCreateTransactionsCloud(
  uid: string,
  transactions: Transaction[],
  existingIds?: Set<string>
): Promise<void> {
  if (transactions.length === 0) return;
  const path = `users/${uid}/transactions`;
  try {
    for (let i = 0; i < transactions.length; i += 400) {
      const batch = writeBatch(db);
      const chunk = transactions.slice(i, i + 400);
      for (const tx of chunk) {
        const docId = sanitizeId(tx.id, 'tx');
        const ref = doc(db, 'users', uid, 'transactions', docId);
        if (existingIds?.has(docId)) {
          batch.update(ref, {
            type: sanitizeTxType(tx.type),
            amount: sanitizePositiveAmount(tx.amount),
            title: sanitizeText(tx.title, 120, 'Opération'),
            category: sanitizeText(String(tx.category), 64, 'other_expense'),
            date: sanitizeISODate(tx.date, true),
            paymentMethod: sanitizeWallet(tx.paymentMethod),
            note: sanitizeText(tx.note, 500, ''),
            recurringId: sanitizeOptionalId(tx.recurringId),
            projectId: sanitizeOptionalId(tx.projectId),
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(ref, buildTransactionCreateData(uid, tx));
        }
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteTransactionCloud(uid: string, txId: string): Promise<void> {
  const docId = sanitizeId(txId, 'tx');
  const path = `users/${uid}/transactions/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'transactions', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function batchDeleteTransactionsCloud(uid: string, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const path = `users/${uid}/transactions`;
  try {
    for (let i = 0; i < ids.length; i += 400) {
      const batch = writeBatch(db);
      for (const id of ids.slice(i, i + 400)) {
        batch.delete(doc(db, 'users', uid, 'transactions', sanitizeId(id, 'tx')));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function batchUpdateTransactionsCategoryCloud(
  uid: string,
  ids: string[],
  category: CategoryId
): Promise<void> {
  if (ids.length === 0) return;
  const path = `users/${uid}/transactions`;
  const cleanCat = sanitizeText(String(category), 64, 'other_expense');
  try {
    for (let i = 0; i < ids.length; i += 400) {
      const batch = writeBatch(db);
      for (const id of ids.slice(i, i + 400)) {
        batch.update(doc(db, 'users', uid, 'transactions', sanitizeId(id, 'tx')), {
          category: cleanCat,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function upsertGoalCloud(
  uid: string,
  goal: SavingsGoal,
  isExisting: boolean
): Promise<void> {
  const docId = sanitizeId(goal.id, 'goal');
  const path = `users/${uid}/savingsGoals/${docId}`;
  const ref = doc(db, 'users', uid, 'savingsGoals', docId);
  const mutable = {
    name: sanitizeText(goal.name, 100, 'Objectif'),
    targetAmount: sanitizePositiveAmount(goal.targetAmount),
    currentAmount: sanitizeNonNegativeAmount(goal.currentAmount),
    deadline: sanitizeISODate(goal.deadline, false),
    color: sanitizeColor(goal.color),
    icon: sanitizeText(String(goal.icon), 32, 'piggy'),
    updatedAt: serverTimestamp(),
  };
  try {
    if (isExisting) {
      await updateDoc(ref, mutable);
    } else {
      await setDoc(ref, {
        ownerId: uid,
        ...mutable,
        clientCreatedAt: sanitizeClientTs(goal.createdAt),
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isExisting ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteGoalCloud(uid: string, goalId: string): Promise<void> {
  const docId = sanitizeId(goalId, 'goal');
  const path = `users/${uid}/savingsGoals/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'savingsGoals', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertRecurringCloud(
  uid: string,
  rule: RecurringRule,
  isExisting: boolean
): Promise<void> {
  const docId = sanitizeId(rule.id, 'rec');
  const path = `users/${uid}/recurringRules/${docId}`;
  const ref = doc(db, 'users', uid, 'recurringRules', docId);
  const mutable = {
    type: sanitizeTxType(rule.type),
    title: sanitizeText(rule.title, 120, 'Récurrence'),
    amount: sanitizePositiveAmount(rule.amount),
    category: sanitizeText(String(rule.category), 64, 'other_expense'),
    paymentMethod: sanitizeWallet(rule.paymentMethod),
    frequency: sanitizeFrequency(rule.frequency),
    nextDueDate: sanitizeISODate(rule.nextDueDate, true),
    active: Boolean(rule.active),
    note: sanitizeText(rule.note, 500, ''),
    lastAppliedDate: sanitizeISODate(rule.lastAppliedDate, false),
    updatedAt: serverTimestamp(),
  };
  try {
    if (isExisting) {
      await updateDoc(ref, mutable);
    } else {
      await setDoc(ref, {
        ownerId: uid,
        ...mutable,
        clientCreatedAt: sanitizeClientTs(rule.createdAt),
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isExisting ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteRecurringCloud(uid: string, ruleId: string): Promise<void> {
  const docId = sanitizeId(ruleId, 'rec');
  const path = `users/${uid}/recurringRules/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'recurringRules', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createTransferCloud(uid: string, transfer: WalletTransfer): Promise<void> {
  if (transfer.fromWallet === transfer.toWallet) return;
  const docId = sanitizeId(transfer.id, 'tr');
  const path = `users/${uid}/walletTransfers/${docId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'walletTransfers', docId), {
      ownerId: uid,
      fromWallet: sanitizeWallet(transfer.fromWallet),
      toWallet: sanitizeWallet(transfer.toWallet),
      amount: sanitizePositiveAmount(transfer.amount),
      date: sanitizeISODate(transfer.date, true),
      note: sanitizeText(transfer.note, 500, ''),
      clientCreatedAt: sanitizeClientTs(transfer.createdAt),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteTransferCloud(uid: string, transferId: string): Promise<void> {
  const docId = sanitizeId(transferId, 'tr');
  const path = `users/${uid}/walletTransfers/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'walletTransfers', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertDebtCloud(
  uid: string,
  debt: DebtRecord,
  isExisting: boolean
): Promise<void> {
  const docId = sanitizeId(debt.id, 'debt');
  const path = `users/${uid}/debts/${docId}`;
  const ref = doc(db, 'users', uid, 'debts', docId);
  const totalAmount = sanitizePositiveAmount(debt.totalAmount);
  const paidAmount = Math.min(totalAmount, sanitizeNonNegativeAmount(debt.paidAmount));
  const mutable = {
    kind: sanitizeDebtKind(debt.kind),
    personName: sanitizeText(debt.personName, 100, 'Contact'),
    totalAmount,
    paidAmount,
    dueDate: sanitizeISODate(debt.dueDate, false),
    paymentMethod: sanitizeWallet(debt.paymentMethod),
    note: sanitizeText(debt.note, 500, ''),
    updatedAt: serverTimestamp(),
  };
  try {
    if (isExisting) {
      await updateDoc(ref, mutable);
    } else {
      await setDoc(ref, {
        ownerId: uid,
        ...mutable,
        clientCreatedAt: sanitizeClientTs(debt.createdAt),
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isExisting ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteDebtCloud(uid: string, debtId: string): Promise<void> {
  const docId = sanitizeId(debtId, 'debt');
  const path = `users/${uid}/debts/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'debts', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertProjectCloud(
  uid: string,
  project: BudgetProject,
  isExisting: boolean
): Promise<void> {
  const docId = sanitizeId(project.id, 'proj');
  const path = `users/${uid}/projects/${docId}`;
  const ref = doc(db, 'users', uid, 'projects', docId);
  const mutable = {
    name: sanitizeText(project.name, 100, 'Projet'),
    budget: sanitizePositiveAmount(project.budget),
    color: sanitizeColor(project.color),
    icon: sanitizeText(String(project.icon), 32, 'sparkles'),
    startDate: sanitizeISODate(project.startDate, false),
    endDate: sanitizeISODate(project.endDate, false),
    note: sanitizeText(project.note, 500, ''),
    updatedAt: serverTimestamp(),
  };
  try {
    if (isExisting) {
      await updateDoc(ref, mutable);
    } else {
      await setDoc(ref, {
        ownerId: uid,
        ...mutable,
        clientCreatedAt: sanitizeClientTs(project.createdAt),
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isExisting ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteProjectCloud(uid: string, projectId: string): Promise<void> {
  const docId = sanitizeId(projectId, 'proj');
  const path = `users/${uid}/projects/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'projects', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// =============================================================================
// FULL SNAPSHOT MIGRATION / IMPORT & CLOUD RESET
// =============================================================================
export async function importSnapshotToCloud(
  uid: string,
  snapshot: AppDataSnapshot
): Promise<void> {
  await upsertPreferencesCloud(
    uid,
    snapshot.settings,
    snapshot.categoryBudgets,
    snapshot.customCategories,
    snapshot.quickPresets
  );

  if (snapshot.monthlyBudgets) {
    for (const [ym, rec] of Object.entries(snapshot.monthlyBudgets)) {
      await upsertMonthlyBudgetCloud(uid, ym, rec);
    }
  }

  // Transactions in chunked batches (check existing IDs so updates never violate immutable createdAt)
  const txSlice = snapshot.transactions.slice(0, 500);
  const existingTxIds = new Set<string>();
  for (const tx of txSlice) {
    const docId = sanitizeId(tx.id, 'tx');
    const snap = await getDoc(doc(db, 'users', uid, 'transactions', docId));
    if (snap.exists()) existingTxIds.add(docId);
  }
  await batchCreateTransactionsCloud(uid, txSlice, existingTxIds);

  for (const goal of snapshot.savingsGoals.slice(0, 100)) {
    const ref = doc(db, 'users', uid, 'savingsGoals', sanitizeId(goal.id, 'goal'));
    const snap = await getDoc(ref);
    await upsertGoalCloud(uid, goal, snap.exists());
  }

  for (const rule of snapshot.recurringRules.slice(0, 100)) {
    const ref = doc(db, 'users', uid, 'recurringRules', sanitizeId(rule.id, 'rec'));
    const snap = await getDoc(ref);
    await upsertRecurringCloud(uid, rule, snap.exists());
  }

  for (const tr of snapshot.walletTransfers.slice(0, 200)) {
    if (tr.fromWallet !== tr.toWallet) {
      const ref = doc(db, 'users', uid, 'walletTransfers', sanitizeId(tr.id, 'tr'));
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await createTransferCloud(uid, tr);
      }
    }
  }

  for (const debt of snapshot.debts.slice(0, 150)) {
    const ref = doc(db, 'users', uid, 'debts', sanitizeId(debt.id, 'debt'));
    const snap = await getDoc(ref);
    await upsertDebtCloud(uid, debt, snap.exists());
  }

  for (const proj of snapshot.projects.slice(0, 100)) {
    const ref = doc(db, 'users', uid, 'projects', sanitizeId(proj.id, 'proj'));
    const snap = await getDoc(ref);
    await upsertProjectCloud(uid, proj, snap.exists());
  }
}

export async function clearAllUserCloudData(
  uid: string,
  ids: {
    transactions: string[];
    monthlyBudgets: string[];
    savingsGoals: string[];
    recurringRules: string[];
    walletTransfers: string[];
    debts: string[];
    projects: string[];
  }
): Promise<void> {
  const targets: { col: string; id: string }[] = [
    ...ids.transactions.map((id) => ({ col: 'transactions', id: sanitizeId(id, 'tx') })),
    ...ids.monthlyBudgets
      .filter((ym) => MONTH_KEY_REGEX.test(ym))
      .map((id) => ({ col: 'monthlyBudgets', id })),
    ...ids.savingsGoals.map((id) => ({ col: 'savingsGoals', id: sanitizeId(id, 'goal') })),
    ...ids.recurringRules.map((id) => ({ col: 'recurringRules', id: sanitizeId(id, 'rec') })),
    ...ids.walletTransfers.map((id) => ({ col: 'walletTransfers', id: sanitizeId(id, 'tr') })),
    ...ids.debts.map((id) => ({ col: 'debts', id: sanitizeId(id, 'debt') })),
    ...ids.projects.map((id) => ({ col: 'projects', id: sanitizeId(id, 'proj') })),
  ];

  const path = `users/${uid}`;
  try {
    for (let i = 0; i < targets.length; i += 400) {
      const batch = writeBatch(db);
      for (const t of targets.slice(i, i + 400)) {
        batch.delete(doc(db, 'users', uid, t.col, t.id));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
