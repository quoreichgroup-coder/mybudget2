export type Language = 'fr' | 'en';

export type ThemeMode = 'light' | 'dark';

export type TransactionType = 'income' | 'expense';

export type PaymentMethod = 'cash' | 'mobile_money' | 'card' | 'transfer';

export type TabView = 'dashboard' | 'planning' | 'history' | 'analytics' | 'settings';

export type RecurringFrequency = 'weekly' | 'monthly' | 'yearly';

export type CustomIconName =
  | 'briefcase'
  | 'laptop'
  | 'store'
  | 'gift'
  | 'wallet'
  | 'utensils'
  | 'car'
  | 'home'
  | 'heart'
  | 'graduation'
  | 'sparkles'
  | 'more'
  | 'phone'
  | 'wifi'
  | 'shopping'
  | 'coffee'
  | 'plane'
  | 'piggy'
  | 'users'
  | 'zap'
  | 'music'
  | 'dumbbell';

export type BuiltInCategoryId =
  | 'salary'
  | 'freelance'
  | 'business'
  | 'gift'
  | 'other_income'
  | 'food'
  | 'transport'
  | 'housing'
  | 'health'
  | 'education'
  | 'leisure'
  | 'other_expense';

export type CategoryId = BuiltInCategoryId | (string & {});

export interface CategoryConfig {
  id: CategoryId;
  type: TransactionType;
  labelFr: string;
  labelEn: string;
  color: string; // Hex color for charts & badges
  icon?: CustomIconName;
  isCustom?: boolean;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number; // Always positive integer in FCFA
  title: string;
  category: CategoryId;
  date: string; // YYYY-MM-DD
  paymentMethod: PaymentMethod;
  note?: string;
  recurringId?: string;
  projectId?: string;
  createdAt: number;
}

export interface SavingsGoal {
  id: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  deadline?: string; // YYYY-MM-DD
  color: string;
  icon: CustomIconName;
  createdAt: number;
}

export interface RecurringRule {
  id: string;
  type: TransactionType;
  title: string;
  amount: number;
  category: CategoryId;
  paymentMethod: PaymentMethod;
  frequency: RecurringFrequency;
  nextDueDate: string; // YYYY-MM-DD
  active: boolean;
  note?: string;
  lastAppliedDate?: string;
  createdAt: number;
}

export interface WalletTransfer {
  id: string;
  fromWallet: PaymentMethod;
  toWallet: PaymentMethod;
  amount: number;
  date: string; // YYYY-MM-DD
  note?: string;
  createdAt: number;
}

export interface QuickPreset {
  id: string;
  type: TransactionType;
  title: string;
  amount: number;
  category: CategoryId;
  paymentMethod: PaymentMethod;
}

export type DebtKind = 'lent' | 'borrowed' | 'tontine';

export interface DebtRecord {
  id: string;
  kind: DebtKind;
  personName: string; // Person or tontine group name
  totalAmount: number;
  paidAmount: number;
  dueDate?: string; // YYYY-MM-DD
  paymentMethod: PaymentMethod;
  note?: string;
  createdAt: number;
}

export interface BudgetProject {
  id: string;
  name: string;
  budget: number; // Target budget in FCFA
  color: string;
  icon: CustomIconName;
  startDate?: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  note?: string;
  createdAt: number;
}

export interface ReminderItem {
  id: string;
  kind: 'recurring' | 'debt' | 'tontine';
  title: string;
  amount: number;
  dueDate: string; // YYYY-MM-DD
  daysUntil: number; // negative = overdue, 0 = today, 1..3 = upcoming
  sourceId: string;
  isIncome: boolean;
}

export type CategoryBudgets = Record<string, number>;

export interface MonthlyBudgetRecord {
  monthlyLimit: number; // Global monthly expense limit for YYYY-MM
  categories: CategoryBudgets; // Category limits for YYYY-MM
}

export type MonthlyBudgetsMap = Record<string, MonthlyBudgetRecord>; // Keyed by YYYY-MM

export type WalletOpeningBalances = Record<PaymentMethod, number>;

export interface BudgetSettings {
  language: Language;
  theme: ThemeMode;
  monthlyExpenseLimit: number; // 0 means no limit set
  privacyMode: boolean;
  pinHash: string | null;
  autoLockMinutes: number; // 0 = disabled, or 2 / 5 / 15 minutes
  autoApplyRecurring: boolean;
  walletOpeningBalances: WalletOpeningBalances;
}

export interface AppDataSnapshot {
  transactions: Transaction[];
  settings: BudgetSettings;
  categoryBudgets: CategoryBudgets;
  monthlyBudgets?: MonthlyBudgetsMap;
  savingsGoals: SavingsGoal[];
  recurringRules: RecurringRule[];
  walletTransfers: WalletTransfer[];
  debts: DebtRecord[];
  projects: BudgetProject[];
  customCategories: CategoryConfig[];
  quickPresets: QuickPreset[];
}
