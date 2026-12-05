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

export type CategoryBudgets = Record<string, number>;

export type WalletOpeningBalances = Record<PaymentMethod, number>;

export interface BudgetSettings {
  language: Language;
  theme: ThemeMode;
  monthlyExpenseLimit: number; // 0 means no limit set
  privacyMode: boolean;
  pinHash: string | null;
  autoApplyRecurring: boolean;
  walletOpeningBalances: WalletOpeningBalances;
}

export interface AppDataSnapshot {
  transactions: Transaction[];
  settings: BudgetSettings;
  categoryBudgets: CategoryBudgets;
  savingsGoals: SavingsGoal[];
  recurringRules: RecurringRule[];
  walletTransfers: WalletTransfer[];
  customCategories: CategoryConfig[];
  quickPresets: QuickPreset[];
}
