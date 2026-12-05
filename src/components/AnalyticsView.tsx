import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  Cpu,
  Printer,
  TrendingUp,
} from 'lucide-react';
import {
  BudgetSettings,
  CategoryConfig,
  CategoryId,
  RecurringRule,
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
import { ExpenseDonutChart } from './ExpenseDonutChart';

interface AnalyticsViewProps {
  transactions: Transaction[];
  walletTransfers: WalletTransfer[];
  recurringRules: RecurringRule[];
  customCategories: CategoryConfig[];
  localAIModel: LocalAIModel;
  settings: BudgetSettings;
  reportMonth: string;
  onChangeReportMonth: (ym: string) => void;
  onExportPdf: () => void;
}

export function AnalyticsView({
  transactions,
  walletTransfers,
  recurringRules,
  customCategories,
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
  const [periodMode, setPeriodMode] = useState<'month' | 'all'>('month');
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);

  const now = new Date();
  const currentYearMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const availableMonths = useMemo(() => {
    const set = new Set<string>([currentYearMonth]);
    for (const tx of transactions) {
      if (tx.date.length >= 7) set.add(tx.date.slice(0, 7));
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [transactions, currentYearMonth]);

  const last6Months = useMemo(() => {
    const months: { ym: string; income: number; expense: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const monthTx = transactions.filter((tx) => tx.date.startsWith(ym));
      const income = monthTx
        .filter((tx) => tx.type === 'income')
        .reduce((s, tx) => s + tx.amount, 0);
      const expense = monthTx
        .filter((tx) => tx.type === 'expense')
        .reduce((s, tx) => s + tx.amount, 0);
      months.push({ ym, income, expense });
    }
    return months;
  }, [transactions, now.getFullYear(), now.getMonth()]);

  const maxMonthlyValue = useMemo(() => {
    return Math.max(...last6Months.map((m) => Math.max(m.income, m.expense)), 1);
  }, [last6Months]);

  const periodTx = useMemo(() => {
    if (periodMode === 'month') {
      return transactions.filter((tx) => tx.date.startsWith(reportMonth || currentYearMonth));
    }
    return transactions;
  }, [transactions, periodMode, reportMonth, currentYearMonth]);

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

  const categorySlices = useMemo(() => {
    const map = new Map<CategoryId, number>();
    for (const tx of breakdownPool) {
      map.set(tx.category, (map.get(tx.category) ?? 0) + tx.amount);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([id, total]) => ({
        category: getCategoryById(id, customCategories),
        total,
        pct: breakdownTotal > 0 ? Math.round((total / breakdownTotal) * 100) : 0,
      }));
  }, [breakdownPool, breakdownTotal, customCategories]);

  const walletBalances = useMemo(
    () => computeWalletBalances(transactions, walletTransfers, settings.walletOpeningBalances),
    [transactions, walletTransfers, settings.walletOpeningBalances]
  );

  const positiveWalletsTotal = useMemo(
    () =>
      PAYMENT_METHODS.reduce((sum, pm) => sum + Math.max(0, walletBalances[pm.id]), 0) || 1,
    [walletBalances]
  );

  const activeMonthInfo = hoveredMonth
    ? last6Months.find((m) => m.ym === hoveredMonth)
    : last6Months[last6Months.length - 1];

  const forecast = useMemo(
    () => computeLocalForecast(transactions, recurringRules, settings.monthlyExpenseLimit),
    [transactions, recurringRules, settings.monthlyExpenseLimit]
  );

  const anomalies = useMemo(
    () =>
      detectLocalAnomalies(
        transactions,
        localAIModel,
        periodMode === 'month' ? reportMonth || currentYearMonth : undefined
      ),
    [transactions, localAIModel, periodMode, reportMonth, currentYearMonth]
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
            value={reportMonth || currentYearMonth}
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

      {/* Category Distribution Donut Chart Section */}
      <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {t.categoryBreakdown}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {periodMode === 'month'
                ? formatMonthLabel(reportMonth || currentYearMonth, lang)
                : t.allPeriods}
            </p>
          </div>

          <div className="inline-grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setBreakdownType('expense')}
              className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
                breakdownType === 'expense'
                  ? 'bg-orange-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t.totalExpenses}
            </button>
            <button
              type="button"
              onClick={() => setBreakdownType('income')}
              className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
                breakdownType === 'income'
                  ? 'bg-[#0F3D91] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t.totalIncome}
            </button>
          </div>
        </div>

        {categorySlices.length === 0 ? (
          <div className="py-12 text-center">
            <BarChart3 className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto mb-2" />
            <p className="text-sm text-slate-500 dark:text-slate-400">{t.noDataForChart}</p>
          </div>
        ) : (
          <ExpenseDonutChart
            slices={categorySlices}
            totalAmount={breakdownTotal}
            centerLabel={breakdownType === 'expense' ? t.totalExpenses : t.totalIncome}
            lang={lang}
            customCategories={customCategories}
            masked={masked}
          />
        )}
      </section>

      {/* 2-Column Split on Desktop: 6-Month Cashflow + Wallet Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* 6-Month Cashflow Bar Chart */}
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {t.cashflow6Months}
              </h2>
              {activeMonthInfo && (
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {formatMonthLabel(activeMonthInfo.ym, lang)} ·{' '}
                  <span className="text-[#0F3D91] dark:text-blue-400 font-semibold">
                    {formatFCFA(activeMonthInfo.income, lang, '+', masked)}
                  </span>{' '}
                  /{' '}
                  <span className="text-orange-600 dark:text-orange-400 font-semibold">
                    {formatFCFA(activeMonthInfo.expense, lang, '-', masked)}
                  </span>
                </p>
              )}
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

          <div className="grid grid-cols-6 gap-2 sm:gap-3 items-end h-52 pt-4">
            {last6Months.map((item) => {
              const incHeight = Math.round((item.income / maxMonthlyValue) * 100);
              const expHeight = Math.round((item.expense / maxMonthlyValue) * 100);
              const isSelected = activeMonthInfo?.ym === item.ym;

              return (
                <button
                  key={item.ym}
                  type="button"
                  onMouseEnter={() => setHoveredMonth(item.ym)}
                  onFocus={() => setHoveredMonth(item.ym)}
                  onClick={() => setHoveredMonth(item.ym)}
                  className={`h-full flex flex-col items-center justify-end gap-2 rounded-xl px-1 py-2 transition-colors ${
                    isSelected
                      ? 'bg-slate-100/80 dark:bg-slate-800'
                      : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="w-full flex-1 flex items-end justify-center gap-1 sm:gap-1.5">
                    <div className="w-3 sm:w-4 h-full flex flex-col justify-end">
                      <div
                        className="w-full rounded-t-md bg-[#1D4ED8] transition-all duration-300"
                        style={{ height: `${item.income > 0 ? Math.max(incHeight, 6) : 2}%` }}
                      />
                    </div>
                    <div className="w-3 sm:w-4 h-full flex flex-col justify-end">
                      <div
                        className="w-full rounded-t-md bg-orange-500 transition-all duration-300"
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
                      {formatShortFCFA(item.income - item.expense, lang, masked)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Wallet Distribution Breakdown */}
        <section className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 flex flex-col justify-between">
          <div className="mb-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {t.walletBreakdown}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t.allTimeBalance}</p>
          </div>

          <div className="space-y-4">
            {PAYMENT_METHODS.map((pm) => {
              const bal = walletBalances[pm.id];
              const pct =
                bal > 0 ? Math.min(100, Math.round((bal / positiveWalletsTotal) * 100)) : 0;
              return (
                <div key={pm.id}>
                  <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {lang === 'fr' ? pm.labelFr : pm.labelEn}
                    </span>
                    <span
                      className={`font-bold font-mono tabular-nums ${
                        bal < 0
                          ? 'text-orange-600 dark:text-orange-400'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {formatFCFA(bal, lang, undefined, masked)}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.max(pct, bal > 0 ? 4 : 0)}%`,
                        backgroundColor: pm.color,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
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
              {settings.monthlyExpenseLimit > 0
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
