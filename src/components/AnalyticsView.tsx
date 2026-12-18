import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpDown,
  ArrowUpRight,
  BarChart3,
  CircleDot,
  Cpu,
  PieChart,
  Printer,
  TrendingUp,
} from 'lucide-react';
import {
  BudgetSettings,
  CategoryConfig,
  CategoryId,
  DebtRecord,
  MonthlyBudgetsMap,
  PaymentMethod,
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
  formatShortFCFA,
  formatShortMonth,
  getCategoryById,
  getCategoryLabel,
} from '../i18n';
import { computeWalletBalances } from '../utils/storage';
import {
  LocalAIModel,
  computeLocalForecast,
  detectLocalAnomalies,
} from '../utils/localAI';
import { CategorySlice, ExpenseDonutChart } from './ExpenseDonutChart';
import { CashflowSimulator } from './CashflowSimulator';
import { SavingsEvolutionChart } from './SavingsEvolutionChart';

interface AnalyticsViewProps {
  transactions: Transaction[];
  walletTransfers: WalletTransfer[];
  recurringRules: RecurringRule[];
  debts: DebtRecord[];
  savingsGoals: SavingsGoal[];
  customCategories: CategoryConfig[];
  monthlyBudgets: MonthlyBudgetsMap;
  localAIModel: LocalAIModel;
  settings: BudgetSettings;
  reportMonth: string;
  onChangeReportMonth: (ym: string) => void;
  onExportPdf: () => void;
}

interface MonthCashflowDetail {
  ym: string;
  income: number;
  expense: number;
  net: number;
  savingsRate: number | null;
  txCount: number;
  incomeCount: number;
  expenseCount: number;
  topCategoryLabel: string | null;
  topCategoryAmount: number;
  expenseDeltaPct: number | null;
  budgetLimit: number;
}

interface WalletBreakdownStat {
  id: PaymentMethod;
  label: string;
  color: string;
  balance: number;
  openingBalance: number;
  inflows: number;
  outflows: number;
  netTransfers: number;
  txCount: number;
  sharePct: number;
}

export function AnalyticsView({
  transactions,
  walletTransfers,
  recurringRules,
  debts,
  savingsGoals,
  customCategories,
  monthlyBudgets,
  localAIModel,
  settings,
  reportMonth,
  onChangeReportMonth,
  onExportPdf,
}: AnalyticsViewProps) {
  const lang = settings.language;
  const masked = settings.privacyMode;
  const t = TRANSLATIONS[lang];

  const [breakdownType, setBreakdownType] = useState<TransactionType>('expense');
  const [chartStyle, setChartStyle] = useState<'pie' | 'donut'>('pie');
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(null);
  const [catSortKey, setCatSortKey] = useState<'total' | 'count' | 'avg' | 'name'>('total');
  const [catSortDir, setCatSortDir] = useState<'asc' | 'desc'>('desc');
  const [periodMode, setPeriodMode] = useState<'month' | 'all'>('month');
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const [hoveredWallet, setHoveredWallet] = useState<PaymentMethod | null>(null);
  const [selectedWallet, setSelectedWallet] = useState<PaymentMethod | null>(null);

  const toggleCatSort = (key: 'total' | 'count' | 'avg' | 'name') => {
    if (catSortKey === key) {
      setCatSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setCatSortKey(key);
      setCatSortDir(key === 'name' ? 'asc' : 'desc');
    }
  };

  const now = new Date();
  const currentYearMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const activeReportYM = reportMonth || currentYearMonth;

  const availableMonths = useMemo(() => {
    const set = new Set<string>([currentYearMonth]);
    for (const tx of transactions) {
      if (tx.date.length >= 7) set.add(tx.date.slice(0, 7));
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [transactions, currentYearMonth]);

  const last6Months = useMemo<MonthCashflowDetail[]>(() => {
    // Compute 7 months (oldest = 6 months ago) so the 1st displayed column also gets MoM delta
    const raw: Omit<MonthCashflowDetail, 'expenseDeltaPct'>[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const monthTx = transactions.filter((tx) => tx.date.startsWith(ym));
      let income = 0;
      let expense = 0;
      let incomeCount = 0;
      let expenseCount = 0;
      const catTotals = new Map<CategoryId, number>();

      for (const tx of monthTx) {
        if (tx.type === 'income') {
          income += tx.amount;
          incomeCount++;
        } else {
          expense += tx.amount;
          expenseCount++;
          catTotals.set(tx.category, (catTotals.get(tx.category) ?? 0) + tx.amount);
        }
      }

      let topCatId: CategoryId | null = null;
      let topCategoryAmount = 0;
      catTotals.forEach((amt, catId) => {
        if (amt > topCategoryAmount) {
          topCategoryAmount = amt;
          topCatId = catId;
        }
      });

      const net = income - expense;
      const savingsRate = income > 0 ? Math.round((net / income) * 100) : null;
      const budgetLimit =
        monthlyBudgets[ym]?.monthlyLimit ??
        (ym === currentYearMonth ? settings.monthlyExpenseLimit : 0);

      raw.push({
        ym,
        income,
        expense,
        net,
        savingsRate,
        txCount: monthTx.length,
        incomeCount,
        expenseCount,
        topCategoryLabel: topCatId
          ? getCategoryLabel(topCatId, lang, customCategories)
          : null,
        topCategoryAmount,
        budgetLimit,
      });
    }

    return raw.slice(1).map((item, idx) => {
      const prevExpense = raw[idx].expense;
      const expenseDeltaPct =
        prevExpense > 0 ? Math.round(((item.expense - prevExpense) / prevExpense) * 100) : null;
      return { ...item, expenseDeltaPct };
    });
  }, [
    transactions,
    now.getFullYear(),
    now.getMonth(),
    monthlyBudgets,
    currentYearMonth,
    settings.monthlyExpenseLimit,
    lang,
    customCategories,
  ]);

  const maxMonthlyValue = useMemo(() => {
    return Math.max(...last6Months.map((m) => Math.max(m.income, m.expense)), 1);
  }, [last6Months]);

  const periodTx = useMemo(() => {
    if (periodMode === 'month') {
      return transactions.filter((tx) => tx.date.startsWith(activeReportYM));
    }
    return transactions;
  }, [transactions, periodMode, activeReportYM]);

  const periodIncome = periodTx
    .filter((tx) => tx.type === 'income')
    .reduce((s, tx) => s + tx.amount, 0);
  const periodExpenses = periodTx.filter((tx) => tx.type === 'expense');
  const periodExpenseTotal = periodExpenses.reduce((s, tx) => s + tx.amount, 0);

  const avgExpense =
    periodExpenses.length > 0 ? Math.round(periodExpenseTotal / periodExpenses.length) : 0;
  const largestExpense = periodExpenses.reduce<Transaction | null>(
    (best, tx) => (!best || tx.amount > best.amount ? tx : best),
    null
  );

  const breakdownPool = periodTx.filter((tx) => tx.type === breakdownType);
  const breakdownTotal = breakdownPool.reduce((s, tx) => s + tx.amount, 0);

  const categorySlices = useMemo<CategorySlice[]>(() => {
    const agg = new Map<
      CategoryId,
      { total: number; count: number; largest: { title: string; amount: number } | null }
    >();
    for (const tx of breakdownPool) {
      const prev = agg.get(tx.category) ?? { total: 0, count: 0, largest: null };
      const nextLargest =
        !prev.largest || tx.amount > prev.largest.amount
          ? { title: tx.title, amount: tx.amount }
          : prev.largest;
      agg.set(tx.category, {
        total: prev.total + tx.amount,
        count: prev.count + 1,
        largest: nextLargest,
      });
    }

    const monthCatBudgets =
      periodMode === 'month' && breakdownType === 'expense'
        ? monthlyBudgets[activeReportYM]?.categories
        : undefined;

    return Array.from(agg.entries())
      .sort((a, b) => b[1].total - a[1].total)
      .map(([id, stats]) => {
        const exactPct = breakdownTotal > 0 ? (stats.total / breakdownTotal) * 100 : 0;
        return {
          category: getCategoryById(id, customCategories),
          total: stats.total,
          pct: Math.round(exactPct),
          exactPct,
          count: stats.count,
          avg: stats.count > 0 ? Math.round(stats.total / stats.count) : 0,
          largest: stats.largest ?? undefined,
          budgetLimit: monthCatBudgets?.[id],
        };
      });
  }, [breakdownPool, breakdownTotal, customCategories, periodMode, breakdownType, monthlyBudgets, activeReportYM]);

  const sortedCategoryTable = useMemo(() => {
    const copy = [...categorySlices];
    copy.sort((a, b) => {
      let cmp = 0;
      if (catSortKey === 'name') {
        const la = lang === 'fr' ? a.category.labelFr : a.category.labelEn;
        const lb = lang === 'fr' ? b.category.labelFr : b.category.labelEn;
        cmp = la.localeCompare(lb);
      } else if (catSortKey === 'count') {
        cmp = (a.count ?? 0) - (b.count ?? 0);
      } else if (catSortKey === 'avg') {
        cmp = (a.avg ?? 0) - (b.avg ?? 0);
      } else {
        cmp = a.total - b.total;
      }
      return catSortDir === 'desc' ? -cmp : cmp;
    });
    return copy;
  }, [categorySlices, catSortKey, catSortDir, lang]);

  const walletBalances = useMemo(
    () => computeWalletBalances(transactions, walletTransfers, settings.walletOpeningBalances),
    [transactions, walletTransfers, settings.walletOpeningBalances]
  );

  const positiveWalletsTotal = useMemo(
    () =>
      PAYMENT_METHODS.reduce((sum, pm) => sum + Math.max(0, walletBalances[pm.id]), 0) || 1,
    [walletBalances]
  );

  const walletStats = useMemo<WalletBreakdownStat[]>(() => {
    return PAYMENT_METHODS.map((pm) => {
      let inflows = 0;
      let outflows = 0;
      let txCount = 0;
      for (const tx of transactions) {
        if (tx.paymentMethod !== pm.id) continue;
        txCount++;
        if (tx.type === 'income') inflows += tx.amount;
        else outflows += tx.amount;
      }

      let netTransfers = 0;
      for (const tr of walletTransfers) {
        if (tr.toWallet === pm.id) netTransfers += tr.amount;
        if (tr.fromWallet === pm.id) netTransfers -= tr.amount;
      }

      const bal = walletBalances[pm.id];
      const sharePct =
        bal > 0 ? Math.min(100, Math.round((bal / positiveWalletsTotal) * 1000) / 10) : 0;

      return {
        id: pm.id,
        label: lang === 'fr' ? pm.labelFr : pm.labelEn,
        color: pm.color,
        balance: bal,
        openingBalance: settings.walletOpeningBalances[pm.id] ?? 0,
        inflows,
        outflows,
        netTransfers,
        txCount,
        sharePct,
      };
    });
  }, [
    transactions,
    walletTransfers,
    walletBalances,
    positiveWalletsTotal,
    settings.walletOpeningBalances,
    lang,
  ]);

  const activeCashflowYM = hoveredMonth ?? selectedMonth ?? last6Months[last6Months.length - 1]?.ym;
  const activeMonthInfo = last6Months.find((m) => m.ym === activeCashflowYM) ?? last6Months[last6Months.length - 1];

  const activeWalletId = hoveredWallet ?? selectedWallet;
  const activeWalletStat = activeWalletId
    ? walletStats.find((w) => w.id === activeWalletId) ?? null
    : null;

  const currentMonthEffectiveLimit =
    monthlyBudgets[currentYearMonth]?.monthlyLimit ?? settings.monthlyExpenseLimit;

  const forecast = useMemo(
    () => computeLocalForecast(transactions, recurringRules, currentMonthEffectiveLimit),
    [transactions, recurringRules, currentMonthEffectiveLimit]
  );

  const anomalies = useMemo(
    () =>
      detectLocalAnomalies(
        transactions,
        localAIModel,
        periodMode === 'month' ? activeReportYM : undefined
      ),
    [transactions, localAIModel, periodMode, activeReportYM]
  );

  return (
    <div className="space-y-6">
      {/* Header + Period Toggle + Report Month + Export PDF */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
            {t.analyticsTitle}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.analyticsSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-grid grid-cols-2 gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => setPeriodMode('month')}
              className={`min-h-[38px] px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
                periodMode === 'month'
                  ? 'bg-[#0F3D91] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t.thisMonth}
            </button>
            <button
              type="button"
              onClick={() => setPeriodMode('all')}
              className={`min-h-[38px] px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
                periodMode === 'all'
                  ? 'bg-[#0F3D91] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t.allPeriods}
            </button>
          </div>

          <select
            aria-label={t.monthlySummary}
            value={activeReportYM}
            onChange={(e) => {
              onChangeReportMonth(e.target.value);
              setPeriodMode('month');
            }}
            className="min-h-[42px] px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100"
          >
            {availableMonths.map((ym) => (
              <option key={ym} value={ym}>
                {formatMonthLabel(ym, lang)}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onExportPdf}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-[#1D4ED8] text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 inline-flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <Printer className="w-4 h-4 text-[#0F3D91] dark:text-blue-400" />
            <span>{t.exportPdfBtn}</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <ArrowDownLeft className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-blue-400" />
            {t.totalIncome}
          </span>
          <p className="mt-2 text-base sm:text-xl font-extrabold font-mono tabular-nums text-[#0F3D91] dark:text-blue-400">
            {formatFCFA(periodIncome, lang, undefined, masked)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <ArrowUpRight className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
            {t.totalExpenses}
          </span>
          <p className="mt-2 text-base sm:text-xl font-extrabold font-mono tabular-nums text-orange-600 dark:text-orange-400">
            {formatFCFA(periodExpenseTotal, lang, undefined, masked)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
            {t.averageExpense}
          </span>
          <p className="mt-2 text-base sm:text-xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {formatFCFA(avgExpense, lang, undefined, masked)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
            {t.largestExpense}
          </span>
          <p className="mt-2 text-base sm:text-xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {largestExpense ? formatFCFA(largestExpense.amount, lang, undefined, masked) : '0 FCFA'}
          </p>
          {largestExpense && (
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
              {largestExpense.title}
            </p>
          )}
        </div>
      </div>

      {/* Category Distribution Interactive Pie ("Camembert") / Donut + Synced Breakdown Table */}
      <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
              {t.categoryBreakdown}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {periodMode === 'month'
                ? formatMonthLabel(activeReportYM, lang)
                : t.allPeriods}{' '}
              ·{' '}
              {lang === 'fr'
                ? 'Survolez ou touchez une part du camembert ou une ligne du tableau'
                : 'Hover or tap a pie slice or table row for full details'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Pie vs Donut Switcher */}
            <div className="inline-grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              <button
                type="button"
                onClick={() => setChartStyle('pie')}
                className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
                  chartStyle === 'pie'
                    ? 'bg-white dark:bg-slate-700 text-[#0F3D91] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <PieChart className="w-3.5 h-3.5" />
                <span>{lang === 'fr' ? 'Camembert' : 'Pie'}</span>
              </button>
              <button
                type="button"
                onClick={() => setChartStyle('donut')}
                className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
                  chartStyle === 'donut'
                    ? 'bg-white dark:bg-slate-700 text-[#0F3D91] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <CircleDot className="w-3.5 h-3.5" />
                <span>{lang === 'fr' ? 'Anneau' : 'Donut'}</span>
              </button>
            </div>

            {/* Expense vs Income Switcher */}
            <div className="inline-grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setBreakdownType('expense');
                  setActiveCategoryId(null);
                }}
                className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
                  breakdownType === 'expense'
                    ? 'bg-orange-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t.totalExpenses}
              </button>
              <button
                type="button"
                onClick={() => {
                  setBreakdownType('income');
                  setActiveCategoryId(null);
                }}
                className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
                  breakdownType === 'income'
                    ? 'bg-[#0F3D91] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t.totalIncome}
              </button>
            </div>
          </div>
        </div>

        {categorySlices.length === 0 ? (
          <div className="py-12 text-center">
            <BarChart3 className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto mb-2" />
            <p className="text-sm text-slate-500 dark:text-slate-400">{t.noDataForChart}</p>
          </div>
        ) : (
          <>
            <ExpenseDonutChart
              slices={categorySlices}
              totalAmount={breakdownTotal}
              centerLabel={breakdownType === 'expense' ? t.totalExpenses : t.totalIncome}
              lang={lang}
              customCategories={customCategories}
              masked={masked}
              variant={chartStyle}
              externalActiveId={activeCategoryId}
              onActiveChange={setActiveCategoryId}
            />

            {/* Responsive Sortable Category Breakdown Table synced with Pie Chart */}
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  {lang === 'fr'
                    ? 'Tableau récapitulatif par catégorie'
                    : 'Category summary table'}
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {categorySlices.length}{' '}
                  {lang === 'fr'
                    ? categorySlices.length > 1
                      ? 'catégories'
                      : 'catégorie'
                    : categorySlices.length > 1
                      ? 'categories'
                      : 'category'}
                </span>
              </div>

              <div className="overflow-x-auto -mx-2 px-2">
                <table className="w-full min-w-[540px] text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 pr-3">
                        <button
                          type="button"
                          onClick={() => toggleCatSort('name')}
                          className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white transition-colors"
                        >
                          <span>{t.categoryLabel}</span>
                          <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => toggleCatSort('count')}
                          className="inline-flex items-center gap-1 ml-auto hover:text-slate-900 dark:hover:text-white transition-colors"
                        >
                          <span>{lang === 'fr' ? 'Opérations' : 'Count'}</span>
                          <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => toggleCatSort('avg')}
                          className="inline-flex items-center gap-1 ml-auto hover:text-slate-900 dark:hover:text-white transition-colors"
                        >
                          <span>{lang === 'fr' ? 'Moyenne' : 'Average'}</span>
                          <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-2.5 px-3 text-right">
                        {lang === 'fr' ? 'Part' : 'Share'}
                      </th>
                      {periodMode === 'month' && breakdownType === 'expense' && (
                        <th className="py-2.5 px-3 text-right">
                          {lang === 'fr' ? 'Budget' : 'Budget'}
                        </th>
                      )}
                      <th className="py-2.5 pl-3 text-right">
                        <button
                          type="button"
                          onClick={() => toggleCatSort('total')}
                          className="inline-flex items-center gap-1 ml-auto hover:text-slate-900 dark:hover:text-white transition-colors"
                        >
                          <span>{lang === 'fr' ? 'Total' : 'Total'}</span>
                          <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs sm:text-sm">
                    {sortedCategoryTable.map((row) => {
                      const isActive = activeCategoryId === row.category.id;
                      const budgetPct =
                        row.budgetLimit && row.budgetLimit > 0
                          ? Math.round((row.total / row.budgetLimit) * 100)
                          : null;
                      return (
                        <tr
                          key={row.category.id}
                          onMouseEnter={() => setActiveCategoryId(row.category.id)}
                          onMouseLeave={() => setActiveCategoryId(null)}
                          onClick={() =>
                            setActiveCategoryId((prev) =>
                              prev === row.category.id ? null : row.category.id
                            )
                          }
                          className={`cursor-pointer transition-colors ${
                            isActive
                              ? 'bg-blue-50/70 dark:bg-blue-950/35'
                              : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          <td className="py-2.5 pr-3">
                            <span className="inline-flex items-center gap-2.5 font-semibold text-slate-800 dark:text-slate-100">
                              <span
                                className="w-3 h-3 rounded-xs shrink-0"
                                style={{ backgroundColor: row.category.color }}
                              />
                              <span className="truncate">
                                {lang === 'fr' ? row.category.labelFr : row.category.labelEn}
                              </span>
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            {row.count ?? 0}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            {formatShortFCFA(row.avg ?? 0, lang, masked)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-200">
                            {row.exactPct !== undefined
                              ? `${row.exactPct.toFixed(1)}%`
                              : `${row.pct}%`}
                          </td>
                          {periodMode === 'month' && breakdownType === 'expense' && (
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              {budgetPct !== null && row.budgetLimit ? (
                                <span
                                  className={`font-semibold ${
                                    budgetPct > 100
                                      ? 'text-orange-600 dark:text-orange-400'
                                      : budgetPct >= 85
                                        ? 'text-amber-600 dark:text-amber-400'
                                        : 'text-emerald-700 dark:text-emerald-400'
                                  }`}
                                >
                                  {budgetPct}%
                                </span>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                          )}
                          <td className="py-2.5 pl-3 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-white whitespace-nowrap">
                            {formatFCFA(row.total, lang, undefined, masked)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                      <td className="py-3 pr-3">Total</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        {breakdownPool.length}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {breakdownPool.length > 0
                          ? formatShortFCFA(
                              Math.round(breakdownTotal / breakdownPool.length),
                              lang,
                              masked
                            )
                          : '—'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">100%</td>
                      {periodMode === 'month' && breakdownType === 'expense' && (
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-400">
                          —
                        </td>
                      )}
                      <td className="py-3 pl-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {formatFCFA(breakdownTotal, lang, undefined, masked)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </>
        )}
      </section>

      {/* Global Savings & Goals Temporal Evolution Chart */}
      <SavingsEvolutionChart
        transactions={transactions}
        savingsGoals={savingsGoals}
        settings={settings}
      />

      {/* Interactive 30-Day Cashflow & "Can I Afford It?" Simulator */}
      <CashflowSimulator
        transactions={transactions}
        walletTransfers={walletTransfers}
        recurringRules={recurringRules}
        debts={debts}
        settings={{ ...settings, monthlyExpenseLimit: currentMonthEffectiveLimit }}
      />

      {/* 2-Column Split on Desktop: 6-Month Cashflow + Wallet Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* 6-Month Cashflow Bar Chart with Floating Interactive Tooltips */}
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {t.cashflow6Months}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {lang === 'fr'
                  ? 'Survolez ou touchez un mois pour voir le bilan détaillé'
                  : 'Hover or tap a month for detailed breakdown'}
              </p>
            </div>

            <div className="flex items-center gap-4 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-[#1D4ED8]" />
                {t.totalIncome}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-orange-500" />
                {t.totalExpenses}
              </span>
            </div>
          </div>

          <div
            className="grid grid-cols-6 gap-2 sm:gap-3 items-end h-56 pt-6"
            onMouseLeave={() => setHoveredMonth(null)}
          >
            {last6Months.map((item, idx) => {
              const incHeight = Math.round((item.income / maxMonthlyValue) * 100);
              const expHeight = Math.round((item.expense / maxMonthlyValue) * 100);
              const isSelected = activeMonthInfo?.ym === item.ym;
              const showTooltip = hoveredMonth === item.ym;

              const tooltipAlignClass =
                idx <= 1
                  ? 'left-0'
                  : idx >= 4
                    ? 'right-0'
                    : 'left-1/2 -translate-x-1/2';

              return (
                <div key={item.ym} className="relative h-full flex flex-col justify-end">
                  {/* Floating Interactive Hover Tooltip */}
                  {showTooltip && (
                    <div
                      role="tooltip"
                      className={`pointer-events-none absolute -top-2 ${tooltipAlignClass} -translate-y-full z-30 w-60 rounded-2xl bg-slate-900 dark:bg-slate-800 text-white shadow-xl border border-slate-700/80 p-3.5 text-xs text-left animate-fade-in`}
                    >
                      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-700/80">
                        <span className="font-bold text-white truncate">
                          {formatMonthLabel(item.ym, lang)}
                        </span>
                        <span className="font-mono tabular-nums text-[11px] text-slate-300 shrink-0">
                          {item.txCount} {lang === 'fr' ? 'op.' : 'tx'}
                        </span>
                      </div>

                      <div className="mt-2 space-y-1.5 font-mono tabular-nums">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-sans text-slate-300 inline-flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-xs bg-blue-400" />
                            {t.totalIncome}
                          </span>
                          <span className="font-bold text-blue-300">
                            {formatFCFA(item.income, lang, '+', masked)}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="font-sans text-slate-300 inline-flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-xs bg-orange-400" />
                            {t.totalExpenses}
                          </span>
                          <span className="font-bold text-orange-300">
                            {formatFCFA(item.expense, lang, '-', masked)}
                          </span>
                        </div>

                        <div className="pt-1.5 border-t border-slate-700/80 flex items-center justify-between gap-2">
                          <span className="font-sans text-slate-300">
                            {lang === 'fr' ? 'Épargne nette' : 'Net savings'}
                          </span>
                          <span
                            className={`font-extrabold ${
                              item.net >= 0 ? 'text-emerald-400' : 'text-orange-400'
                            }`}
                          >
                            {formatFCFA(
                              Math.abs(item.net),
                              lang,
                              item.net > 0 ? '+' : item.net < 0 ? '-' : undefined,
                              masked
                            )}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-300">
                          <span className="font-sans">
                            {lang === 'fr' ? "Taux d'épargne" : 'Savings rate'}
                          </span>
                          <span className="font-bold text-white">
                            {item.savingsRate !== null ? `${item.savingsRate}%` : '—'}
                          </span>
                        </div>

                        {item.expenseDeltaPct !== null && (
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-sans text-slate-400">
                              {lang === 'fr' ? 'Dépenses vs M-1' : 'Expenses vs prev.'}
                            </span>
                            <span
                              className={`font-bold ${
                                item.expenseDeltaPct > 0
                                  ? 'text-orange-400'
                                  : 'text-emerald-400'
                              }`}
                            >
                              {item.expenseDeltaPct > 0 ? '+' : ''}
                              {item.expenseDeltaPct}%
                            </span>
                          </div>
                        )}

                        {item.budgetLimit > 0 && (
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-sans text-slate-400">
                              {lang === 'fr' ? 'Plafond mensuel' : 'Monthly budget'}
                            </span>
                            <span
                              className={`font-bold ${
                                item.expense > item.budgetLimit
                                  ? 'text-orange-400'
                                  : 'text-emerald-400'
                              }`}
                            >
                              {Math.round((item.expense / item.budgetLimit) * 100)}%
                            </span>
                          </div>
                        )}

                        {item.topCategoryLabel && (
                          <div className="pt-1 border-t border-slate-700/80 flex items-center justify-between gap-2 text-[11px] text-slate-300">
                            <span className="font-sans truncate">
                              {lang === 'fr' ? '1er poste :' : 'Top:'} {item.topCategoryLabel}
                            </span>
                            <span className="font-semibold text-white shrink-0">
                              {formatShortFCFA(item.topCategoryAmount, lang, masked)}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    onMouseEnter={() => setHoveredMonth(item.ym)}
                    onFocus={() => setHoveredMonth(item.ym)}
                    onBlur={() => setHoveredMonth(null)}
                    onClick={() => setSelectedMonth(item.ym)}
                    className={`h-full w-full flex flex-col items-center justify-end gap-2 rounded-xl px-1 py-2 transition-colors ${
                      isSelected
                        ? 'bg-slate-100/90 dark:bg-slate-800'
                        : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="w-full flex-1 flex items-end justify-center gap-1 sm:gap-1.5">
                      <div className="w-3 sm:w-4 h-full flex flex-col justify-end">
                        <div
                          className={`w-full rounded-t-md bg-[#1D4ED8] transition-all duration-300 ${
                            isSelected ? 'opacity-100' : 'opacity-85'
                          }`}
                          style={{ height: `${item.income > 0 ? Math.max(incHeight, 6) : 2}%` }}
                        />
                      </div>
                      <div className="w-3 sm:w-4 h-full flex flex-col justify-end">
                        <div
                          className={`w-full rounded-t-md bg-orange-500 transition-all duration-300 ${
                            isSelected ? 'opacity-100' : 'opacity-85'
                          }`}
                          style={{ height: `${item.expense > 0 ? Math.max(expHeight, 6) : 2}%` }}
                        />
                      </div>
                    </div>

                    <div className="text-center">
                      <span
                        className={`block text-[11px] sm:text-xs font-semibold ${
                          isSelected
                            ? 'text-[#0F3D91] dark:text-blue-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {formatShortMonth(item.ym, lang)}
                      </span>
                      <span className="hidden sm:block text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                        {formatShortFCFA(item.net, lang, masked)}
                      </span>
                    </div>
                  </button>
                </div>
              );
            })}
          </div>

          {/* Active Month Detailed Breakdown Strip */}
          {activeMonthInfo && (
            <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <span className="text-slate-500 dark:text-slate-400 block">
                  {formatMonthLabel(activeMonthInfo.ym, lang)}
                </span>
                <span className="mt-0.5 font-bold font-mono tabular-nums text-[#0F3D91] dark:text-blue-400 block">
                  {formatFCFA(activeMonthInfo.income, lang, '+', masked)}
                </span>
                <span className="text-[11px] text-slate-400 dark:text-slate-500 font-mono tabular-nums">
                  {activeMonthInfo.incomeCount} {lang === 'fr' ? 'entrées' : 'inflows'}
                </span>
              </div>

              <div>
                <span className="text-slate-500 dark:text-slate-400 block">
                  {t.totalExpenses}
                </span>
                <span className="mt-0.5 font-bold font-mono tabular-nums text-orange-600 dark:text-orange-400 block">
                  {formatFCFA(activeMonthInfo.expense, lang, '-', masked)}
                </span>
                <span className="text-[11px] text-slate-400 dark:text-slate-500 font-mono tabular-nums">
                  {activeMonthInfo.expenseCount} {lang === 'fr' ? 'sorties' : 'outflows'}
                  {activeMonthInfo.expenseDeltaPct !== null
                    ? ` · ${activeMonthInfo.expenseDeltaPct > 0 ? '+' : ''}${activeMonthInfo.expenseDeltaPct}%`
                    : ''}
                </span>
              </div>

              <div>
                <span className="text-slate-500 dark:text-slate-400 block">
                  {lang === 'fr' ? 'Solde net' : 'Net balance'}
                </span>
                <span
                  className={`mt-0.5 font-bold font-mono tabular-nums block ${
                    activeMonthInfo.net >= 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-orange-600 dark:text-orange-400'
                  }`}
                >
                  {formatFCFA(
                    Math.abs(activeMonthInfo.net),
                    lang,
                    activeMonthInfo.net > 0 ? '+' : activeMonthInfo.net < 0 ? '-' : undefined,
                    masked
                  )}
                </span>
                <span className="text-[11px] text-slate-400 dark:text-slate-500 font-mono tabular-nums">
                  {lang === 'fr' ? 'Épargne' : 'Saved'}:{' '}
                  {activeMonthInfo.savingsRate !== null ? `${activeMonthInfo.savingsRate}%` : '—'}
                </span>
              </div>

              <div>
                <span className="text-slate-500 dark:text-slate-400 block">
                  {lang === 'fr' ? 'Poste principal' : 'Top category'}
                </span>
                <span className="mt-0.5 font-bold text-slate-900 dark:text-slate-100 block truncate">
                  {activeMonthInfo.topCategoryLabel ?? '—'}
                </span>
                <span className="text-[11px] text-slate-400 dark:text-slate-500 font-mono tabular-nums">
                  {activeMonthInfo.topCategoryAmount > 0
                    ? formatShortFCFA(activeMonthInfo.topCategoryAmount, lang, masked)
                    : '0 FCFA'}
                </span>
              </div>
            </div>
          )}
        </section>

        {/* Wallet Distribution Breakdown with Hover Tooltips & Detailed Flow Numbers */}
        <section className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 flex flex-col justify-between">
          <div className="mb-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {t.walletBreakdown}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t.allTimeBalance} ·{' '}
              {lang === 'fr'
                ? 'Survolez ou touchez un compte'
                : 'Hover or tap a wallet'}
            </p>
          </div>

          <div
            className="space-y-2.5"
            onMouseLeave={() => setHoveredWallet(null)}
          >
            {walletStats.map((w) => {
              const isActive = activeWalletId === w.id;
              const showTooltip = hoveredWallet === w.id;

              return (
                <div key={w.id} className="relative">
                  {/* Floating Hover Tooltip */}
                  {showTooltip && (
                    <div
                      role="tooltip"
                      className="pointer-events-none absolute -top-2 right-0 -translate-y-full z-30 w-64 rounded-2xl bg-slate-900 dark:bg-slate-800 text-white shadow-xl border border-slate-700/80 p-3.5 text-xs animate-fade-in"
                    >
                      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-700/80">
                        <span className="font-bold inline-flex items-center gap-2 truncate">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: w.color }}
                          />
                          <span className="truncate">{w.label}</span>
                        </span>
                        <span className="font-mono tabular-nums font-bold text-blue-300 shrink-0">
                          {w.sharePct.toFixed(1)}%
                        </span>
                      </div>

                      <div className="mt-2 space-y-1 font-mono tabular-nums text-[11px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-sans text-slate-400">
                            {lang === 'fr' ? 'Solde initial' : 'Opening balance'}
                          </span>
                          <span className="text-slate-200">
                            {formatFCFA(w.openingBalance, lang, undefined, masked)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-sans text-slate-300">
                            {lang === 'fr' ? 'Total entrées' : 'Total inflows'}
                          </span>
                          <span className="text-blue-300 font-semibold">
                            {formatFCFA(w.inflows, lang, '+', masked)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-sans text-slate-300">
                            {lang === 'fr' ? 'Total sorties' : 'Total outflows'}
                          </span>
                          <span className="text-orange-300 font-semibold">
                            {formatFCFA(w.outflows, lang, '-', masked)}
                          </span>
                        </div>
                        {w.netTransfers !== 0 && (
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-sans text-slate-300">
                              {lang === 'fr' ? 'Transferts nets' : 'Net transfers'}
                            </span>
                            <span
                              className={
                                w.netTransfers > 0
                                  ? 'text-emerald-400 font-semibold'
                                  : 'text-orange-300 font-semibold'
                              }
                            >
                              {formatFCFA(
                                Math.abs(w.netTransfers),
                                lang,
                                w.netTransfers > 0 ? '+' : '-',
                                masked
                              )}
                            </span>
                          </div>
                        )}
                        <div className="pt-1.5 border-t border-slate-700/80 flex items-center justify-between gap-2">
                          <span className="font-sans text-slate-300">
                            {lang === 'fr' ? 'Volume' : 'Activity'}
                          </span>
                          <span className="text-white font-semibold">
                            {w.txCount}{' '}
                            {lang === 'fr'
                              ? w.txCount > 1
                                ? 'opérations'
                                : 'opération'
                              : w.txCount > 1
                                ? 'transactions'
                                : 'transaction'}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    onMouseEnter={() => setHoveredWallet(w.id)}
                    onFocus={() => setHoveredWallet(w.id)}
                    onBlur={() => setHoveredWallet(null)}
                    onClick={() =>
                      setSelectedWallet((prev) => (prev === w.id ? null : w.id))
                    }
                    className={`w-full text-left rounded-xl px-3 py-2.5 transition-colors border ${
                      isActive
                        ? 'bg-slate-100/90 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                        : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                      <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: w.color }}
                        />
                        <span className="truncate">{w.label}</span>
                      </span>
                      <div className="text-right shrink-0">
                        <span
                          className={`font-bold font-mono tabular-nums ${
                            w.balance < 0
                              ? 'text-orange-600 dark:text-orange-400'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {formatFCFA(w.balance, lang, undefined, masked)}
                        </span>
                        <span className="ml-1.5 text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                          {w.sharePct.toFixed(0)}%
                        </span>
                      </div>
                    </div>
                    <div className="mt-1.5 h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.max(w.sharePct, w.balance > 0 ? 4 : 0)}%`,
                          backgroundColor: w.color,
                        }}
                      />
                    </div>
                  </button>
                </div>
              );
            })}
          </div>

          {/* Active Wallet Quick Breakdown Footer */}
          {activeWalletStat && (
            <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800 grid grid-cols-3 gap-2 text-xs animate-fade-in">
              <div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                  {lang === 'fr' ? 'Entrées' : 'Inflows'}
                </span>
                <span className="font-bold font-mono tabular-nums text-[#0F3D91] dark:text-blue-400">
                  {formatShortFCFA(activeWalletStat.inflows, lang, masked)}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                  {lang === 'fr' ? 'Sorties' : 'Outflows'}
                </span>
                <span className="font-bold font-mono tabular-nums text-orange-600 dark:text-orange-400">
                  {formatShortFCFA(activeWalletStat.outflows, lang, masked)}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                  {lang === 'fr' ? 'Opérations' : 'Entries'}
                </span>
                <span className="font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {activeWalletStat.txCount} ({activeWalletStat.sharePct.toFixed(1)}%)
                </span>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Local AI End-of-Month Forecast & Z-Score Anomaly Detection */}
      <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#0F3D91] dark:text-blue-300 flex items-center justify-center shrink-0">
              <Cpu className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {lang === 'fr'
                  ? 'Prévisions & Anomalies (IA locale)'
                  : 'Forecast & Anomalies (Local AI)'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {lang === 'fr'
                  ? `Calcul 100 % hors ligne · Jour ${forecast.daysElapsed}/${forecast.daysInMonth} (${forecast.daysRemaining} j restants)`
                  : `100% offline computation · Day ${forecast.daysElapsed}/${forecast.daysInMonth} (${forecast.daysRemaining}d left)`}
              </p>
            </div>
          </div>

          <span
            className={`text-xs font-bold ${
              forecast.status === 'at_risk'
                ? 'text-orange-600 dark:text-orange-400'
                : forecast.status === 'caution'
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {forecast.status === 'at_risk'
              ? lang === 'fr'
                ? 'Risque de dépassement'
                : 'Overspend risk'
              : forecast.status === 'caution'
                ? lang === 'fr'
                  ? 'Rythme à surveiller'
                  : 'Watch spending pace'
                : lang === 'fr'
                  ? 'Trajectoire maîtrisée'
                  : 'On track'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 p-4">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
              {lang === 'fr' ? 'Dépenses projetées (fin de mois)' : 'Projected month expenses'}
            </span>
            <p className="mt-1.5 text-lg font-extrabold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatFCFA(forecast.projectedMonthExpense, lang, undefined, masked)}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {lang === 'fr' ? 'Rythme :' : 'Pace:'}{' '}
              {formatFCFA(forecast.dailyBurnRate, lang, undefined, masked)}/{lang === 'fr' ? 'j' : 'd'}
            </p>
          </div>

          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 p-4">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
              {lang === 'fr' ? 'Solde net estimé (fin de mois)' : 'Projected month net'}
            </span>
            <p
              className={`mt-1.5 text-lg font-extrabold font-mono tabular-nums ${
                forecast.projectedNet >= 0
                  ? 'text-[#0F3D91] dark:text-blue-400'
                  : 'text-orange-600 dark:text-orange-400'
              }`}
            >
              {formatFCFA(
                forecast.projectedNet,
                lang,
                forecast.projectedNet > 0 ? '+' : forecast.projectedNet < 0 ? '-' : undefined,
                masked
              )}
            </p>
            {forecast.upcomingRecurringExpenses > 0 && (
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {lang === 'fr' ? 'Dont récurrentes :' : 'Incl. recurring:'}{' '}
                {formatFCFA(forecast.upcomingRecurringExpenses, lang, undefined, masked)}
              </p>
            )}
          </div>

          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 p-4">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
              {lang === 'fr' ? 'Budget sûr par jour restant' : 'Safe daily budget left'}
            </span>
            <p className="mt-1.5 text-lg font-extrabold font-mono tabular-nums text-[#0F3D91] dark:text-blue-400">
              {forecast.safeDailyBudget !== null
                ? `${formatFCFA(forecast.safeDailyBudget, lang, undefined, masked)}/${lang === 'fr' ? 'j' : 'd'}`
                : '—'}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {currentMonthEffectiveLimit > 0
                ? lang === 'fr'
                  ? 'Basé sur votre plafond mensuel'
                  : 'Based on monthly limit'
                : lang === 'fr'
                  ? 'Basé sur vos revenus du mois'
                  : 'Based on monthly income'}
            </p>
          </div>
        </div>

        {/* Detected Spending Anomalies */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
            {lang === 'fr'
              ? 'Dépenses inhabituelles détectées (Z-Score)'
              : 'Unusual Expenses Detected (Z-Score)'}
          </h3>
          {anomalies.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'fr'
                ? 'Aucune anomalie détectée sur la période sélectionnée.'
                : 'No spending anomalies detected for the selected period.'}
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {anomalies.map((item) => (
                <div
                  key={item.transaction.id}
                  className="flex items-center justify-between gap-3 p-3.5 rounded-2xl border border-orange-200 dark:border-orange-800/70 bg-orange-50/50 dark:bg-orange-950/30"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <AlertTriangle className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                        {item.transaction.title}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                        {getCategoryLabel(item.transaction.category, lang, customCategories)} ·{' '}
                        {formatDateLocalized(item.transaction.date, lang)}
                      </p>
                      <p className="text-[11px] text-orange-700 dark:text-orange-300 font-semibold mt-0.5">
                        {item.ratio}×{' '}
                        {lang === 'fr' ? 'votre moyenne habituelle' : 'your usual average'} (
                        {formatFCFA(item.mean, lang, undefined, masked)})
                      </p>
                    </div>
                  </div>
                  <span className="text-sm font-extrabold font-mono tabular-nums text-orange-600 dark:text-orange-400 shrink-0">
                    {formatFCFA(item.transaction.amount, lang, '-', masked)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
