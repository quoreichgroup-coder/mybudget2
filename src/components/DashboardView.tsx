import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  Camera,
  Check,
  Cpu,
  Eye,
  EyeOff,
  MessageSquareText,
  Mic,
  MicOff,
  Plus,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
  Zap,
} from 'lucide-react';
import {
  BudgetSettings,
  CategoryBudgets,
  CategoryConfig,
  CategoryId,
  Language,
  QuickPreset,
  RecurringRule,
  SavingsGoal,
  Transaction,
  TransactionType,
  WalletTransfer,
} from '../types';
import {
  PAYMENT_METHODS,
  TRANSLATIONS,
  formatDateLocalized,
  formatFCFA,
  formatMonthLabel,
  getCategoryById,
  getCategoryLabel,
  getPaymentMethodLabel,
  toISODate,
} from '../i18n';
import { computeWalletBalances } from '../utils/storage';
import { LocalAIModel, ParsedNaturalEntry, parseNaturalEntry } from '../utils/localAI';
import { CategoryIcon, IconByName } from './CategoryIcon';
import { ExpenseDonutChart } from './ExpenseDonutChart';

interface DashboardViewProps {
  transactions: Transaction[];
  walletTransfers: WalletTransfer[];
  categoryBudgets: CategoryBudgets;
  savingsGoals: SavingsGoal[];
  recurringRules: RecurringRule[];
  quickPresets: QuickPreset[];
  customCategories: CategoryConfig[];
  localAIModel: LocalAIModel;
  settings: BudgetSettings;
  isDemo: boolean;
  onQuickAdd: (type: TransactionType) => void;
  onQuickScanReceipt: () => void;
  onOpenSmartImport: () => void;
  onApplyQuickPreset: (preset: QuickPreset) => void;
  onSaveNaturalEntry: (entry: ParsedNaturalEntry) => void;
  onEditNaturalEntry: (entry: ParsedNaturalEntry) => void;
  onApplyAllDueRecurring: () => void;
  onTogglePrivacy: () => void;
  onEditTransaction: (tx: Transaction) => void;
  onRequestDelete: (tx: Transaction) => void;
  onViewHistory: () => void;
  onViewExpenses: () => void;
  onOpenWallets: () => void;
  onOpenBudgets: () => void;
  onOpenGoals: () => void;
  onOpenSettings: () => void;
  onClearDemo: () => void;
}

export function DashboardView({
  transactions,
  walletTransfers,
  categoryBudgets,
  savingsGoals,
  recurringRules,
  quickPresets,
  customCategories,
  localAIModel,
  settings,
  isDemo,
  onQuickAdd,
  onQuickScanReceipt,
  onOpenSmartImport,
  onApplyQuickPreset,
  onSaveNaturalEntry,
  onEditNaturalEntry,
  onApplyAllDueRecurring,
  onTogglePrivacy,
  onEditTransaction,
  onRequestDelete,
  onViewHistory,
  onViewExpenses,
  onOpenWallets,
  onOpenBudgets,
  onOpenGoals,
  onOpenSettings,
  onClearDemo,
}: DashboardViewProps) {
  const lang: Language = settings.language;
  const masked = settings.privacyMode;
  const t = TRANSLATIONS[lang];

  const [aiQuery, setAiQuery] = useState('');
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
        .SpeechRecognition ||
        (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
          .webkitSpeechRecognition
    );

  const toggleVoiceInput = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };
    const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechCtor) return;
    try {
      const rec = new SpeechCtor();
      rec.lang = lang === 'fr' ? 'fr-FR' : 'en-US';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript;
        if (transcript) setAiQuery(transcript);
      };
      rec.onerror = () => setIsListening(false);
      rec.onend = () => setIsListening(false);
      recognitionRef.current = rec;
      setIsListening(true);
      rec.start();
    } catch {
      setIsListening(false);
    }
  };

  const parsedNatural = useMemo(
    () => parseNaturalEntry(aiQuery, localAIModel),
    [aiQuery, localAIModel]
  );

  const handleNaturalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsedNatural) return;
    onSaveNaturalEntry(parsedNatural);
    setAiQuery('');
  };

  const walletBalances = computeWalletBalances(
    transactions,
    walletTransfers,
    settings.walletOpeningBalances
  );

  const totalIncome = transactions
    .filter((tx) => tx.type === 'income')
    .reduce((sum, tx) => sum + tx.amount, 0);

  const totalExpense = transactions
    .filter((tx) => tx.type === 'expense')
    .reduce((sum, tx) => sum + tx.amount, 0);

  const openingTotal = Object.values(settings.walletOpeningBalances).reduce((s, v) => s + (v || 0), 0);
  const availableBalance = openingTotal + totalIncome - totalExpense;

  // Current month stats
  const now = new Date();
  const todayStr = toISODate(now);
  const currentYearMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const monthTransactions = transactions.filter((tx) => tx.date.startsWith(currentYearMonth));

  const monthIncome = monthTransactions
    .filter((tx) => tx.type === 'income')
    .reduce((sum, tx) => sum + tx.amount, 0);

  const monthExpense = monthTransactions
    .filter((tx) => tx.type === 'expense')
    .reduce((sum, tx) => sum + tx.amount, 0);

  const monthNet = monthIncome - monthExpense;
  const savingsRate =
    monthIncome > 0
      ? Math.max(-100, Math.round(((monthIncome - monthExpense) / monthIncome) * 100))
      : 0;

  // Monthly budget progress & alert state
  const limit = settings.monthlyExpenseLimit;
  const rawBudgetPct = limit > 0 ? Math.round((monthExpense / limit) * 100) : 0;
  const budgetPct = Math.min(100, rawBudgetPct);
  const budgetDiff = limit - monthExpense;
  const isOverBudget = limit > 0 && monthExpense > limit;
  const isNearBudget = limit > 0 && !isOverBudget && rawBudgetPct >= 85;

  // Due recurring items count
  const dueRecurringCount = recurringRules.filter(
    (r) => r.active && r.nextDueDate <= todayStr
  ).length;

  // Recent transactions
  const recentTransactions = [...transactions]
    .sort((a, b) => (b.date !== a.date ? b.date.localeCompare(a.date) : b.createdAt - a.createdAt))
    .slice(0, 6);

  // Expense distribution by category
  const expensePool =
    monthExpense > 0
      ? monthTransactions.filter((tx) => tx.type === 'expense')
      : transactions.filter((tx) => tx.type === 'expense');

  const expensePoolTotal = expensePool.reduce((sum, tx) => sum + tx.amount, 0);

  const categoryAggMap = new Map<CategoryId, { total: number; count: number }>();
  for (const tx of expensePool) {
    const prev = categoryAggMap.get(tx.category) ?? { total: 0, count: 0 };
    categoryAggMap.set(tx.category, { total: prev.total + tx.amount, count: prev.count + 1 });
  }

  const topCategories = Array.from(categoryAggMap.entries())
    .sort((a, b) => b[1].total - a[1].total)
    .map(([categoryId, stats]) => {
      const exactPct = expensePoolTotal > 0 ? (stats.total / expensePoolTotal) * 100 : 0;
      return {
        category: getCategoryById(categoryId, customCategories),
        total: stats.total,
        pct: Math.round(exactPct),
        exactPct,
        count: stats.count,
        avg: stats.count > 0 ? Math.round(stats.total / stats.count) : 0,
      };
    });

  return (
    <div className="space-y-6">
      {/* Due Recurring Transactions Banner */}
      {dueRecurringCount > 0 && (
        <section
          role="status"
          className="rounded-2xl border border-blue-200 dark:border-blue-800 bg-blue-50/80 dark:bg-blue-950/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#0F3D91] text-white flex items-center justify-center shrink-0">
              <CalendarClock className="w-5 h-5" />
            </span>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {dueRecurringCount}{' '}
              {dueRecurringCount === 1 ? t.dueNowBannerSingular : t.dueNowBanner}
            </p>
          </div>
          <button
            type="button"
            onClick={onApplyAllDueRecurring}
            className="min-h-[40px] px-4 py-2 text-xs font-bold text-white bg-[#0F3D91] hover:bg-[#1D4ED8] rounded-xl transition-colors whitespace-nowrap self-start sm:self-auto"
          >
            {t.applyDueBtn}
          </button>
        </section>
      )}

      {/* Visual Budget Warning / Alert System */}
      {(isOverBudget || isNearBudget) && (
        <section
          role={isOverBudget ? 'alert' : 'status'}
          aria-live="polite"
          className={`rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            isOverBudget
              ? 'bg-orange-50 dark:bg-orange-950/40 border-orange-300 dark:border-orange-800 text-slate-900 dark:text-slate-100'
              : 'bg-amber-50/80 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-slate-900 dark:text-slate-100'
          }`}
        >
          <div className="flex items-start gap-3.5 min-w-0">
            <span
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                isOverBudget ? 'bg-orange-600 text-white' : 'bg-amber-500 text-white'
              }`}
            >
              <AlertTriangle className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2
                className={`text-sm sm:text-base font-bold ${
                  isOverBudget
                    ? 'text-orange-900 dark:text-orange-300'
                    : 'text-amber-950 dark:text-amber-300'
                }`}
              >
                {isOverBudget ? t.budgetAlertTitle : t.budgetAlertNearTitle}
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                  {formatFCFA(monthExpense, lang, undefined, masked)}
                </span>{' '}
                /{' '}
                <span className="font-mono tabular-nums">
                  {formatFCFA(limit, lang, undefined, masked)}
                </span>{' '}
                <span className="font-mono tabular-nums font-semibold">({rawBudgetPct}%)</span>
                <span aria-hidden="true" className="mx-1.5">
                  ·
                </span>
                <span
                  className={`font-semibold ${
                    isOverBudget
                      ? 'text-orange-700 dark:text-orange-400'
                      : 'text-amber-800 dark:text-amber-400'
                  }`}
                >
                  {formatFCFA(Math.abs(budgetDiff), lang, undefined, masked)}{' '}
                  {isOverBudget ? t.budgetExceeded : t.budgetRemaining}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onViewExpenses}
              className={`min-h-[40px] px-3.5 py-2 text-xs font-bold rounded-xl transition-colors whitespace-nowrap ${
                isOverBudget
                  ? 'bg-orange-600 hover:bg-orange-700 text-white'
                  : 'bg-amber-600 hover:bg-amber-700 text-white'
              }`}
            >
              {t.budgetAlertViewExpenses}
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap"
            >
              {t.budgetAlertAdjustLimit}
            </button>
          </div>
        </section>
      )}

      {/* Subtle Demo Hint Bar */}
      {isDemo && transactions.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-white dark:bg-slate-900 border border-blue-100 dark:border-slate-800 rounded-2xl text-sm">
          <p className="text-slate-600 dark:text-slate-300">{t.demoBannerText}</p>
          <button
            type="button"
            onClick={onClearDemo}
            className="min-h-[36px] px-3 py-1.5 text-xs font-semibold text-orange-700 dark:text-orange-300 bg-orange-50 dark:bg-orange-950/50 hover:bg-orange-100 dark:hover:bg-orange-900/50 rounded-lg transition-colors whitespace-nowrap"
          >
            {t.clearDemoAction}
          </button>
        </div>
      )}

      {/* Hero Row: Dominant Blue Balance Card + Quick Actions & Monthly Snapshot */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Focal Anchor: Available Balance Hero Card */}
        <section className="lg:col-span-7 relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0B2F75] via-[#0F3D91] to-[#1D4ED8] text-white p-6 sm:p-8 flex flex-col justify-between">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-orange-500/15 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 -left-16 w-64 h-64 rounded-full bg-sky-400/15 blur-3xl"
          />

          <div className="relative">
            <div className="flex items-center justify-between gap-4">
              <span className="text-sm font-medium text-blue-100">{t.availableBalance}</span>
              <div className="flex items-center gap-3">
                <span className="text-xs font-medium text-blue-200">
                  {transactions.length}{' '}
                  {transactions.length === 1 ? t.transactionSingular : t.transactionsCount}
                </span>
                <button
                  type="button"
                  onClick={onTogglePrivacy}
                  aria-label={masked ? t.privacyShow : t.privacyHide}
                  title={masked ? t.privacyShow : t.privacyHide}
                  className="min-h-[36px] min-w-[36px] rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
                >
                  {masked ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="mt-3">
              <p className="text-3xl sm:text-5xl font-extrabold tracking-tight font-mono tabular-nums break-words">
                {formatFCFA(availableBalance, lang, undefined, masked)}
              </p>
              <p className="mt-1.5 text-xs sm:text-sm text-blue-200">{t.allTimeBalance}</p>
            </div>
          </div>

          {/* Automatic Income vs Expense Totals Strip */}
          <div className="relative mt-8 pt-6 border-t border-white/15 grid grid-cols-2 gap-4 sm:gap-6">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-medium text-blue-100">
                <ArrowDownLeft className="w-4 h-4 text-sky-300 shrink-0" />
                <span>{t.totalIncome}</span>
              </div>
              <p className="mt-1.5 text-lg sm:text-2xl font-bold font-mono tabular-nums text-white">
                {formatFCFA(totalIncome, lang, '+', masked)}
              </p>
            </div>

            <div className="border-l border-white/15 pl-4 sm:pl-6">
              <div className="flex items-center gap-1.5 text-xs font-medium text-blue-100">
                <ArrowUpRight className="w-4 h-4 text-orange-300 shrink-0" />
                <span>{t.totalExpenses}</span>
              </div>
              <p className="mt-1.5 text-lg sm:text-2xl font-bold font-mono tabular-nums text-orange-200">
                {formatFCFA(totalExpense, lang, '-', masked)}
              </p>
            </div>
          </div>
        </section>

        {/* Right Column: Quick Add Actions + Monthly Budget Progress */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-4">
          {/* Quick Action Buttons */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onQuickAdd('income')}
              className="min-h-[58px] px-3.5 py-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-[#1D4ED8] hover:bg-blue-50/50 dark:hover:bg-slate-800 text-left flex items-center gap-3 transition-all active:scale-[0.98]"
            >
              <span className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#0F3D91] dark:text-blue-300 flex items-center justify-center shrink-0">
                <ArrowDownLeft className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <span className="block text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                  {t.quickIncome}
                </span>
                <span className="block text-xs text-slate-500 dark:text-slate-400 truncate">
                  {t.typeIncome}
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onQuickAdd('expense')}
              className="min-h-[58px] px-3.5 py-3 rounded-2xl bg-orange-600 hover:bg-orange-700 text-white text-left flex items-center gap-3 transition-all active:scale-[0.98]"
            >
              <span className="w-9 h-9 rounded-xl bg-white/20 text-white flex items-center justify-center shrink-0">
                <ArrowUpRight className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <span className="block text-sm font-bold text-white truncate">
                  {t.quickExpense}
                </span>
                <span className="block text-xs text-orange-100 truncate">{t.typeExpense}</span>
              </div>
            </button>
          </div>

          {/* Scan Receipt & SMS/CSV Smart Import Shortcuts */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onQuickScanReceipt}
              className="min-h-[46px] px-3.5 py-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-[#1D4ED8] hover:bg-slate-50 dark:hover:bg-slate-800/80 text-slate-800 dark:text-slate-100 flex items-center justify-center gap-2 transition-all active:scale-[0.98] whitespace-nowrap"
            >
              <Camera className="w-4 h-4 text-[#0F3D91] dark:text-blue-400 shrink-0" />
              <span className="text-xs font-bold truncate">{t.scanReceiptBtn}</span>
            </button>
            <button
              type="button"
              onClick={onOpenSmartImport}
              className="min-h-[46px] px-3.5 py-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-orange-500 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-slate-800 dark:text-slate-100 flex items-center justify-center gap-2 transition-all active:scale-[0.98] whitespace-nowrap"
            >
              <MessageSquareText className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />
              <span className="text-xs font-bold truncate">
                {lang === 'fr' ? 'Import SMS / CSV' : 'SMS / CSV Import'}
              </span>
            </button>
          </div>

          {/* Monthly Snapshot & Budget Utilization Card */}
          <section className="flex-1 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {formatMonthLabel(currentYearMonth, lang)}
              </h2>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {t.thisMonth}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-4">
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400 block">
                  {t.netThisMonth}
                </span>
                <p
                  className={`mt-1 text-base sm:text-lg font-bold font-mono tabular-nums ${
                    monthNet >= 0
                      ? 'text-[#0F3D91] dark:text-blue-400'
                      : 'text-orange-600 dark:text-orange-400'
                  }`}
                >
                  {formatFCFA(
                    monthNet,
                    lang,
                    monthNet > 0 ? '+' : monthNet < 0 ? '-' : undefined,
                    masked
                  )}
                </p>
              </div>
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400 block">
                  {t.savingsRate}
                </span>
                <p className="mt-1 text-base sm:text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  {savingsRate >= 0 ? (
                    <TrendingUp className="w-4 h-4 text-[#1D4ED8] dark:text-blue-400" />
                  ) : (
                    <TrendingDown className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                  )}
                  <span>{savingsRate}%</span>
                </p>
              </div>
            </div>

            {limit > 0 && (
              <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5">
                    {isOverBudget && (
                      <AlertTriangle className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                    )}
                    <span>{t.monthlyBudget}</span>
                  </span>
                  <span
                    className={`font-mono tabular-nums font-bold ${
                      isOverBudget
                        ? 'text-orange-600 dark:text-orange-400'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {rawBudgetPct}% {t.budgetUsed}
                  </span>
                </div>
                <div className="mt-2 h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isOverBudget
                        ? 'bg-orange-600'
                        : budgetPct >= 85
                          ? 'bg-amber-500'
                          : 'bg-[#1D4ED8]'
                    }`}
                    style={{ width: `${budgetPct}%` }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono tabular-nums">
                    {formatFCFA(monthExpense, lang, undefined, masked)} /{' '}
                    {formatFCFA(limit, lang, undefined, masked)}
                  </span>
                  <span
                    className={`font-semibold truncate ${
                      budgetDiff >= 0
                        ? 'text-[#0F3D91] dark:text-blue-400'
                        : 'text-orange-600 dark:text-orange-400'
                    }`}
                  >
                    {formatFCFA(Math.abs(budgetDiff), lang, undefined, masked)}{' '}
                    {budgetDiff >= 0 ? t.budgetRemaining : t.budgetExceeded}
                  </span>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Local AI 1-Line Natural Entry Bar (100% Offline) */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 inline-flex items-center gap-2">
            <Cpu className="w-4 h-4 text-[#0F3D91] dark:text-blue-400" />
            <span>
              {lang === 'fr' ? 'Saisie rapide IA locale' : 'Local AI Smart Entry'}
            </span>
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'fr'
              ? 'Ex: « 3500 taxi wave hier » ou « 15k courses auchan »'
              : 'e.g. "3500 taxi wave yesterday" or "15k groceries cash"'}
          </span>
        </div>

        <form onSubmit={handleNaturalSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <div className="flex-1 min-w-0 flex items-center gap-2">
            <input
              type="text"
              value={aiQuery}
              onChange={(e) => setAiQuery(e.target.value)}
              placeholder={
                isListening
                  ? lang === 'fr'
                    ? 'Écoute en cours… parlez maintenant'
                    : 'Listening… speak now'
                  : lang === 'fr'
                    ? 'Écrivez ou dictez : montant + libellé + moyen...'
                    : 'Type or speak: amount + label + wallet...'
              }
              className="flex-1 min-w-0 h-11 px-4 text-sm text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-500/15"
            />
            {speechSupported && (
              <button
                type="button"
                onClick={toggleVoiceInput}
                aria-label={lang === 'fr' ? 'Saisie vocale' : 'Voice dictation'}
                title={lang === 'fr' ? 'Dicter au micro' : 'Voice dictation'}
                className={`min-h-[44px] min-w-[44px] rounded-xl border flex items-center justify-center transition-colors shrink-0 ${
                  isListening
                    ? 'bg-orange-600 border-orange-600 text-white animate-pulse'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#1D4ED8] hover:text-[#0F3D91]'
                }`}
              >
                {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={!parsedNatural}
            className="min-h-[44px] px-4 rounded-xl bg-[#0F3D91] hover:bg-[#1D4ED8] disabled:opacity-45 disabled:pointer-events-none text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Check className="w-4 h-4" />
            <span>{lang === 'fr' ? 'Enregistrer' : 'Save'}</span>
          </button>
        </form>

        {parsedNatural && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-700 dark:text-slate-200">
              <strong
                className={`font-mono tabular-nums ${
                  parsedNatural.type === 'income'
                    ? 'text-[#0F3D91] dark:text-blue-400'
                    : 'text-orange-600 dark:text-orange-400'
                }`}
              >
                {formatFCFA(
                  parsedNatural.amount,
                  lang,
                  parsedNatural.type === 'income' ? '+' : '-',
                  masked
                )}
              </strong>
              <span>· {parsedNatural.title}</span>
              <span>· {getCategoryLabel(parsedNatural.category, lang, customCategories)}</span>
              <span>· {getPaymentMethodLabel(parsedNatural.paymentMethod, lang)}</span>
              <span className="text-slate-500 dark:text-slate-400">
                · {formatDateLocalized(parsedNatural.date, lang)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                onEditNaturalEntry(parsedNatural);
                setAiQuery('');
              }}
              className="text-xs font-semibold text-[#1D4ED8] dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              {lang === 'fr' ? 'Ajuster dans le formulaire' : 'Adjust in form'}
            </button>
          </div>
        )}
      </section>

      {/* Wallet Balances Compact Strip (Responsive 2 cols mobile -> 4 cols desktop) */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">{t.walletsTitle}</h2>
          <button
            type="button"
            onClick={onOpenWallets}
            className="min-h-[36px] inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] dark:text-blue-400 hover:underline whitespace-nowrap"
          >
            <span>{t.transferBtn}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {PAYMENT_METHODS.map((pm) => {
            const bal = walletBalances[pm.id];
            return (
              <button
                key={pm.id}
                type="button"
                onClick={onOpenWallets}
                className="text-left bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 hover:border-[#1D4ED8] dark:hover:border-blue-500 px-4 py-3.5 transition-colors"
              >
                <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                  {lang === 'fr' ? pm.labelFr : pm.labelEn}
                </span>
                <span
                  className={`mt-1 block text-sm sm:text-base font-extrabold font-mono tabular-nums truncate ${
                    bal < 0
                      ? 'text-orange-600 dark:text-orange-400'
                      : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {formatFCFA(bal, lang, undefined, masked)}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Quick Presets Strip (1-tap frequent entries) */}
      {quickPresets.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
              <Zap className="w-4 h-4 text-orange-600" />
              <span>{t.quickPresetsTitle}</span>
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">{t.quickPresetsHint}</span>
          </div>

          <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1 md:grid md:grid-cols-4 md:overflow-visible">
            {quickPresets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onApplyQuickPreset(preset)}
                className="min-w-[165px] md:min-w-0 min-h-[52px] px-3.5 py-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-orange-400 dark:hover:border-orange-500 text-left flex items-center justify-between gap-2.5 transition-all active:scale-[0.98] shrink-0"
              >
                <div className="min-w-0">
                  <span className="block text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                    {preset.title}
                  </span>
                  <span className="block text-[11px] font-mono tabular-nums text-orange-600 dark:text-orange-400 font-semibold">
                    {formatFCFA(preset.amount, lang, preset.type === 'income' ? '+' : '-', masked)}
                  </span>
                </div>
                <span className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                  <Plus className="w-3.5 h-3.5" />
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Main Content Split: Recent Transactions + Expense Breakdown Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Recent Transactions */}
        <section className="lg:col-span-6 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 overflow-hidden flex flex-col">
          <div className="px-5 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {t.recentTransactions}
            </h2>
            <button
              type="button"
              onClick={onViewHistory}
              className="min-h-[36px] inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] dark:text-blue-400 hover:underline transition-colors whitespace-nowrap"
            >
              <span>{t.seeAll}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentTransactions.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-[#1D4ED8] dark:text-blue-400 flex items-center justify-center mx-auto mb-3">
                <Wallet className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {t.noTransactionsTitle}
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                {t.noTransactionsDesc}
              </p>
              <button
                type="button"
                onClick={() => onQuickAdd('income')}
                className="mt-5 min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-[#0F3D91] hover:bg-[#1D4ED8] rounded-xl transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>{t.addFirstTransaction}</span>
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentTransactions.map((tx) => {
                const isIncome = tx.type === 'income';
                return (
                  <li
                    key={tx.id}
                    className="px-4 sm:px-6 py-3 flex items-center justify-between gap-2 hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onEditTransaction(tx)}
                      className="flex-1 min-w-0 min-h-[48px] flex items-center gap-3 text-left"
                    >
                      <span
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          isIncome
                            ? 'bg-blue-50 dark:bg-blue-950/60 text-[#0F3D91] dark:text-blue-300'
                            : 'bg-orange-50 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400'
                        }`}
                      >
                        <CategoryIcon
                          category={tx.category}
                          customCategories={customCategories}
                          className="w-5 h-5"
                        />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {tx.title}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                          <span>{getCategoryLabel(tx.category, lang, customCategories)}</span>
                          <span aria-hidden="true" className="mx-1.5">
                            ·
                          </span>
                          <span>{formatDateLocalized(tx.date, lang)}</span>
                          <span aria-hidden="true" className="mx-1.5 hidden sm:inline">
                            ·
                          </span>
                          <span className="hidden sm:inline">
                            {getPaymentMethodLabel(tx.paymentMethod, lang)}
                          </span>
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onEditTransaction(tx)}
                        className="text-right py-1"
                      >
                        <span
                          className={`block text-sm font-bold font-mono tabular-nums ${
                            isIncome
                              ? 'text-[#0F3D91] dark:text-blue-400'
                              : 'text-orange-600 dark:text-orange-400'
                          }`}
                        >
                          {formatFCFA(tx.amount, lang, isIncome ? '+' : '-', masked)}
                        </span>
                        <span className="block text-[11px] text-slate-400 dark:text-slate-500">
                          {isIncome ? t.typeIncome : t.typeExpense}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onRequestDelete(tx)}
                        aria-label={t.deleteBtn}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-orange-600 hover:bg-orange-50 dark:hover:bg-orange-950/40 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Expense Breakdown Donut Chart by Category */}
        <section className="lg:col-span-6 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-5">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {t.categoryBreakdown}
            </h2>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {monthExpense > 0 ? t.thisMonth : t.allPeriods}
            </span>
          </div>

          {topCategories.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-10 text-center">
              {t.noDataForChart}
            </p>
          ) : (
            <ExpenseDonutChart
              slices={topCategories}
              totalAmount={expensePoolTotal}
              centerLabel={t.totalExpenses}
              lang={lang}
              customCategories={customCategories}
              masked={masked}
              compact
            />
          )}
        </section>
      </div>

      {/* Category Budgets & Savings Goals Overview Strip */}
      {(Object.keys(categoryBudgets).length > 0 || savingsGoals.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Top Category Budgets */}
          <section className="lg:col-span-6 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {t.tabCategoryBudgets}
              </h2>
              <button
                type="button"
                onClick={onOpenBudgets}
                className="min-h-[36px] inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                <span>{t.seeAll}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {Object.keys(categoryBudgets).length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4">{t.noLimitSet}</p>
            ) : (
              <div className="space-y-3.5">
                {Object.entries(categoryBudgets)
                  .filter(([, cap]) => cap > 0)
                  .map(([catId, cap]) => {
                    const spent = monthTransactions
                      .filter((tx) => tx.type === 'expense' && tx.category === catId)
                      .reduce((s, tx) => s + tx.amount, 0);
                    const pct = Math.round((spent / cap) * 100);
                    return { catId, cap, spent, pct };
                  })
                  .sort((a, b) => b.pct - a.pct)
                  .slice(0, 3)
                  .map(({ catId, cap, spent, pct }) => {
                    const cat = getCategoryById(catId, customCategories);
                    const over = spent > cap;
                    return (
                      <div key={catId} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                            {lang === 'fr' ? cat.labelFr : cat.labelEn}
                          </span>
                          <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                            {formatFCFA(spent, lang, undefined, masked)} /{' '}
                            {formatFCFA(cap, lang, undefined, masked)}{' '}
                            <strong className={over ? 'text-orange-600 dark:text-orange-400' : ''}>
                              ({pct}%)
                            </strong>
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              over
                                ? 'bg-orange-600'
                                : pct >= 85
                                  ? 'bg-amber-500'
                                  : 'bg-[#1D4ED8]'
                            }`}
                            style={{ width: `${Math.min(100, pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </section>

          {/* Top Savings Goals */}
          <section className="lg:col-span-6 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {t.savingsGoalsTitle}
              </h2>
              <button
                type="button"
                onClick={onOpenGoals}
                className="min-h-[36px] inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                <span>{t.seeAll}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {savingsGoals.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4">{t.noGoalsTitle}</p>
            ) : (
              <div className="space-y-3.5">
                {savingsGoals.slice(0, 3).map((goal) => {
                  const pct =
                    goal.targetAmount > 0
                      ? Math.min(100, Math.round((goal.currentAmount / goal.targetAmount) * 100))
                      : 0;
                  return (
                    <div key={goal.id} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-200 min-w-0">
                          <span
                            className="w-6 h-6 rounded-md text-white flex items-center justify-center shrink-0"
                            style={{ backgroundColor: goal.color }}
                          >
                            <IconByName name={goal.icon} className="w-3.5 h-3.5" />
                          </span>
                          <span className="truncate">{goal.name}</span>
                        </span>
                        <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                          {formatFCFA(goal.currentAmount, lang, undefined, masked)} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${pct}%`, backgroundColor: goal.color }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
