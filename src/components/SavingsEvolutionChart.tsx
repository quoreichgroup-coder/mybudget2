import { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  PiggyBank,
  Target,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { BudgetSettings, SavingsGoal, Transaction } from '../types';
import {
  formatDateLocalized,
  formatFCFA,
  formatMonthLabel,
  formatShortFCFA,
  formatShortMonth,
} from '../i18n';
import { IconByName } from './CategoryIcon';

interface SavingsEvolutionChartProps {
  transactions: Transaction[];
  savingsGoals: SavingsGoal[];
  settings: BudgetSettings;
}

interface EvolutionPoint {
  ym: string;
  monthIncome: number;
  monthExpense: number;
  monthNet: number;
  savingsRate: number | null;
  cumulativeGlobalSavings: number;
  goalsAccumulated: number;
  goalsTarget: number;
  goalsPct: number;
}

function getGoalCreationYM(goal: SavingsGoal, fallbackYM: string): string {
  if (!goal.createdAt || !Number.isFinite(goal.createdAt)) return fallbackYM;
  const d = new Date(goal.createdAt);
  if (Number.isNaN(d.getTime())) return fallbackYM;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function monthsBetweenYM(startYM: string, endYM: string): number {
  const [sy, sm] = startYM.split('-').map(Number);
  const [ey, em] = endYM.split('-').map(Number);
  if (!sy || !sm || !ey || !em) return 0;
  return (ey - sy) * 12 + (em - sm);
}

function computeRemainingMonthsToDeadline(deadline?: string): number | null {
  if (!deadline) return null;
  const [y, m, d] = deadline.split('-').map(Number);
  if (!y || !m || !d) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const due = new Date(y, m - 1, d);
  const diffDays = Math.ceil((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return 0;
  return Math.max(1, Math.ceil(diffDays / 30));
}

export function SavingsEvolutionChart({
  transactions,
  savingsGoals,
  settings,
}: SavingsEvolutionChartProps) {
  const lang = settings.language;
  const masked = settings.privacyMode;

  const [horizonMonths, setHorizonMonths] = useState<6 | 12>(6);
  const [focusedGoalId, setFocusedGoalId] = useState<string>('all');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonthIdx = now.getMonth();
  const currentYM = `${currentYear}-${String(currentMonthIdx + 1).padStart(2, '0')}`;

  // Ensure focusedGoalId remains valid if goals list changes
  const activeGoal = useMemo(
    () => (focusedGoalId === 'all' ? null : savingsGoals.find((g) => g.id === focusedGoalId) ?? null),
    [focusedGoalId, savingsGoals]
  );

  const scopedGoals = useMemo(
    () => (activeGoal ? [activeGoal] : savingsGoals),
    [activeGoal, savingsGoals]
  );

  const totalGoalsCurrent = useMemo(
    () => scopedGoals.reduce((sum, g) => sum + g.currentAmount, 0),
    [scopedGoals]
  );

  const totalGoalsTarget = useMemo(
    () => scopedGoals.reduce((sum, g) => sum + g.targetAmount, 0),
    [scopedGoals]
  );

  const openingTotal = useMemo(
    () =>
      Object.values(settings.walletOpeningBalances).reduce(
        (sum, val) => sum + (Number(val) || 0),
        0
      ),
    [settings.walletOpeningBalances]
  );

  const series = useMemo<EvolutionPoint[]>(() => {
    const months: string[] = [];
    for (let i = horizonMonths - 1; i >= 0; i--) {
      const d = new Date(currentYear, currentMonthIdx - i, 1);
      months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }

    const firstYM = months[0];

    // Pre-aggregate income & expense by YYYY-MM
    const monthlyFlows = new Map<string, { income: number; expense: number }>();
    let balanceBeforeHorizon = openingTotal;

    for (const tx of transactions) {
      const ym = tx.date.slice(0, 7);
      if (ym.length !== 7) continue;
      const signed = tx.type === 'income' ? tx.amount : -tx.amount;
      if (ym < firstYM) {
        balanceBeforeHorizon += signed;
      } else if (ym <= currentYM) {
        const entry = monthlyFlows.get(ym) ?? { income: 0, expense: 0 };
        if (tx.type === 'income') entry.income += tx.amount;
        else entry.expense += tx.amount;
        monthlyFlows.set(ym, entry);
      }
    }

    // Build month-by-month positive net savings weights for smooth, realistic goal accumulation
    let runningGlobal = balanceBeforeHorizon;
    const rawMonthly = months.map((ym) => {
      const flow = monthlyFlows.get(ym) ?? { income: 0, expense: 0 };
      const net = flow.income - flow.expense;
      runningGlobal += net;
      const savingsRate = flow.income > 0 ? Math.round((net / flow.income) * 100) : null;
      return {
        ym,
        monthIncome: flow.income,
        monthExpense: flow.expense,
        monthNet: net,
        savingsRate,
        cumulativeGlobalSavings: runningGlobal,
      };
    });

    // Estimate each goal's trajectory from its creation month up to currentYM (reaching exact currentAmount at currentYM)
    return rawMonthly.map((m, idx) => {
      let goalsAccumulated = 0;
      let goalsTarget = 0;

      for (const goal of scopedGoals) {
        const createdYM = getGoalCreationYM(goal, firstYM);
        // Goals created in or before this month count toward the target line from their start
        if (createdYM <= m.ym || m.ym === currentYM) {
          goalsTarget += goal.targetAmount;
        } else {
          // Still show target reference cleanly across horizon when user inspects a single newly created goal
          if (activeGoal) {
            goalsTarget += goal.targetAmount;
          }
        }

        if (m.ym === currentYM) {
          goalsAccumulated += goal.currentAmount;
        } else if (m.ym >= createdYM) {
          // Progress ratio from createdYM (clamped to window start if older) to currentYM
          const effectiveStartYM = createdYM < firstYM ? firstYM : createdYM;
          const totalSpan = Math.max(1, monthsBetweenYM(effectiveStartYM, currentYM));
          const elapsed = Math.max(0, monthsBetweenYM(effectiveStartYM, m.ym));

          // If goal existed before the horizon window, assume an initial baseline proportion
          const priorSpan = createdYM < firstYM ? Math.max(0, monthsBetweenYM(createdYM, firstYM)) : 0;
          const fullLifetime = Math.max(1, priorSpan + totalSpan);
          const baseRatio = (priorSpan + elapsed + 1) / (fullLifetime + 1);

          // Blend slightly with actual cumulative positive net flow share so curve reflects real saving activity
          const weightSum = rawMonthly.reduce((s, r) => s + Math.max(0, r.monthNet), 0);
          const prefixWeight = rawMonthly
            .slice(0, idx + 1)
            .reduce((s, r) => s + Math.max(0, r.monthNet), 0);
          const flowRatio = weightSum > 0 ? prefixWeight / weightSum : baseRatio;
          const blended = Math.min(1, Math.max(0, baseRatio * 0.65 + flowRatio * 0.35));

          goalsAccumulated += Math.round(goal.currentAmount * blended);
        }
      }

      const effectiveTarget = totalGoalsTarget > 0 ? totalGoalsTarget : goalsTarget;
      const goalsPct =
        effectiveTarget > 0 ? Math.min(999, Math.round((goalsAccumulated / effectiveTarget) * 100)) : 0;

      return {
        ...m,
        goalsAccumulated,
        goalsTarget: effectiveTarget,
        goalsPct,
      };
    });
  }, [
    horizonMonths,
    currentYear,
    currentMonthIdx,
    currentYM,
    openingTotal,
    transactions,
    scopedGoals,
    activeGoal,
    totalGoalsTarget,
  ]);

  const firstPoint = series[0];
  const latestPoint = series[series.length - 1];
  const periodGrowth =
    firstPoint && latestPoint
      ? latestPoint.cumulativeGlobalSavings - firstPoint.cumulativeGlobalSavings
      : 0;
  const avgMonthlyNet =
    series.length > 0
      ? Math.round(series.reduce((sum, p) => sum + p.monthNet, 0) / series.length)
      : 0;
  const goalsRemaining = Math.max(0, totalGoalsTarget - totalGoalsCurrent);
  const overallGoalsPct =
    totalGoalsTarget > 0 ? Math.min(100, Math.round((totalGoalsCurrent / totalGoalsTarget) * 100)) : 0;

  // SVG Geometry
  const chart = useMemo(() => {
    const width = 760;
    const height = 264;
    const padLeft = 58;
    const padRight = 22;
    const padTop = 22;
    const padBottom = 38;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const values: number[] = [0];
    for (const pt of series) {
      values.push(pt.cumulativeGlobalSavings);
      if (scopedGoals.length > 0) {
        values.push(pt.goalsAccumulated);
      }
    }
    if (totalGoalsTarget > 0) {
      values.push(totalGoalsTarget);
    }

    const rawMin = Math.min(...values);
    const rawMax = Math.max(...values);
    const padding = Math.max(Math.round((rawMax - rawMin) * 0.12), 10_000);
    const minVal = rawMin < 0 ? rawMin - padding : 0;
    const maxVal = rawMax + padding;
    const span = Math.max(maxVal - minVal, 10_000);

    const count = Math.max(1, series.length);
    const xAt = (idx: number) =>
      count === 1 ? padLeft + plotW / 2 : padLeft + (idx / (count - 1)) * plotW;
    const yAt = (val: number) => padTop + (1 - (val - minVal) / span) * plotH;

    const globalLinePath = series
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(pt.cumulativeGlobalSavings).toFixed(1)}`)
      .join(' ');

    const zeroY = Math.min(padTop + plotH, Math.max(padTop, yAt(0)));
    const globalAreaPath =
      series.length > 0
        ? `${globalLinePath} L ${xAt(series.length - 1).toFixed(1)} ${zeroY.toFixed(1)} L ${xAt(0).toFixed(1)} ${zeroY.toFixed(1)} Z`
        : '';

    const goalsLinePath =
      scopedGoals.length > 0
        ? series
            .map(
              (pt, i) =>
                `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(pt.goalsAccumulated).toFixed(1)}`
            )
            .join(' ')
        : '';

    const targetY = totalGoalsTarget > 0 ? yAt(totalGoalsTarget) : null;

    // 4 clean Y-axis ticks
    const yTicks = [0, 1, 2, 3].map((step) => {
      const value = minVal + (span * (3 - step)) / 3;
      return { value, y: yAt(value) };
    });

    const maxAbsMonthlyNet = Math.max(...series.map((p) => Math.abs(p.monthNet)), 1);

    return {
      width,
      height,
      padLeft,
      padRight,
      padTop,
      padBottom,
      plotW,
      plotH,
      xAt,
      yAt,
      zeroY,
      globalLinePath,
      globalAreaPath,
      goalsLinePath,
      targetY,
      yTicks,
      maxAbsMonthlyNet,
    };
  }, [series, scopedGoals.length, totalGoalsTarget]);

  const activeIdx = hoveredIdx ?? selectedIdx;
  const activePoint = activeIdx !== null && series[activeIdx] ? series[activeIdx] : latestPoint;
  const hoveredPoint = hoveredIdx !== null && series[hoveredIdx] ? series[hoveredIdx] : null;

  return (
    <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 space-y-5">
      {/* Header + Horizon Switcher */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <PiggyBank className="w-5 h-5" />
          </span>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
              {lang === 'fr'
                ? 'Évolution de l’épargne globale & des objectifs'
                : 'Global Savings & Goals Evolution'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'fr'
                ? 'Suivez la croissance cumulée de votre trésorerie face à vos objectifs d’épargne mois par mois.'
                : 'Track your cumulative net savings trajectory alongside your savings goal targets over time.'}
            </p>
          </div>
        </div>

        {/* 6M / 12M Horizon Switcher */}
        <div className="inline-grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl self-start shrink-0">
          {([6, 12] as const).map((h) => (
            <button
              key={h}
              type="button"
              onClick={() => {
                setHorizonMonths(h);
                setHoveredIdx(null);
                setSelectedIdx(null);
              }}
              className={`min-h-[36px] px-3.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                horizonMonths === h
                  ? 'bg-[#0F3D91] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {h} {lang === 'fr' ? 'mois' : 'months'}
            </button>
          ))}
        </div>
      </div>

      {/* 4 Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 p-3.5 sm:p-4">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
            {lang === 'fr' ? 'Épargne globale cumulée' : 'Cumulative global savings'}
          </span>
          <p
            className={`mt-1 text-base sm:text-lg font-extrabold font-mono tabular-nums truncate ${
              (latestPoint?.cumulativeGlobalSavings ?? 0) >= 0
                ? 'text-[#0F3D91] dark:text-blue-400'
                : 'text-orange-600 dark:text-orange-400'
            }`}
          >
            {formatFCFA(latestPoint?.cumulativeGlobalSavings ?? 0, lang, undefined, masked)}
          </p>
          <p
            className={`mt-1 text-[11px] font-semibold font-mono tabular-nums inline-flex items-center gap-1 ${
              periodGrowth >= 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-orange-600 dark:text-orange-400'
            }`}
          >
            {periodGrowth >= 0 ? (
              <TrendingUp className="w-3 h-3 shrink-0" />
            ) : (
              <TrendingDown className="w-3 h-3 shrink-0" />
            )}
            <span>
              {formatFCFA(
                periodGrowth,
                lang,
                periodGrowth > 0 ? '+' : periodGrowth < 0 ? '-' : undefined,
                masked
              )}{' '}
              ({horizonMonths}m)
            </span>
          </p>
        </div>

        <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 p-3.5 sm:p-4">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
            {lang === 'fr' ? 'Épargne nette / mois (moy.)' : 'Avg. net savings / month'}
          </span>
          <p
            className={`mt-1 text-base sm:text-lg font-extrabold font-mono tabular-nums truncate ${
              avgMonthlyNet >= 0
                ? 'text-slate-900 dark:text-slate-100'
                : 'text-orange-600 dark:text-orange-400'
            }`}
          >
            {formatFCFA(
              avgMonthlyNet,
              lang,
              avgMonthlyNet > 0 ? '+' : avgMonthlyNet < 0 ? '-' : undefined,
              masked
            )}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {lang === 'fr' ? `Sur les ${horizonMonths} derniers mois` : `Over last ${horizonMonths} months`}
          </p>
        </div>

        <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 p-3.5 sm:p-4">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
            {activeGoal
              ? activeGoal.name
              : lang === 'fr'
                ? 'Épargné sur objectifs'
                : 'Saved toward goals'}
          </span>
          <p className="mt-1 text-base sm:text-lg font-extrabold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 truncate">
            {formatFCFA(totalGoalsCurrent, lang, undefined, masked)}
          </p>
          <p className="mt-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
            {totalGoalsTarget > 0
              ? `${overallGoalsPct}% · / ${formatShortFCFA(totalGoalsTarget, lang, masked)} FCFA`
              : lang === 'fr'
                ? 'Aucun objectif défini'
                : 'No goals set yet'}
          </p>
        </div>

        <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 p-3.5 sm:p-4">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
            {lang === 'fr' ? 'Reste à atteindre' : 'Remaining to target'}
          </span>
          <p className="mt-1 text-base sm:text-lg font-extrabold font-mono tabular-nums text-slate-900 dark:text-slate-100 truncate">
            {totalGoalsTarget > 0
              ? formatFCFA(goalsRemaining, lang, undefined, masked)
              : '—'}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {totalGoalsTarget > 0 && goalsRemaining === 0
              ? lang === 'fr'
                ? 'Objectif(s) atteint(s) !'
                : 'Goal target reached!'
              : `${scopedGoals.length} ${
                  lang === 'fr'
                    ? `objectif${scopedGoals.length > 1 ? 's' : ''}`
                    : `goal${scopedGoals.length !== 1 ? 's' : ''}`
                }`}
          </p>
        </div>
      </div>

      {/* Optional Goal Focus Filter Bar */}
      {savingsGoals.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => setFocusedGoalId('all')}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-bold border transition-colors whitespace-nowrap shrink-0 ${
              focusedGoalId === 'all'
                ? 'bg-[#0F3D91] border-[#0F3D91] text-white'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#1D4ED8]'
            }`}
          >
            {lang === 'fr'
              ? `Tous les objectifs (${savingsGoals.length})`
              : `All goals (${savingsGoals.length})`}
          </button>
          {savingsGoals.map((goal) => {
            const isSelected = focusedGoalId === goal.id;
            return (
              <button
                key={goal.id}
                type="button"
                onClick={() => setFocusedGoalId(isSelected ? 'all' : goal.id)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold border inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                  isSelected
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-500'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: isSelected ? '#FFFFFF' : goal.color }}
                />
                <span>{goal.name}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="w-3 h-1 rounded-full bg-[#0F3D91] dark:bg-blue-400" />
            <span>{lang === 'fr' ? 'Épargne globale cumulée' : 'Cumulative global savings'}</span>
          </span>
          {scopedGoals.length > 0 && (
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="w-3 h-1 rounded-full bg-emerald-600 dark:bg-emerald-400" />
              <span>{lang === 'fr' ? 'Progression objectifs' : 'Goals savings progress'}</span>
            </span>
          )}
          {totalGoalsTarget > 0 && (
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="w-3.5 border-t-2 border-dashed border-orange-500" />
              <span>
                {lang === 'fr' ? 'Cible objectifs' : 'Goals target'} (
                {formatShortFCFA(totalGoalsTarget, lang, masked)} FCFA)
              </span>
            </span>
          )}
        </div>
        <span className="text-[11px] text-slate-400 dark:text-slate-500">
          {lang === 'fr' ? 'Survolez ou touchez un mois pour le détail' : 'Hover or tap a month for details'}
        </span>
      </div>

      {/* Interactive SVG Time-Series Chart */}
      <div
        className="relative select-none"
        onMouseLeave={() => setHoveredIdx(null)}
      >
        {/* Floating Tooltip on Hover */}
        {hoveredPoint && hoveredIdx !== null && (
          <div
            className="pointer-events-none hidden sm:block absolute top-2 z-20 w-64 rounded-2xl bg-slate-900/95 dark:bg-slate-800/95 text-white border border-slate-700/80 shadow-xl p-3.5 text-xs transition-all duration-100"
            style={{
              left:
                hoveredIdx >= series.length / 2
                  ? `${Math.max(2, (chart.xAt(hoveredIdx) / chart.width) * 100 - 36)}%`
                  : `${Math.min(64, (chart.xAt(hoveredIdx) / chart.width) * 100 + 3)}%`,
            }}
          >
            <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-white/10">
              <span className="font-bold text-white">
                {formatMonthLabel(hoveredPoint.ym, lang)}
              </span>
              {hoveredPoint.savingsRate !== null && (
                <span
                  className={`font-mono tabular-nums font-bold ${
                    hoveredPoint.savingsRate >= 0 ? 'text-emerald-400' : 'text-orange-400'
                  }`}
                >
                  {hoveredPoint.savingsRate >= 0 ? '+' : ''}
                  {hoveredPoint.savingsRate}%
                </span>
              )}
            </div>

            <div className="space-y-1.5 font-mono tabular-nums">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-300 font-sans">
                  {lang === 'fr' ? 'Épargne cumulée' : 'Cumulative'}
                </span>
                <span className="font-bold text-blue-300">
                  {formatFCFA(hoveredPoint.cumulativeGlobalSavings, lang, undefined, masked)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-300 font-sans">
                  {lang === 'fr' ? 'Variation du mois' : 'Monthly net'}
                </span>
                <span
                  className={`font-bold ${
                    hoveredPoint.monthNet >= 0 ? 'text-emerald-400' : 'text-orange-400'
                  }`}
                >
                  {formatFCFA(
                    hoveredPoint.monthNet,
                    lang,
                    hoveredPoint.monthNet > 0 ? '+' : hoveredPoint.monthNet < 0 ? '-' : undefined,
                    masked
                  )}
                </span>
              </div>
              {scopedGoals.length > 0 && (
                <>
                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/10">
                    <span className="text-slate-300 font-sans">
                      {lang === 'fr' ? 'Épargne objectifs' : 'Goals saved'}
                    </span>
                    <span className="font-bold text-emerald-300">
                      {formatFCFA(hoveredPoint.goalsAccumulated, lang, undefined, masked)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span className="font-sans">{lang === 'fr' ? 'Avancement cible' : 'Target progress'}</span>
                    <span>
                      {hoveredPoint.goalsPct}% / {formatShortFCFA(hoveredPoint.goalsTarget, lang, masked)}
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        <svg
          viewBox={`0 0 ${chart.width} ${chart.height}`}
          className="w-full h-auto overflow-visible"
          role="img"
          aria-label={
            lang === 'fr'
              ? 'Graphique d’évolution de l’épargne globale et des objectifs'
              : 'Global savings and goals evolution chart'
          }
        >
          <defs>
            <linearGradient id="savingsGlobalGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1D4ED8" stopOpacity="0.26" />
              <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Horizontal Y-axis gridlines & labels */}
          {chart.yTicks.map((tick, idx) => (
            <g key={`ytick-${idx}`}>
              <line
                x1={chart.padLeft}
                x2={chart.width - chart.padRight}
                y1={tick.y}
                y2={tick.y}
                className="stroke-slate-200 dark:stroke-slate-800"
                strokeDasharray="3 4"
                strokeWidth="1"
              />
              <text
                x={chart.padLeft - 8}
                y={tick.y + 4}
                textAnchor="end"
                className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono"
              >
                {formatShortFCFA(tick.value, lang, masked)}
              </text>
            </g>
          ))}

          {/* Zero Baseline */}
          <line
            x1={chart.padLeft}
            x2={chart.width - chart.padRight}
            y1={chart.zeroY}
            y2={chart.zeroY}
            className="stroke-slate-300 dark:stroke-slate-700"
            strokeWidth="1.2"
          />

          {/* Subtle monthly net delta mini-bars along bottom baseline */}
          {series.map((pt, i) => {
            const cx = chart.xAt(i);
            const barW = horizonMonths === 12 ? 12 : 18;
            const barH = Math.max(3, (Math.abs(pt.monthNet) / chart.maxAbsMonthlyNet) * 26);
            const barY = chart.padTop + chart.plotH - barH;
            return (
              <rect
                key={`netbar-${pt.ym}`}
                x={cx - barW / 2}
                y={barY}
                width={barW}
                height={barH}
                rx={3}
                className={
                  pt.monthNet >= 0
                    ? 'fill-blue-500/18 dark:fill-blue-400/20'
                    : 'fill-orange-500/25 dark:fill-orange-400/25'
                }
              />
            );
          })}

          {/* Goals Target Dashed Reference Line */}
          {chart.targetY !== null && (
            <g>
              <line
                x1={chart.padLeft}
                x2={chart.width - chart.padRight}
                y1={chart.targetY}
                y2={chart.targetY}
                stroke="#EA580C"
                strokeWidth="1.6"
                strokeDasharray="6 5"
              />
              <text
                x={chart.width - chart.padRight}
                y={Math.max(12, chart.targetY - 6)}
                textAnchor="end"
                className="fill-orange-600 dark:fill-orange-400 text-[10px] font-bold font-mono"
              >
                {lang === 'fr' ? 'Cible' : 'Target'}: {formatShortFCFA(totalGoalsTarget, lang, masked)}
              </text>
            </g>
          )}

          {/* Global Cumulative Savings Area & Line */}
          {chart.globalAreaPath && (
            <path d={chart.globalAreaPath} fill="url(#savingsGlobalGrad)" />
          )}
          {chart.globalLinePath && (
            <path
              d={chart.globalLinePath}
              fill="none"
              stroke="#1D4ED8"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Savings Goals Accumulation Curve */}
          {chart.goalsLinePath && (
            <path
              d={chart.goalsLinePath}
              fill="none"
              stroke="#059669"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Active Crosshair */}
          {activeIdx !== null && series[activeIdx] && (
            <line
              x1={chart.xAt(activeIdx)}
              x2={chart.xAt(activeIdx)}
              y1={chart.padTop}
              y2={chart.padTop + chart.plotH}
              className="stroke-slate-400/70 dark:stroke-slate-500/70"
              strokeWidth="1.2"
              strokeDasharray="3 3"
            />
          )}

          {/* Data Points & X-Axis Labels + Interactive Hit Zones */}
          {series.map((pt, i) => {
            const cx = chart.xAt(i);
            const cyGlobal = chart.yAt(pt.cumulativeGlobalSavings);
            const cyGoal = chart.yAt(pt.goalsAccumulated);
            const isActive = activeIdx === i;
            const slotWidth = series.length > 1 ? chart.plotW / (series.length - 1) : chart.plotW;

            return (
              <g key={pt.ym}>
                {/* Global Savings Dot */}
                <circle
                  cx={cx}
                  cy={cyGlobal}
                  r={isActive ? 5.5 : 3.5}
                  fill={isActive ? '#0F3D91' : '#1D4ED8'}
                  stroke="#FFFFFF"
                  strokeWidth={isActive ? 2.2 : 1.5}
                  className="transition-all duration-100"
                />

                {/* Goal Savings Dot */}
                {scopedGoals.length > 0 && (
                  <circle
                    cx={cx}
                    cy={cyGoal}
                    r={isActive ? 5 : 3.2}
                    fill="#059669"
                    stroke="#FFFFFF"
                    strokeWidth={isActive ? 2 : 1.4}
                    className="transition-all duration-100"
                  />
                )}

                {/* X-Axis Month Label */}
                <text
                  x={cx}
                  y={chart.height - 10}
                  textAnchor="middle"
                  className={`text-[10.5px] font-semibold ${
                    isActive
                      ? 'fill-[#0F3D91] dark:fill-blue-300 font-bold'
                      : 'fill-slate-500 dark:fill-slate-400'
                  }`}
                >
                  {formatShortMonth(pt.ym, lang)}
                </text>

                {/* Invisible Hover / Click Hit Area */}
                <rect
                  x={Math.max(chart.padLeft - 10, cx - slotWidth / 2)}
                  y={chart.padTop}
                  width={slotWidth}
                  height={chart.plotH + 26}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(i)}
                  onClick={() => setSelectedIdx((prev) => (prev === i ? null : i))}
                />
              </g>
            );
          })}
        </svg>
      </div>

      {/* Selected / Hovered Month Detailed Breakdown Strip (great for mobile & desktop scan) */}
      {activePoint && (
        <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#0F3D91] dark:text-blue-400 shrink-0" />
            <span className="font-bold text-slate-900 dark:text-slate-100">
              {formatMonthLabel(activePoint.ym, lang)}
            </span>
            {activePoint.savingsRate !== null && (
              <span
                className={`font-mono tabular-nums font-bold ${
                  activePoint.savingsRate >= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-orange-600 dark:text-orange-400'
                }`}
              >
                ({lang === 'fr' ? 'Taux' : 'Rate'} : {activePoint.savingsRate}%)
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono tabular-nums">
            <span className="text-slate-600 dark:text-slate-300">
              {lang === 'fr' ? 'Revenus' : 'In'}:{' '}
              <strong className="text-[#0F3D91] dark:text-blue-400">
                {formatFCFA(activePoint.monthIncome, lang, '+', masked)}
              </strong>
            </span>
            <span className="text-slate-600 dark:text-slate-300">
              {lang === 'fr' ? 'Dépenses' : 'Out'}:{' '}
              <strong className="text-orange-600 dark:text-orange-400">
                {formatFCFA(activePoint.monthExpense, lang, '-', masked)}
              </strong>
            </span>
            <span className="text-slate-600 dark:text-slate-300">
              {lang === 'fr' ? 'Cumul' : 'Total'}:{' '}
              <strong className="text-slate-900 dark:text-white">
                {formatFCFA(activePoint.cumulativeGlobalSavings, lang, undefined, masked)}
              </strong>
            </span>
          </div>
        </div>
      )}

      {/* Per-Goal Progress & Monthly Pace Breakdown */}
      <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Target className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>
              {lang === 'fr'
                ? 'Suivi détaillé par objectif d’épargne'
                : 'Detailed Savings Goals Progress'}
            </span>
          </h3>
          {savingsGoals.length > 0 && (
            <span className="text-xs font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
              {overallGoalsPct}% {lang === 'fr' ? 'global' : 'overall'}
            </span>
          )}
        </div>

        {savingsGoals.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
            {lang === 'fr'
              ? 'Aucun objectif d’épargne configuré pour le moment. Créez vos objectifs dans l’onglet Plan → Épargne pour suivre leur progression face à votre épargne globale.'
              : 'No savings goals configured yet. Create goals in Plan → Savings to track their trajectory alongside your global savings.'}
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {savingsGoals.map((goal) => {
              const pct =
                goal.targetAmount > 0
                  ? Math.min(100, Math.round((goal.currentAmount / goal.targetAmount) * 100))
                  : 0;
              const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);
              const reached = remaining === 0 && goal.targetAmount > 0;
              const monthsLeft = computeRemainingMonthsToDeadline(goal.deadline);
              const requiredMonthly =
                !reached && monthsLeft !== null && monthsLeft > 0
                  ? Math.ceil(remaining / monthsLeft)
                  : null;
              const isFocused = focusedGoalId === goal.id;

              return (
                <button
                  key={goal.id}
                  type="button"
                  onClick={() => setFocusedGoalId(isFocused ? 'all' : goal.id)}
                  className={`text-left rounded-2xl border p-4 transition-all ${
                    isFocused
                      ? 'bg-emerald-50/60 dark:bg-emerald-950/25 border-emerald-400 dark:border-emerald-700'
                      : 'bg-white dark:bg-slate-900/60 border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: goal.color }}
                      >
                        <IconByName name={goal.icon} className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                          {goal.name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {goal.deadline
                            ? `${lang === 'fr' ? 'Échéance' : 'Target date'}: ${formatDateLocalized(goal.deadline, lang)}`
                            : lang === 'fr'
                              ? 'Sans date limite'
                              : 'No target date'}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`text-xs font-extrabold font-mono tabular-nums shrink-0 ${
                        reached
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {pct}%
                    </span>
                  </div>

                  {/* Progress Bar */}
                  <div className="mt-3 h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: reached ? '#059669' : goal.color,
                      }}
                    />
                  </div>

                  {/* Numbers + Required Monthly Pace */}
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200 font-semibold">
                      {formatFCFA(goal.currentAmount, lang, undefined, masked)}{' '}
                      <span className="text-slate-400 dark:text-slate-500 font-normal">
                        / {formatFCFA(goal.targetAmount, lang, undefined, masked)}
                      </span>
                    </span>

                    {reached ? (
                      <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{lang === 'fr' ? 'Objectif atteint' : 'Goal reached'}</span>
                      </span>
                    ) : requiredMonthly !== null ? (
                      <span className="font-mono tabular-nums font-semibold text-[#0F3D91] dark:text-blue-400">
                        {formatFCFA(requiredMonthly, lang, undefined, masked)}/
                        {lang === 'fr' ? 'mois' : 'mo'}
                      </span>
                    ) : (
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {lang === 'fr' ? 'Reste' : 'Left'}:{' '}
                        {formatFCFA(remaining, lang, undefined, masked)}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
