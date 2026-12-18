import {
  AppDataSnapshot,
  BudgetProject,
  BudgetSettings,
  CategoryBudgets,
  CategoryConfig,
  DebtRecord,
  Language,
  MonthlyBudgetsMap,
  PaymentMethod,
  QuickPreset,
  RecurringFrequency,
  RecurringRule,
  SavingsGoal,
  Transaction,
  WalletOpeningBalances,
  WalletTransfer,
} from '../types';
import { getCategoryLabel, getPaymentMethodLabel, toISODate } from '../i18n';

const TRANSACTIONS_KEY = 'mybudget_transactions_v1';
const SETTINGS_KEY = 'mybudget_settings_v1';
const DEMO_FLAG_KEY = 'mybudget_is_demo_v1';
const CATEGORY_BUDGETS_KEY = 'mybudget_category_budgets_v2';
const MONTHLY_BUDGETS_KEY = 'mybudget_monthly_budgets_v3';
const SAVINGS_GOALS_KEY = 'mybudget_savings_goals_v2';
const RECURRING_KEY = 'mybudget_recurring_v2';
const TRANSFERS_KEY = 'mybudget_transfers_v2';
const DEBTS_KEY = 'mybudget_debts_v2';
const PROJECTS_KEY = 'mybudget_projects_v2';
const CUSTOM_CATEGORIES_KEY = 'mybudget_custom_categories_v2';
const QUICK_PRESETS_KEY = 'mybudget_quick_presets_v2';

export const DEFAULT_OPENING_BALANCES: WalletOpeningBalances = {
  mobile_money: 0,
  cash: 0,
  transfer: 0,
  card: 0,
};

export const DEFAULT_SETTINGS: BudgetSettings = {
  language: 'fr',
  theme: 'light',
  monthlyExpenseLimit: 250000,
  privacyMode: false,
  pinHash: null,
  autoLockMinutes: 0,
  autoApplyRecurring: false,
  walletOpeningBalances: { ...DEFAULT_OPENING_BALANCES },
};

export function buildDefaultQuickPresets(): QuickPreset[] {
  return [
    {
      id: 'preset-food',
      type: 'expense',
      title: 'Repas / Déjeuner',
      amount: 2500,
      category: 'food',
      paymentMethod: 'cash',
    },
    {
      id: 'preset-transport',
      type: 'expense',
      title: 'Transport / Taxi',
      amount: 2000,
      category: 'transport',
      paymentMethod: 'cash',
    },
    {
      id: 'preset-internet',
      type: 'expense',
      title: 'Crédit & Internet',
      amount: 5000,
      category: 'other_expense',
      paymentMethod: 'mobile_money',
    },
    {
      id: 'preset-market',
      type: 'expense',
      title: 'Courses marché',
      amount: 15000,
      category: 'food',
      paymentMethod: 'mobile_money',
    },
  ];
}

export function buildSampleCategoryBudgets(): CategoryBudgets {
  return {
    food: 75000,
    transport: 35000,
    housing: 100000,
    health: 25000,
    leisure: 20000,
  };
}

export function getYearMonthKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function shiftYearMonth(ym: string, deltaMonths: number): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y || new Date().getFullYear(), (m ? m - 1 : new Date().getMonth()) + deltaMonths, 1);
  return getYearMonthKey(d);
}

export function buildSampleMonthlyBudgets(): MonthlyBudgetsMap {
  const currentYM = getYearMonthKey();
  const prevYM = shiftYearMonth(currentYM, -1);
  return {
    [prevYM]: {
      monthlyLimit: 240000,
      categories: {
        food: 70000,
        transport: 30000,
        housing: 95000,
        health: 25000,
        leisure: 20000,
      },
    },
    [currentYM]: {
      monthlyLimit: 250000,
      categories: buildSampleCategoryBudgets(),
    },
  };
}

export function buildSampleSavingsGoals(): SavingsGoal[] {
  const now = new Date();
  const future6m = new Date(now.getFullYear(), now.getMonth() + 6, 15);
  const future10m = new Date(now.getFullYear(), now.getMonth() + 10, 1);
  return [
    {
      id: 'goal-emergency',
      name: 'Fonds d’urgence',
      targetAmount: 500000,
      currentAmount: 215000,
      deadline: toISODate(future6m),
      color: '#0F3D91',
      icon: 'piggy',
      createdAt: Date.now() - 86400000 * 30,
    },
    {
      id: 'goal-project',
      name: 'Équipement & Projet',
      targetAmount: 300000,
      currentAmount: 120000,
      deadline: toISODate(future10m),
      color: '#EA580C',
      icon: 'sparkles',
      createdAt: Date.now() - 86400000 * 14,
    },
  ];
}

export function buildSampleRecurringRules(): RecurringRule[] {
  const now = new Date();
  const nextMonthFirst = toISODate(new Date(now.getFullYear(), now.getMonth() + 1, 1));
  const nextMonthFifth = toISODate(new Date(now.getFullYear(), now.getMonth() + 1, 5));
  const nextWeek = toISODate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 5));
  return [
    {
      id: 'rec-salary',
      type: 'income',
      title: 'Salaire mensuel',
      amount: 350000,
      category: 'salary',
      paymentMethod: 'transfer',
      frequency: 'monthly',
      nextDueDate: nextMonthFirst,
      active: true,
      note: 'Virement mensuel automatique',
      createdAt: Date.now() - 86400000 * 20,
    },
    {
      id: 'rec-rent',
      type: 'expense',
      title: 'Loyer mensuel',
      amount: 95000,
      category: 'housing',
      paymentMethod: 'mobile_money',
      frequency: 'monthly',
      nextDueDate: nextMonthFifth,
      active: true,
      note: 'Paiement propriétaire',
      createdAt: Date.now() - 86400000 * 20,
    },
    {
      id: 'rec-internet',
      type: 'expense',
      title: 'Forfait Fibre / Mobile',
      amount: 15000,
      category: 'other_expense',
      paymentMethod: 'mobile_money',
      frequency: 'monthly',
      nextDueDate: nextWeek,
      active: true,
      createdAt: Date.now() - 86400000 * 10,
    },
  ];
}

export function buildSampleTransactions(): Transaction[] {
  const now = new Date();
  const makeDate = (daysAgo: number) => {
    const d = new Date(now.getFullYear(), now.getMonth(), Math.max(1, now.getDate() - daysAgo));
    return toISODate(d);
  };
  const makePrevMonthDate = (monthsAgo: number, day: number) => {
    const d = new Date(now.getFullYear(), now.getMonth() - monthsAgo, day);
    return toISODate(d);
  };

  return [
    {
      id: 'sample-1',
      type: 'income',
      amount: 350000,
      title: 'Salaire mensuel / Monthly Salary',
      category: 'salary',
      date: makeDate(Math.min(now.getDate() - 1, 20)),
      paymentMethod: 'transfer',
      note: 'Virement principal',
      createdAt: Date.now() - 86400000 * 10,
    },
    {
      id: 'sample-2',
      type: 'expense',
      amount: 95000,
      title: 'Loyer appartement / Rent',
      category: 'housing',
      date: makeDate(Math.min(now.getDate() - 1, 18)),
      paymentMethod: 'mobile_money',
      note: 'Paiement mensuel',
      createdAt: Date.now() - 86400000 * 9,
    },
    {
      id: 'sample-3',
      type: 'income',
      amount: 85000,
      title: 'Prestation design / Freelance',
      category: 'freelance',
      date: makeDate(Math.min(now.getDate() - 1, 12)),
      paymentMethod: 'mobile_money',
      createdAt: Date.now() - 86400000 * 6,
    },
    {
      id: 'sample-4',
      type: 'expense',
      amount: 32500,
      title: 'Courses & Marché / Groceries',
      category: 'food',
      date: makeDate(Math.min(now.getDate() - 1, 7)),
      paymentMethod: 'cash',
      createdAt: Date.now() - 86400000 * 4,
    },
    {
      id: 'sample-5',
      type: 'expense',
      amount: 18500,
      title: 'Pharmacie & Soins / Pharmacy',
      category: 'health',
      date: makeDate(Math.min(now.getDate() - 1, 5)),
      paymentMethod: 'mobile_money',
      createdAt: Date.now() - 86400000 * 4,
    },
    {
      id: 'sample-6',
      type: 'expense',
      amount: 25000,
      title: 'Formation en ligne / Online Course',
      category: 'education',
      date: makeDate(Math.min(now.getDate() - 1, 3)),
      paymentMethod: 'card',
      createdAt: Date.now() - 86400000 * 3,
    },
    {
      id: 'sample-7',
      type: 'expense',
      amount: 15000,
      title: 'Carburant & Transport / Fuel',
      category: 'transport',
      date: makeDate(1),
      paymentMethod: 'cash',
      createdAt: Date.now() - 86400000 * 1,
    },
    {
      id: 'sample-8',
      type: 'expense',
      amount: 12000,
      title: 'Cinéma & Sortie / Cinema',
      category: 'leisure',
      date: makeDate(0),
      paymentMethod: 'mobile_money',
      createdAt: Date.now() - 3600000 * 2,
    },
    // Previous months for 6-month chart history
    {
      id: 'sample-prev-1',
      type: 'income',
      amount: 350000,
      title: 'Salaire mensuel / Salary',
      category: 'salary',
      date: makePrevMonthDate(1, 2),
      paymentMethod: 'transfer',
      createdAt: Date.now() - 86400000 * 35,
    },
    {
      id: 'sample-prev-2',
      type: 'expense',
      amount: 245000,
      title: 'Dépenses du mois / Monthly Expenses',
      category: 'housing',
      date: makePrevMonthDate(1, 14),
      paymentMethod: 'mobile_money',
      createdAt: Date.now() - 86400000 * 30,
    },
    {
      id: 'sample-prev-3',
      type: 'income',
      amount: 390000,
      title: 'Salaire & Prime / Salary & Bonus',
      category: 'salary',
      date: makePrevMonthDate(2, 3),
      paymentMethod: 'transfer',
      createdAt: Date.now() - 86400000 * 65,
    },
    {
      id: 'sample-prev-4',
      type: 'expense',
      amount: 270000,
      title: 'Charges & Alimentation / Living Costs',
      category: 'food',
      date: makePrevMonthDate(2, 18),
      paymentMethod: 'cash',
      createdAt: Date.now() - 86400000 * 60,
    },
  ];
}

export function buildSampleTransfers(): WalletTransfer[] {
  const now = new Date();
  const dateStr = toISODate(new Date(now.getFullYear(), now.getMonth(), Math.max(1, now.getDate() - 10)));
  return [
    {
      id: 'transfer-sample-1',
      fromWallet: 'transfer',
      toWallet: 'mobile_money',
      amount: 120000,
      date: dateStr,
      note: 'Recharge Mobile Money',
      createdAt: Date.now() - 86400000 * 8,
    },
    {
      id: 'transfer-sample-2',
      fromWallet: 'mobile_money',
      toWallet: 'cash',
      amount: 60000,
      date: dateStr,
      note: 'Retrait espèces',
      createdAt: Date.now() - 86400000 * 7,
    },
  ];
}

export function buildSampleDebts(): DebtRecord[] {
  const now = new Date();
  const nextMonth = toISODate(new Date(now.getFullYear(), now.getMonth() + 1, 5));
  const inTwoWeeks = toISODate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 14));
  return [
    {
      id: 'debt-sample-1',
      kind: 'tontine',
      personName: 'Tontine Collègues (25 000/mois)',
      totalAmount: 300000,
      paidAmount: 100000,
      dueDate: nextMonth,
      paymentMethod: 'mobile_money',
      note: 'Tour prévu dans 4 mois',
      createdAt: Date.now() - 86400000 * 20,
    },
    {
      id: 'debt-sample-2',
      kind: 'lent',
      personName: 'Moussa D.',
      totalAmount: 35000,
      paidAmount: 15000,
      dueDate: inTwoWeeks,
      paymentMethod: 'mobile_money',
      note: 'Avance dépannage',
      createdAt: Date.now() - 86400000 * 12,
    },
  ];
}

export function buildSampleProjects(): BudgetProject[] {
  const now = new Date();
  const start = toISODate(new Date(now.getFullYear(), now.getMonth(), 1));
  const end = toISODate(new Date(now.getFullYear(), now.getMonth() + 2, 28));
  return [
    {
      id: 'proj-sample-1',
      name: 'Fêtes & Cérémonie de fin d’année',
      budget: 150000,
      color: '#EA580C',
      icon: 'sparkles',
      startDate: start,
      endDate: end,
      note: 'Cadeaux, repas de famille et déplacements',
      createdAt: Date.now() - 86400000 * 15,
    },
    {
      id: 'proj-sample-2',
      name: 'Formation & Équipement Pro',
      budget: 120000,
      color: '#0F3D91',
      icon: 'graduation',
      startDate: start,
      endDate: end,
      note: 'Cours en ligne et accessoires de travail',
      createdAt: Date.now() - 86400000 * 10,
    },
  ];
}

function safeReadJSON<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function safeWriteJSON(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadInitialTransactions(): { transactions: Transaction[]; isDemo: boolean } {
  try {
    const raw = localStorage.getItem(TRANSACTIONS_KEY);
    if (raw === null) {
      const seeded = buildSampleTransactions();
      localStorage.setItem(TRANSACTIONS_KEY, JSON.stringify(seeded));
      localStorage.setItem(DEMO_FLAG_KEY, 'true');
      return { transactions: seeded, isDemo: true };
    }
    const parsed = JSON.parse(raw);
    const isDemo = localStorage.getItem(DEMO_FLAG_KEY) === 'true';
    if (Array.isArray(parsed)) {
      return { transactions: parsed, isDemo };
    }
    return { transactions: [], isDemo: false };
  } catch {
    return { transactions: [], isDemo: false };
  }
}

export function saveTransactions(transactions: Transaction[], markNonDemo = false): void {
  safeWriteJSON(TRANSACTIONS_KEY, transactions);
  if (markNonDemo) {
    try {
      localStorage.setItem(DEMO_FLAG_KEY, 'false');
    } catch {
      // Ignore
    }
  }
}

export function setDemoFlag(isDemo: boolean): void {
  try {
    localStorage.setItem(DEMO_FLAG_KEY, isDemo ? 'true' : 'false');
  } catch {
    // Ignore
  }
}

export function loadSettings(): BudgetSettings {
  const parsed = safeReadJSON<Partial<BudgetSettings>>(SETTINGS_KEY);
  if (!parsed) return { ...DEFAULT_SETTINGS, walletOpeningBalances: { ...DEFAULT_OPENING_BALANCES } };
  const opening = parsed.walletOpeningBalances ?? DEFAULT_OPENING_BALANCES;
  return {
    language: parsed.language === 'en' ? 'en' : 'fr',
    theme: parsed.theme === 'dark' ? 'dark' : 'light',
    monthlyExpenseLimit:
      typeof parsed.monthlyExpenseLimit === 'number' && parsed.monthlyExpenseLimit >= 0
        ? parsed.monthlyExpenseLimit
        : 250000,
    privacyMode: Boolean(parsed.privacyMode),
    pinHash: typeof parsed.pinHash === 'string' && parsed.pinHash.length > 0 ? parsed.pinHash : null,
    autoLockMinutes:
      typeof parsed.autoLockMinutes === 'number' && parsed.autoLockMinutes >= 0
        ? parsed.autoLockMinutes
        : 0,
    autoApplyRecurring: Boolean(parsed.autoApplyRecurring),
    walletOpeningBalances: {
      mobile_money: Number(opening.mobile_money) || 0,
      cash: Number(opening.cash) || 0,
      transfer: Number(opening.transfer) || 0,
      card: Number(opening.card) || 0,
    },
  };
}

export function saveSettings(settings: BudgetSettings): void {
  safeWriteJSON(SETTINGS_KEY, settings);
}

export function loadCategoryBudgets(isDemo: boolean): CategoryBudgets {
  const existing = safeReadJSON<CategoryBudgets>(CATEGORY_BUDGETS_KEY);
  if (existing && typeof existing === 'object') return existing;
  const seed = isDemo ? buildSampleCategoryBudgets() : {};
  safeWriteJSON(CATEGORY_BUDGETS_KEY, seed);
  return seed;
}

export function saveCategoryBudgets(budgets: CategoryBudgets): void {
  safeWriteJSON(CATEGORY_BUDGETS_KEY, budgets);
}

export function loadMonthlyBudgets(
  isDemo: boolean,
  fallbackLimit: number,
  fallbackCategories: CategoryBudgets
): MonthlyBudgetsMap {
  const existing = safeReadJSON<MonthlyBudgetsMap>(MONTHLY_BUDGETS_KEY);
  if (existing !== null && typeof existing === 'object' && !Array.isArray(existing)) {
    return existing;
  }
  const currentYM = getYearMonthKey();
  const seeded: MonthlyBudgetsMap = isDemo
    ? buildSampleMonthlyBudgets()
    : {
        [currentYM]: {
          monthlyLimit: fallbackLimit,
          categories: { ...fallbackCategories },
        },
      };
  safeWriteJSON(MONTHLY_BUDGETS_KEY, seeded);
  return seeded;
}

export function saveMonthlyBudgets(map: MonthlyBudgetsMap): void {
  safeWriteJSON(MONTHLY_BUDGETS_KEY, map);
}

export function loadSavingsGoals(isDemo: boolean): SavingsGoal[] {
  const existing = safeReadJSON<SavingsGoal[]>(SAVINGS_GOALS_KEY);
  if (Array.isArray(existing)) return existing;
  const seed = isDemo ? buildSampleSavingsGoals() : [];
  safeWriteJSON(SAVINGS_GOALS_KEY, seed);
  return seed;
}

export function saveSavingsGoals(goals: SavingsGoal[]): void {
  safeWriteJSON(SAVINGS_GOALS_KEY, goals);
}

export function loadRecurringRules(isDemo: boolean): RecurringRule[] {
  const existing = safeReadJSON<RecurringRule[]>(RECURRING_KEY);
  if (Array.isArray(existing)) return existing;
  const seed = isDemo ? buildSampleRecurringRules() : [];
  safeWriteJSON(RECURRING_KEY, seed);
  return seed;
}

export function saveRecurringRules(rules: RecurringRule[]): void {
  safeWriteJSON(RECURRING_KEY, rules);
}

export function loadWalletTransfers(isDemo: boolean): WalletTransfer[] {
  const existing = safeReadJSON<WalletTransfer[]>(TRANSFERS_KEY);
  if (Array.isArray(existing)) return existing;
  const seed = isDemo ? buildSampleTransfers() : [];
  safeWriteJSON(TRANSFERS_KEY, seed);
  return seed;
}

export function saveWalletTransfers(transfers: WalletTransfer[]): void {
  safeWriteJSON(TRANSFERS_KEY, transfers);
}

export function loadDebts(isDemo: boolean): DebtRecord[] {
  const existing = safeReadJSON<DebtRecord[]>(DEBTS_KEY);
  if (Array.isArray(existing)) return existing;
  const seed = isDemo ? buildSampleDebts() : [];
  safeWriteJSON(DEBTS_KEY, seed);
  return seed;
}

export function saveDebts(debts: DebtRecord[]): void {
  safeWriteJSON(DEBTS_KEY, debts);
}

export function loadProjects(isDemo: boolean): BudgetProject[] {
  const existing = safeReadJSON<BudgetProject[]>(PROJECTS_KEY);
  if (Array.isArray(existing)) return existing;
  const seed = isDemo ? buildSampleProjects() : [];
  safeWriteJSON(PROJECTS_KEY, seed);
  return seed;
}

export function saveProjects(projects: BudgetProject[]): void {
  safeWriteJSON(PROJECTS_KEY, projects);
}

export function loadCustomCategories(): CategoryConfig[] {
  const existing = safeReadJSON<CategoryConfig[]>(CUSTOM_CATEGORIES_KEY);
  if (Array.isArray(existing)) return existing;
  return [];
}

export function saveCustomCategories(categories: CategoryConfig[]): void {
  safeWriteJSON(CUSTOM_CATEGORIES_KEY, categories);
}

export function loadQuickPresets(): QuickPreset[] {
  const existing = safeReadJSON<QuickPreset[]>(QUICK_PRESETS_KEY);
  if (Array.isArray(existing)) return existing;
  const seed = buildDefaultQuickPresets();
  safeWriteJSON(QUICK_PRESETS_KEY, seed);
  return seed;
}

export function saveQuickPresets(presets: QuickPreset[]): void {
  safeWriteJSON(QUICK_PRESETS_KEY, presets);
}

export function advanceRecurringDate(isoDate: string, frequency: RecurringFrequency): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return toISODate(new Date());
  if (frequency === 'weekly') {
    const base = new Date(y, m - 1, d);
    base.setDate(base.getDate() + 7);
    return toISODate(base);
  }
  if (frequency === 'yearly') {
    const targetYear = y + 1;
    const maxDay = new Date(targetYear, m, 0).getDate();
    return toISODate(new Date(targetYear, m - 1, Math.min(d, maxDay)));
  }
  // Monthly: advance by 1 calendar month while clamping end-of-month days (e.g. Jan 31 -> Feb 28/29)
  const targetMonthIndex = m; // (m - 1) + 1
  const targetYear = y + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = targetMonthIndex % 12;
  const maxDay = new Date(targetYear, normalizedMonth + 1, 0).getDate();
  return toISODate(new Date(targetYear, normalizedMonth, Math.min(d, maxDay)));
}

export function computeWalletBalances(
  transactions: Transaction[],
  transfers: WalletTransfer[],
  openingBalances: WalletOpeningBalances
): Record<PaymentMethod, number> {
  const totals: Record<PaymentMethod, number> = {
    mobile_money: openingBalances.mobile_money || 0,
    cash: openingBalances.cash || 0,
    transfer: openingBalances.transfer || 0,
    card: openingBalances.card || 0,
  };

  for (const tx of transactions) {
    const key = tx.paymentMethod in totals ? tx.paymentMethod : 'cash';
    totals[key] += tx.type === 'income' ? tx.amount : -tx.amount;
  }

  for (const tr of transfers) {
    if (tr.fromWallet in totals) totals[tr.fromWallet] -= tr.amount;
    if (tr.toWallet in totals) totals[tr.toWallet] += tr.amount;
  }

  return totals;
}

export function exportTransactionsToCSV(
  transactions: Transaction[],
  lang: Language,
  customCategories: CategoryConfig[] = []
): void {
  const headers =
    lang === 'fr'
      ? ['Date', 'Type', 'Libellé', 'Catégorie', 'Portefeuille', 'Montant (FCFA)', 'Note']
      : ['Date', 'Type', 'Description', 'Category', 'Wallet', 'Amount (FCFA)', 'Note'];

  const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;

  const rows = transactions.map((tx) => {
    const typeLabel =
      tx.type === 'income'
        ? lang === 'fr'
          ? 'Revenu'
          : 'Income'
        : lang === 'fr'
          ? 'Dépense'
          : 'Expense';
    const signedAmount = tx.type === 'income' ? tx.amount : -tx.amount;
    return [
      tx.date,
      typeLabel,
      escapeCsv(tx.title),
      escapeCsv(getCategoryLabel(tx.category, lang, customCategories)),
      escapeCsv(getPaymentMethodLabel(tx.paymentMethod, lang)),
      String(signedAmount),
      escapeCsv(tx.note ?? ''),
    ].join(',');
  });

  const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `mybudget-${toISODate(new Date())}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportFullBackupToJSON(snapshot: AppDataSnapshot): void {
  // Exclude pinHash from exported JSON so user never gets locked out on restore
  const safeSettings: BudgetSettings = { ...snapshot.settings, pinHash: null };
  const payload = {
    app: 'MyBudget',
    version: 2,
    exportedAt: new Date().toISOString(),
    ...snapshot,
    settings: safeSettings,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `mybudget-backup-${toISODate(new Date())}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export interface ImportedBackupPayload {
  transactions: Transaction[];
  categoryBudgets?: CategoryBudgets;
  monthlyBudgets?: MonthlyBudgetsMap;
  savingsGoals?: SavingsGoal[];
  recurringRules?: RecurringRule[];
  walletTransfers?: WalletTransfer[];
  debts?: DebtRecord[];
  projects?: BudgetProject[];
  customCategories?: CategoryConfig[];
  quickPresets?: QuickPreset[];
}

export function parseImportedBackupJSON(text: string): ImportedBackupPayload | null {
  try {
    const parsed = JSON.parse(text);
    const list = Array.isArray(parsed) ? parsed : parsed?.transactions;
    if (!Array.isArray(list)) return null;
    const valid: Transaction[] = [];
    for (const item of list) {
      if (
        item &&
        (item.type === 'income' || item.type === 'expense') &&
        typeof item.amount === 'number' &&
        item.amount > 0 &&
        typeof item.title === 'string' &&
        typeof item.date === 'string'
      ) {
        valid.push({
          id: typeof item.id === 'string' ? item.id : `tx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          type: item.type,
          amount: Math.round(item.amount),
          title: item.title.trim(),
          category: item.category || (item.type === 'income' ? 'other_income' : 'other_expense'),
          date: item.date,
          paymentMethod: item.paymentMethod || 'cash',
          note: typeof item.note === 'string' ? item.note : undefined,
          recurringId: typeof item.recurringId === 'string' ? item.recurringId : undefined,
          projectId: typeof item.projectId === 'string' ? item.projectId : undefined,
          createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
        });
      }
    }

    return {
      transactions: valid,
      categoryBudgets:
        parsed && typeof parsed.categoryBudgets === 'object' && !Array.isArray(parsed.categoryBudgets)
          ? parsed.categoryBudgets
          : undefined,
      monthlyBudgets:
        parsed && typeof parsed.monthlyBudgets === 'object' && !Array.isArray(parsed.monthlyBudgets)
          ? parsed.monthlyBudgets
          : undefined,
      savingsGoals: Array.isArray(parsed?.savingsGoals) ? parsed.savingsGoals : undefined,
      recurringRules: Array.isArray(parsed?.recurringRules) ? parsed.recurringRules : undefined,
      walletTransfers: Array.isArray(parsed?.walletTransfers) ? parsed.walletTransfers : undefined,
      debts: Array.isArray(parsed?.debts) ? parsed.debts : undefined,
      projects: Array.isArray(parsed?.projects) ? parsed.projects : undefined,
      customCategories: Array.isArray(parsed?.customCategories) ? parsed.customCategories : undefined,
      quickPresets: Array.isArray(parsed?.quickPresets) ? parsed.quickPresets : undefined,
    };
  } catch {
    return null;
  }
}
