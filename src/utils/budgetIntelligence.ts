import {
  CategoryBudgets,
  CategoryId,
  MonthlyBudgetRecord,
  MonthlyBudgetsMap,
  Transaction,
} from '../types';
import { getYearMonthKey, shiftYearMonth } from './storage';

const ROLLOVER_SETTINGS_KEY = 'mybudget_rollover_settings_v1';

export interface RolloverSettings {
  enabled: boolean;
  includeDeficit: boolean;
}

export const DEFAULT_ROLLOVER_SETTINGS: RolloverSettings = {
  enabled: true,
  includeDeficit: false,
};

export function loadRolloverSettings(): RolloverSettings {
  try {
    const raw = localStorage.getItem(ROLLOVER_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_ROLLOVER_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<RolloverSettings>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      includeDeficit: Boolean(parsed.includeDeficit),
    };
  } catch {
    return { ...DEFAULT_ROLLOVER_SETTINGS };
  }
}

export function saveRolloverSettings(settings: RolloverSettings): void {
  try {
    localStorage.setItem(ROLLOVER_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export type PaceStatus = 'no_limit' | 'on_track' | 'caution' | 'fast' | 'over';

export interface PaceMetrics {
  baseLimit: number;
  rolloverDelta: number; // Applied rollover (0 when rollover disabled)
  availableRollover: number; // Potential rollover from previous month
  effectiveLimit: number;
  spent: number;
  remaining: number;
  rawPct: number;
  clampedPct: number;
  dailyBurnRate: number;
  projectedMonthEnd: number;
  projectedVariance: number; // effectiveLimit - projectedMonthEnd (negative = projected overspend)
  safeDailyAllowance: number;
  expectedSpentByToday: number;
  paceDelta: number; // spent - expectedSpentByToday
  estimatedRunoutDay: number | null;
  status: PaceStatus;
}

export interface CategoryBudgetIntelligence extends PaceMetrics {
  categoryId: CategoryId;
}

export interface MonthBudgetIntelligence {
  targetYM: string;
  prevYM: string;
  isCurrentMonth: boolean;
  isPastMonth: boolean;
  isFutureMonth: boolean;
  dayOfMonth: number;
  daysInMonth: number;
  daysRemaining: number;
  monthProgressPct: number;
  hasPreviousMonthData: boolean;
  global: PaceMetrics;
  categories: Record<string, CategoryBudgetIntelligence>;
  atRiskCategories: CategoryBudgetIntelligence[];
  totalCategoryRolloverDelta: number;
  totalAvailableCategoryRollover: number;
}

function getDaysInYearMonth(ym: string): number {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return 30;
  return new Date(y, m, 0).getDate();
}

function computePaceForItem(params: {
  baseLimit: number;
  availableRollover: number;
  rolloverEnabled: boolean;
  spent: number;
  isCurrentMonth: boolean;
  isPastMonth: boolean;
  dayOfMonth: number;
  daysInMonth: number;
  daysRemaining: number;
}): PaceMetrics {
  const {
    baseLimit,
    availableRollover,
    rolloverEnabled,
    spent,
    isCurrentMonth,
    isPastMonth,
    dayOfMonth,
    daysInMonth,
    daysRemaining,
  } = params;

  const rolloverDelta = rolloverEnabled ? availableRollover : 0;
  const effectiveLimit =
    baseLimit > 0
      ? Math.max(0, baseLimit + rolloverDelta)
      : rolloverDelta > 0
        ? rolloverDelta
        : 0;

  const remaining = effectiveLimit - spent;
  const rawPct = effectiveLimit > 0 ? Math.round((spent / effectiveLimit) * 100) : 0;
  const clampedPct = Math.min(100, Math.max(0, rawPct));

  const elapsedDays = isCurrentMonth
    ? Math.max(1, dayOfMonth)
    : isPastMonth
      ? daysInMonth
      : 0;

  const dailyBurnRate = elapsedDays > 0 ? spent / elapsedDays : 0;
  const projectedMonthEnd = isCurrentMonth
    ? Math.round(dailyBurnRate * daysInMonth)
    : spent;
  const projectedVariance = effectiveLimit - projectedMonthEnd;

  const safeDailyAllowance =
    isCurrentMonth && effectiveLimit > 0
      ? daysRemaining > 0
        ? Math.max(0, Math.floor(remaining / daysRemaining))
        : Math.max(0, remaining)
      : 0;

  const expectedSpentByToday =
    isCurrentMonth && effectiveLimit > 0
      ? Math.round((effectiveLimit * dayOfMonth) / daysInMonth)
      : effectiveLimit;

  const paceDelta = spent - expectedSpentByToday;

  let estimatedRunoutDay: number | null = null;
  if (
    isCurrentMonth &&
    effectiveLimit > 0 &&
    dailyBurnRate > 0 &&
    spent <= effectiveLimit &&
    projectedMonthEnd > effectiveLimit
  ) {
    estimatedRunoutDay = Math.min(
      daysInMonth,
      Math.max(dayOfMonth, Math.ceil(effectiveLimit / dailyBurnRate))
    );
  }

  let status: PaceStatus = 'no_limit';
  if (effectiveLimit > 0) {
    if (spent > effectiveLimit) {
      status = 'over';
    } else if (
      isCurrentMonth &&
      dayOfMonth >= 3 &&
      projectedMonthEnd > effectiveLimit * 1.05
    ) {
      status = 'fast';
    } else if (rawPct >= 85 || (isCurrentMonth && projectedMonthEnd > effectiveLimit)) {
      status = 'caution';
    } else {
      status = 'on_track';
    }
  }

  return {
    baseLimit,
    rolloverDelta,
    availableRollover,
    effectiveLimit,
    spent,
    remaining,
    rawPct,
    clampedPct,
    dailyBurnRate: Math.round(dailyBurnRate),
    projectedMonthEnd,
    projectedVariance,
    safeDailyAllowance,
    expectedSpentByToday,
    paceDelta,
    estimatedRunoutDay,
    status,
  };
}

export function computeMonthBudgetIntelligence(params: {
  targetYM: string;
  monthlyBudgets: MonthlyBudgetsMap;
  fallbackCurrentGlobalLimit: number;
  fallbackCurrentCategoryBudgets: CategoryBudgets;
  transactions: Transaction[];
  rolloverSettings: RolloverSettings;
  referenceDate?: Date;
}): MonthBudgetIntelligence {
  const {
    targetYM,
    monthlyBudgets,
    fallbackCurrentGlobalLimit,
    fallbackCurrentCategoryBudgets,
    transactions,
    rolloverSettings,
    referenceDate = new Date(),
  } = params;

  const currentYM = getYearMonthKey(referenceDate);
  const prevYM = shiftYearMonth(targetYM, -1);
  const isCurrentMonth = targetYM === currentYM;
  const isPastMonth = targetYM < currentYM;
  const isFutureMonth = targetYM > currentYM;

  const daysInMonth = getDaysInYearMonth(targetYM);
  const dayOfMonth = isCurrentMonth
    ? Math.min(daysInMonth, Math.max(1, referenceDate.getDate()))
    : isPastMonth
      ? daysInMonth
      : 0;
  const daysRemaining = isCurrentMonth
    ? Math.max(0, daysInMonth - dayOfMonth)
    : isFutureMonth
      ? daysInMonth
      : 0;
  const monthProgressPct = isCurrentMonth
    ? Math.min(100, Math.max(3, Math.round((dayOfMonth / daysInMonth) * 100)))
    : isPastMonth
      ? 100
      : 0;

  const targetRecord: MonthlyBudgetRecord =
    monthlyBudgets[targetYM] ??
    (isCurrentMonth
      ? {
          monthlyLimit: fallbackCurrentGlobalLimit,
          categories: fallbackCurrentCategoryBudgets,
        }
      : { monthlyLimit: 0, categories: {} });

  const prevRecord: MonthlyBudgetRecord | undefined = monthlyBudgets[prevYM];

  // Aggregate spending for targetYM and prevYM in one pass
  let targetTotalSpent = 0;
  let prevTotalSpent = 0;
  const targetCatSpent: Record<string, number> = {};
  const prevCatSpent: Record<string, number> = {};

  for (const tx of transactions) {
    if (tx.type !== 'expense') continue;
    if (tx.date.startsWith(targetYM)) {
      targetTotalSpent += tx.amount;
      targetCatSpent[tx.category] = (targetCatSpent[tx.category] ?? 0) + tx.amount;
    } else if (tx.date.startsWith(prevYM)) {
      prevTotalSpent += tx.amount;
      prevCatSpent[tx.category] = (prevCatSpent[tx.category] ?? 0) + tx.amount;
    }
  }

  const hasPreviousMonthData = Boolean(
    prevRecord &&
      (prevRecord.monthlyLimit > 0 || Object.keys(prevRecord.categories).length > 0)
  );

  // Global rollover calculation
  const prevGlobalLimit = prevRecord?.monthlyLimit ?? 0;
  const rawGlobalPrevDiff = prevGlobalLimit > 0 ? prevGlobalLimit - prevTotalSpent : 0;
  const availableGlobalRollover =
    prevGlobalLimit > 0
      ? rawGlobalPrevDiff >= 0
        ? rawGlobalPrevDiff
        : rolloverSettings.includeDeficit
          ? rawGlobalPrevDiff
          : 0
      : 0;

  const global = computePaceForItem({
    baseLimit: targetRecord.monthlyLimit ?? 0,
    availableRollover: availableGlobalRollover,
    rolloverEnabled: rolloverSettings.enabled,
    spent: targetTotalSpent,
    isCurrentMonth,
    isPastMonth,
    dayOfMonth,
    daysInMonth,
    daysRemaining,
  });

  // Collect all relevant category IDs from target budget, prev budget, and target spend
  const allCatIds = new Set<string>([
    ...Object.keys(targetRecord.categories ?? {}),
    ...Object.keys(prevRecord?.categories ?? {}),
    ...Object.keys(targetCatSpent),
  ]);

  const categories: Record<string, CategoryBudgetIntelligence> = {};
  let totalCategoryRolloverDelta = 0;
  let totalAvailableCategoryRollover = 0;

  for (const catId of allCatIds) {
    const baseLimit = targetRecord.categories?.[catId] ?? 0;
    const prevLimit = prevRecord?.categories?.[catId] ?? 0;
    const prevSpent = prevCatSpent[catId] ?? 0;
    const rawDiff = prevLimit > 0 ? prevLimit - prevSpent : 0;
    const availableRollover =
      prevLimit > 0
        ? rawDiff >= 0
          ? rawDiff
          : rolloverSettings.includeDeficit
            ? rawDiff
            : 0
        : 0;

    // Only carry rollover into categories that are actively budgeted (or have positive carry)
    const effectiveAvailable = baseLimit > 0 || availableRollover > 0 ? availableRollover : 0;

    const metrics = computePaceForItem({
      baseLimit,
      availableRollover: effectiveAvailable,
      rolloverEnabled: rolloverSettings.enabled,
      spent: targetCatSpent[catId] ?? 0,
      isCurrentMonth,
      isPastMonth,
      dayOfMonth,
      daysInMonth,
      daysRemaining,
    });

    totalAvailableCategoryRollover += effectiveAvailable;
    totalCategoryRolloverDelta += metrics.rolloverDelta;
    categories[catId] = {
      categoryId: catId,
      ...metrics,
    };
  }

  const severityRank: Record<PaceStatus, number> = {
    over: 4,
    fast: 3,
    caution: 2,
    on_track: 1,
    no_limit: 0,
  };

  const atRiskCategories = Object.values(categories)
    .filter((c) => c.status === 'over' || c.status === 'fast' || c.status === 'caution')
    .sort((a, b) => {
      const rankDiff = severityRank[b.status] - severityRank[a.status];
      if (rankDiff !== 0) return rankDiff;
      const projRatioB = b.effectiveLimit > 0 ? b.projectedMonthEnd / b.effectiveLimit : 0;
      const projRatioA = a.effectiveLimit > 0 ? a.projectedMonthEnd / a.effectiveLimit : 0;
      return projRatioB - projRatioA;
    });

  return {
    targetYM,
    prevYM,
    isCurrentMonth,
    isPastMonth,
    isFutureMonth,
    dayOfMonth,
    daysInMonth,
    daysRemaining,
    monthProgressPct,
    hasPreviousMonthData,
    global,
    categories,
    atRiskCategories,
    totalCategoryRolloverDelta,
    totalAvailableCategoryRollover,
  };
}
