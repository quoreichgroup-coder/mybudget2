import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  Camera,
  Check,
  Eye,
  EyeOff,
  Gauge,
  MessageSquareText,
  Mic,
  MicOff,
  Plus,
  RefreshCw,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  BudgetSettings,
  CategoryBudgets,
  CategoryConfig,
  CategoryId,
  Language,
  MonthlyBudgetsMap,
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
import {
  DEFAULT_ROLLOVER_SETTINGS,
  PaceStatus,
  RolloverSettings,
  computeMonthBudgetIntelligence,
} from '../utils/budgetIntelligence';
import { CategoryIcon, IconByName } from './CategoryIcon';
import { ExpenseDonutChart } from './ExpenseDonutChart';

interface DashboardViewProps {
  transactions: Transaction[];
  walletTransfers: WalletTransfer[];
  categoryBudgets: CategoryBudgets;
  monthlyBudgets?: MonthlyBudgetsMap;
  rolloverSettings?: RolloverSettings;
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

function getPaceStatusText(status: PaceStatus, lang: Language): string {
  if (lang === 'fr') {
    switch (status) {
      case 'over':
        return 'Dépassé';
      case 'fast':
        return 'Rythme rapide';
      case 'caution':
        return 'Proche du seuil';
      case 'on_track':
        return 'Dans les temps';
      default:
        return 'Sans plafond';
    }
  }
  switch (status) {
    case 'over':
      return 'Over limit';
    case 'fast':
      return 'Fast pace';
    case 'caution':
      return 'Near limit';
    case 'on_track':
      return 'On track';
    default:
      return 'No limit';
  }
}

export function DashboardView({
  transactions,
  walletTransfers,
  categoryBudgets,
  monthlyBudgets = {},
  rolloverSettings = DEFAULT_ROLLOVER_SETTINGS,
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

  const walletBalances = useMemo(
    () => computeWalletBalances(transactions, walletTransfers, settings.walletOpeningBalances),
    [transactions, walletTransfers, settings.walletOpeningBalances]
  );

  const totalIncome = useMemo(
    () => transactions.filter((tx) => tx.type === 'income').reduce((sum, tx) => sum + tx.amount, 0),
    [transactions]
  );

  const totalExpense = useMemo(
    () => transactions.filter((tx) => tx.type === 'expense').reduce((sum, tx) => sum + tx.amount, 0),
    [transactions]
  );

  const openingTotal = Object.values(settings.walletOpeningBalances).reduce(
    (s, v) => s + (v || 0),
    0
  );
  const availableBalance = openingTotal + totalIncome - totalExpense;

  // Current month stats & Smart Rollover / Pace Intelligence
  const now = new Date();
  const todayStr = toISODate(now);
  const currentYearMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const monthTransactions = useMemo(
    () => transactions.filter((tx) => tx.date.startsWith(currentYearMonth)),
    [transactions, currentYearMonth]
  );

  const monthIncome = useMemo(
    () =>
      monthTransactions
        .filter((tx) => tx.type === 'income')
        .reduce((sum, tx) => sum + tx.amount, 0),
    [monthTransactions]
  );

  const monthExpense = useMemo(
    () =>
      monthTransactions
        .filter((tx) => tx.type === 'expense')
        .reduce((sum, tx) => sum + tx.amount, 0),
    [monthTransactions]
  );

  const monthNet = monthIncome - monthExpense;
  const savingsRate =
    monthIncome > 0
      ? Math.max(-100, Math.round(((monthIncome - monthExpense) / monthIncome) * 100))
      : 0;

  const budgetIntel = useMemo(
    () =>
      computeMonthBudgetIntelligence({
        targetYM: currentYearMonth,
        monthlyBudgets,
        fallbackCurrentGlobalLimit: settings.monthlyExpenseLimit,
        fallbackCurrentCategoryBudgets: categoryBudgets,
        transactions,
        rolloverSettings,
        referenceDate: now,
      }),
    [
      currentYearMonth,
      monthlyBudgets,
      settings.monthlyExpenseLimit,
      categoryBudgets,
      transactions,
      rolloverSettings,
      todayStr,
    ]
  );

  const globalPace = budgetIntel.global;
  const isOverBudget = globalPace.status === 'over';
  const isFastPace = globalPace.status === 'fast';
  const isNearBudget = globalPace.status === 'caution';
  const showPaceAlert = isOverBudget || isFastPace || isNearBudget;

  // Due recurring items count
  const dueRecurringCount = useMemo(
    () => recurringRules.filter((r) => r.active && r.nextDueDate <= todayStr).length,
    [recurringRules, todayStr]
  );

  // Recent transactions
  const recentTransactions = useMemo(
    () =>
      [...transactions]
        .sort((a, b) => (b.date !== a.date ? b.date.localeCompare(a.date) : b.createdAt - a.createdAt))
        .slice(0, 6),
    [transactions]
  );

  // Expense distribution by category
  const expensePool =
    monthExpense > 0
      ? monthTransactions.filter((tx) => tx.type === 'expense')
      : transactions.filter((tx) => tx.type === 'expense');

  const expensePoolTotal = expensePool.reduce((sum, tx) => sum + tx.amount, 0);

  const topCategories = useMemo(() => {
    const categoryAggMap = new Map<CategoryId, { total: number; count: number }>();
    for (const tx of expensePool) {
      const prev = categoryAggMap.get(tx.category) ?? { total: 0, count: 0 };
      categoryAggMap.set(tx.category, { total: prev.total + tx.amount, count: prev.count + 1 });
    }
    return Array.from(categoryAggMap.entries())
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
  }, [expensePool, expensePoolTotal, customCategories]);

  // Top 3 budgeted categories ordered by urgency (over -> fast -> caution -> highest usage)
  const watchedCategories = useMemo(() => {
    const rank: Record<PaceStatus, number> = {
      over: 4,
      fast: 3,
      caution: 2,
      on_track: 1,
      no_limit: 0,
    };
    return Object.values(budgetIntel.categories)
      .filter((c) => c.effectiveLimit > 0)
      .sort((a, b) => {
        const diff = rank[b.status] - rank[a.status];
        if (diff !== 0) return diff;
        return b.rawPct - a.rawPct;
      })
      .slice(0, 3);
  }, [budgetIntel.categories]);

  const topAtRiskCategory = budgetIntel.atRiskCategories[0] ?? null;

  return (
    <div className="space-y-6">
      {/* Compact Priority Notices (only rendered when genuinely actionable) */}
      {(dueRecurringCount > 0 || showPaceAlert || (isDemo && transactions.length > 0)) && (
        <div className="space-y-2.5">
          {dueRecurringCount > 0 && (
            <section
              role="status"
              className="rounded-2xl border border-blue-200 dark:border-blue-800 bg-blue-50/80 dark:bg-blue-950/40 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <CalendarClock className="w-5 h-5 text-[#0F3D91] dark:text-blue-400 shrink-0" />
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {dueRecurringCount}{' '}
                  {dueRecurringCount === 1 ? t.dueNowBannerSingular : t.dueNowBanner}
                </p>
              </div>
              <button
                type="button"
                onClick={onApplyAllDueRecurring}
                className="min-h-[38px] px-4 py-1.5 text-xs font-bold text-white bg-[#0F3D91] hover:bg-[#1D4ED8] rounded-xl transition-colors whitespace-nowrap self-start sm:self-auto"
              >
                {t.applyDueBtn}
              </button>
            </section>
          )}

          {showPaceAlert && (
            <section
              role={isOverBudget ? 'alert' : 'status'}
              aria-live="polite"
              className={`rounded-2xl border px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                isOverBudget
                  ? 'bg-orange-50 dark:bg-orange-950/40 border-orange-300 dark:border-orange-800'
                  : 'bg-amber-50/80 dark:bg-amber-950/35 border-amber-200 dark:border-amber-800'
              }`}
            >
              <div className="flex items-start gap-3 min-w-0">
                {isOverBudget ? (
                  <AlertTriangle className="w-5 h-5 text-orange-600 dark:text-orange-400 shrink-0 mt-0.5" />
                ) : (
                  <Gauge className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {isOverBudget
                      ? t.budgetAlertTitle
                      : isFastPace
                        ? lang === 'fr'
                          ? 'Alerte de rythme : budget consommé trop vite'
                          : 'Pace alert: spending faster than planned'
                        : t.budgetAlertNearTitle}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                      {formatFCFA(globalPace.spent, lang, undefined, masked)}
                    </span>{' '}
                    /{' '}
                    <span className="font-mono tabular-nums">
                      {formatFCFA(globalPace.effectiveLimit, lang, undefined, masked)}
                    </span>{' '}
                    ({globalPace.rawPct}%)
                    <span aria-hidden="true" className="mx-1.5">
                      ·
                    </span>
                    {isOverBudget ? (
                      <span className="font-semibold text-orange-700 dark:text-orange-400 font-mono tabular-nums">
                        {formatFCFA(Math.abs(globalPace.remaining), lang, undefined, masked)}{' '}
                        {t.budgetExceeded}
                      </span>
                    ) : globalPace.estimatedRunoutDay !== null ? (
                      <span>
                        {lang === 'fr'
                          ? `Fin estimée jour ${globalPace.estimatedRunoutDay} · Cap sûr : `
                          : `Projected runout day ${globalPace.estimatedRunoutDay} · Safe cap: `}
                        <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
                          {formatFCFA(globalPace.safeDailyAllowance, lang, undefined, masked)}
                          {lang === 'fr' ? '/j' : '/d'}
                        </strong>
                      </span>
                    ) : (
                      <span className="font-mono tabular-nums">
                        {formatFCFA(Math.max(0, globalPace.remaining), lang, undefined, masked)}{' '}
                        {t.budgetRemaining}
                      </span>
                    )}
                    {topAtRiskCategory && (
                      <>
                        <span aria-hidden="true" className="mx-1.5 hidden sm:inline">
                          ·
                        </span>
                        <span className="hidden sm:inline text-slate-600 dark:text-slate-400">
                          {lang === 'fr' ? 'Catégorie à surveiller : ' : 'Watch: '}
                          <strong className="text-slate-900 dark:text-slate-100">
                            {getCategoryLabel(topAtRiskCategory.categoryId, lang, customCategories)}
                          </strong>
                        </span>
                      </>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onOpenBudgets}
                  className={`min-h-[38px] px-3.5 py-1.5 text-xs font-bold rounded-xl transition-colors whitespace-nowrap ${
                    isOverBudget
                      ? 'bg-orange-600 hover:bg-orange-700 text-white'
                      : 'bg-amber-600 hover:bg-amber-700 text-white'
                  }`}
                >
                  {lang === 'fr' ? 'Gérer budgets' : 'Manage budgets'}
                </button>
                <button
                  type="button"
                  onClick={onViewExpenses}
                  className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap"
                >
                  {t.budgetAlertViewExpenses}
                </button>
              </div>
            </section>
          )}

          {isDemo && transactions.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl text-xs sm:text-sm">
              <p className="text-slate-600 dark:text-slate-300">{t.demoBannerText}</p>
              <button
                type="button"
                onClick={onClearDemo}
                className="min-h-[34px] px-3 py-1 text-xs font-semibold text-orange-700 dark:text-orange-300 bg-orange-50 dark:bg-orange-950/50 hover:bg-orange-100 dark:hover:bg-orange-900/50 rounded-lg transition-colors whitespace-nowrap"
              >
                {t.clearDemoAction}
              </button>
            </div>
          )}
        </div>
      )}

      {/* ZONE 1: Hero Row — Focal Balance + Integrated Wallets Strip | Primary Actions + Smart Pace Snapshot */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Focal Anchor: Available Balance Hero Card */}
        <section className="lg:col-span-7 relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0B2F75] via-[#0F3D91] to-[#1D4ED8] text-white p-6 sm:p-8 flex flex-col justify-between">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-orange-500/15 blur-3xl"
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

            {/* Income vs Expense Totals */}
            <div className="mt-6 pt-5 border-t border-white/15 grid grid-cols-2 gap-4 sm:gap-6">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-medium text-blue-100">
                  <ArrowDownLeft className="w-4 h-4 text-sky-300 shrink-0" />
                  <span>{t.totalIncome}</span>
                </div>
                <p className="mt-1 text-lg sm:text-2xl font-bold font-mono tabular-nums text-white">
                  {formatFCFA(totalIncome, lang, '+', masked)}
                </p>
              </div>

              <div className="border-l border-white/15 pl-4 sm:pl-6">
                <div className="flex items-center gap-1.5 text-xs font-medium text-blue-100">
                  <ArrowUpRight className="w-4 h-4 text-orange-300 shrink-0" />
                  <span>{t.totalExpenses}</span>
                </div>
                <p className="mt-1 text-lg sm:text-2xl font-bold font-mono tabular-nums text-orange-200">
                  {formatFCFA(totalExpense, lang, '-', masked)}
                </p>
              </div>
            </div>
          </div>

          {/* Compact Integrated Wallet Balances Strip (replaces separate 4-card wall) */}
          <div className="relative mt-6 pt-4 border-t border-white/15">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <span className="text-xs font-medium text-blue-200">{t.walletsTitle}</span>
              <button
                type="button"
                onClick={onOpenWallets}
                className="inline-flex items-center gap-1 text-xs font-semibold text-white/90 hover:text-white hover:underline whitespace-nowrap"
              >
                <span>{t.transferBtn}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-2">
              {PAYMENT_METHODS.map((pm) => {
                const bal = walletBalances[pm.id];
                return (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={onOpenWallets}
                    className="text-left rounded-lg px-2 py-1.5 -mx-2 hover:bg-white/10 transition-colors min-w-0"
                  >
                    <span className="block text-[11px] text-blue-200 truncate">
                      {lang === 'fr' ? pm.labelFr : pm.labelEn}
                    </span>
                    <span
                      className={`block text-xs sm:text-sm font-bold font-mono tabular-nums truncate ${
                        bal < 0 ? 'text-orange-200' : 'text-white'
                      }`}
                    >
                      {formatFCFA(bal, lang, undefined, masked)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Right Column: Clean 2-Button Primary CTA + Monthly Smart Budget & Pace Card */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-4">
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onQuickAdd('income')}
              className="min-h-[58px] px-4 py-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-[#1D4ED8] hover:bg-blue-50/50 dark:hover:bg-slate-800 text-left flex items-center gap-3 transition-all active:scale-[0.98]"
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
              className="min-h-[58px] px-4 py-3 rounded-2xl bg-orange-600 hover:bg-orange-700 text-white text-left flex items-center gap-3 transition-all active:scale-[0.98]"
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

          {/* Monthly Snapshot + Smart Pace & Rollover Card */}
          <section className="flex-1 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {formatMonthLabel(currentYearMonth, lang)}
              </h2>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {lang === 'fr'
                  ? `Jour ${budgetIntel.dayOfMonth}/${budgetIntel.daysInMonth}`
                  : `Day ${budgetIntel.dayOfMonth}/${budgetIntel.daysInMonth}`}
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

            {globalPace.effectiveLimit > 0 ? (
              <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    {t.monthlyBudget}
                    <span aria-hidden="true" className="mx-1.5 text-slate-300 dark:text-slate-600">
                      ·
                    </span>
                    <span
                      className={
                        globalPace.status === 'over'
                          ? 'text-orange-600 dark:text-orange-400'
                          : globalPace.status === 'fast' || globalPace.status === 'caution'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                      }
                    >
                      {getPaceStatusText(globalPace.status, lang)}
                    </span>
                  </span>
                  <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                    {globalPace.rawPct}%
                  </span>
                </div>

                {/* Progress Bar with Today Calendar Pace Marker */}
                <div className="relative h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      globalPace.status === 'over'
                        ? 'bg-orange-600'
                        : globalPace.status === 'fast' || globalPace.status === 'caution'
                          ? 'bg-amber-500'
                          : 'bg-[#1D4ED8]'
                    }`}
                    style={{ width: `${globalPace.clampedPct}%` }}
                  />
                  <span
                    aria-hidden="true"
                    title={
                      lang === 'fr'
                        ? `Repère du jour (${budgetIntel.monthProgressPct}% du mois)`
                        : `Today marker (${budgetIntel.monthProgressPct}% of month)`
                    }
                    className="absolute -top-1 bottom-[-4px] w-0.5 bg-slate-900 dark:bg-white rounded-full"
                    style={{ left: `${budgetIntel.monthProgressPct}%` }}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono tabular-nums">
                    {formatFCFA(globalPace.spent, lang, undefined, masked)} /{' '}
                    {formatFCFA(globalPace.effectiveLimit, lang, undefined, masked)}
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                    {globalPace.remaining >= 0
                      ? `${lang === 'fr' ? 'Cap sûr' : 'Safe'}: ${formatFCFA(globalPace.safeDailyAllowance, lang, undefined, masked)}${lang === 'fr' ? '/j' : '/d'}`
                      : `${formatFCFA(Math.abs(globalPace.remaining), lang, undefined, masked)} ${t.budgetExceeded}`}
                  </span>
                </div>

                {globalPace.rolloverDelta !== 0 && (
                  <button
                    type="button"
                    onClick={onOpenBudgets}
                    className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#0F3D91] dark:text-blue-400 hover:underline"
                  >
                    <RefreshCw className="w-3 h-3 shrink-0" />
                    <span className="font-mono tabular-nums">
                      {lang === 'fr'
                        ? `Inclut ${globalPace.rolloverDelta > 0 ? '+' : '-'}${formatFCFA(Math.abs(globalPace.rolloverDelta), lang, undefined, masked)} reportés du mois dernier`
                        : `Includes ${globalPace.rolloverDelta > 0 ? '+' : '-'}${formatFCFA(Math.abs(globalPace.rolloverDelta), lang, undefined, masked)} rolled over from last month`}
                    </span>
                  </button>
                )}
              </div>
            ) : (
              <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-500 dark:text-slate-400">{t.noLimitSet}</span>
                <button
                  type="button"
                  onClick={onOpenBudgets}
                  className="font-semibold text-[#1D4ED8] dark:text-blue-400 hover:underline whitespace-nowrap"
                >
                  {lang === 'fr' ? 'Définir un budget' : 'Set a budget'}
                </button>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* ZONE 2: Unified Quick Capture Bar (Smart Entry + Voice + Scan + SMS/CSV + 1-Tap Presets) */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 space-y-3.5">
        <form onSubmit={handleNaturalSubmit} className="flex flex-col md:flex-row gap-2.5">
          <div className="flex-1 min-w-0 flex items-center gap-2">
            <input
              type="text"
              value={aiQuery}
              onChange={(e) => setAiQuery(e.target.value)}
              aria-label={lang === 'fr' ? 'Saisie rapide' : 'Quick entry'}
              placeholder={
                isListening
                  ? lang === 'fr'
                    ? 'Écoute en cours… parlez maintenant'
                    : 'Listening… speak now'
                  : lang === 'fr'
                    ? 'Saisie rapide : « 3500 taxi wave hier » ou « 15k courses »…'
                    : 'Quick entry: "3500 taxi wave yesterday" or "15k groceries"…'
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
                    ? 'bg-orange-600 border-orange-600 text-white'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#1D4ED8] hover:text-[#0F3D91]'
                }`}
              >
                {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {parsedNatural && (
              <button
                type="submit"
                className="min-h-[44px] px-4 rounded-xl bg-[#0F3D91] hover:bg-[#1D4ED8] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Check className="w-4 h-4" />
                <span>{lang === 'fr' ? 'Enregistrer' : 'Save'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onQuickScanReceipt}
              className="flex-1 md:flex-none min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-[#1D4ED8] text-slate-800 dark:text-slate-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Camera className="w-4 h-4 text-[#0F3D91] dark:text-blue-400 shrink-0" />
              <span>{t.scanReceiptBtn}</span>
            </button>
            <button
              type="button"
              onClick={onOpenSmartImport}
              className="flex-1 md:flex-none min-h-[44px] px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-orange-500 text-slate-800 dark:text-slate-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <MessageSquareText className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />
              <span>{lang === 'fr' ? 'SMS / CSV' : 'SMS / CSV'}</span>
            </button>
          </div>
        </form>

        {parsedNatural && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100 dark:border-slate-800 text-xs">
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

        {/* Inline 1-Tap Quick Presets */}
        {quickPresets.length > 0 && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2 overflow-x-auto no-scrollbar">
            <span className="text-xs font-medium text-slate-400 dark:text-slate-500 whitespace-nowrap shrink-0 mr-1">
              {lang === 'fr' ? 'Raccourcis :' : 'Quick add:'}
            </span>
            {quickPresets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onApplyQuickPreset(preset)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 hover:bg-orange-50 dark:hover:bg-orange-950/40 border border-slate-200/80 dark:border-slate-700 hover:border-orange-300 dark:hover:border-orange-700 text-xs inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {preset.title}
                </span>
                <span className="font-mono tabular-nums font-bold text-orange-600 dark:text-orange-400">
                  {formatFCFA(preset.amount, lang, undefined, masked)}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* ZONE 3: Recent Transactions + Expense Breakdown Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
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

      {/* ZONE 4: Budget Pace Watch & Savings Goals */}
      {(watchedCategories.length > 0 || savingsGoals.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <section className="lg:col-span-6 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {lang === 'fr' ? 'Suivi des budgets & rythme' : 'Budget & Pace Watch'}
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

            {watchedCategories.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4">{t.noLimitSet}</p>
            ) : (
              <div className="space-y-4">
                {watchedCategories.map((item) => {
                  const cat = getCategoryById(item.categoryId, customCategories);
                  return (
                    <div key={item.categoryId} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                          {lang === 'fr' ? cat.labelFr : cat.labelEn}
                          <span
                            aria-hidden="true"
                            className="mx-1.5 text-slate-300 dark:text-slate-600"
                          >
                            ·
                          </span>
                          <span
                            className={
                              item.status === 'over'
                                ? 'text-orange-600 dark:text-orange-400'
                                : item.status === 'fast' || item.status === 'caution'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-emerald-700 dark:text-emerald-400'
                            }
                          >
                            {getPaceStatusText(item.status, lang)}
                          </span>
                        </span>
                        <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                          {formatFCFA(item.spent, lang, undefined, masked)} /{' '}
                          {formatFCFA(item.effectiveLimit, lang, undefined, masked)}
                        </span>
                      </div>

                      <div className="relative h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className={`h-full rounded-full ${
                            item.status === 'over'
                              ? 'bg-orange-600'
                              : item.status === 'fast' || item.status === 'caution'
                                ? 'bg-amber-500'
                                : 'bg-[#1D4ED8]'
                          }`}
                          style={{ width: `${item.clampedPct}%` }}
                        />
                        <span
                          aria-hidden="true"
                          className="absolute -top-0.5 bottom-[-2px] w-0.5 bg-slate-900/70 dark:bg-white/80 rounded-full"
                          style={{ left: `${budgetIntel.monthProgressPct}%` }}
                        />
                      </div>

                      {item.rolloverDelta !== 0 && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          {lang === 'fr' ? 'Report :' : 'Rollover:'}{' '}
                          {item.rolloverDelta > 0 ? '+' : '-'}
                          {formatFCFA(Math.abs(item.rolloverDelta), lang, undefined, masked)}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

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
              <div className="space-y-4">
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
