import {
  BudgetSettings,
  DebtRecord,
  RecurringRule,
  ReminderItem,
  Transaction,
  WalletTransfer,
} from '../types';
import { toISODate } from '../i18n';
import { advanceRecurringDate, computeWalletBalances } from './storage';

export interface CashflowEvent {
  title: string;
  amount: number; // positive = inflow, negative = outflow
  kind: 'recurring' | 'debt' | 'tontine' | 'purchase';
}

export interface CashflowDayPoint {
  date: string; // YYYY-MM-DD
  dayOffset: number; // 0..30
  baseBalance: number;
  simulatedBalance: number;
  events: CashflowEvent[];
}

export interface PurchaseSimulationInput {
  title: string;
  amount: number;
  date: string; // YYYY-MM-DD
}

export interface CashflowSimulationResult {
  startingBalance: number;
  days: CashflowDayPoint[];
  minBaseBalance: number;
  minSimulatedBalance: number;
  minSimulatedDate: string;
  endingBaseBalance: number;
  endingSimulatedBalance: number;
  scheduledInflows: number;
  scheduledOutflows: number;
  monthlySpentWithPurchase: number;
  monthlyLimitExceeded: boolean;
  verdict: 'safe' | 'caution' | 'danger';
  recommendedDate: string | null;
}

function addDays(base: Date, days: number): Date {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + days);
}

function daysBetweenISO(fromISO: string, toISO: string): number {
  const [fy, fm, fd] = fromISO.split('-').map(Number);
  const [ty, tm, td] = toISO.split('-').map(Number);
  if (!fy || !fm || !fd || !ty || !tm || !td) return 999;
  const fromMs = Date.UTC(fy, fm - 1, fd);
  const toMs = Date.UTC(ty, tm - 1, td);
  return Math.round((toMs - fromMs) / 86400000);
}

export function simulateCashflow30Days(params: {
  transactions: Transaction[];
  walletTransfers: WalletTransfer[];
  recurringRules: RecurringRule[];
  debts: DebtRecord[];
  settings: BudgetSettings;
  purchase?: PurchaseSimulationInput | null;
}): CashflowSimulationResult {
  const { transactions, walletTransfers, recurringRules, debts, settings, purchase } = params;

  const balances = computeWalletBalances(
    transactions,
    walletTransfers,
    settings.walletOpeningBalances
  );
  const startingBalance =
    balances.mobile_money + balances.cash + balances.transfer + balances.card;

  const today = new Date();
  const todayISO = toISODate(today);
  const endISO = toISODate(addDays(today, 30));

  // Map YYYY-MM-DD -> scheduled events
  const eventsByDate = new Map<string, CashflowEvent[]>();
  const pushEvent = (dateISO: string, event: CashflowEvent) => {
    const existing = eventsByDate.get(dateISO);
    if (existing) {
      existing.push(event);
    } else {
      eventsByDate.set(dateISO, [event]);
    }
  };

  let scheduledInflows = 0;
  let scheduledOutflows = 0;

  // 1. Project active recurring rules within [today, today+30]
  for (const rule of recurringRules) {
    if (!rule.active) continue;
    let cursor = rule.nextDueDate;
    let guard = 0;
    // If overdue, place it on today so the user sees its immediate impact
    if (cursor < todayISO) {
      cursor = todayISO;
    }
    while (cursor <= endISO && guard < 8) {
      const signed = rule.type === 'income' ? rule.amount : -rule.amount;
      pushEvent(cursor, {
        title: rule.title,
        amount: signed,
        kind: 'recurring',
      });
      if (signed >= 0) scheduledInflows += signed;
      else scheduledOutflows += Math.abs(signed);

      const next = advanceRecurringDate(cursor, rule.frequency);
      if (next <= cursor) break;
      cursor = next;
      guard++;
    }
  }

  // 2. Project pending debts & tontines due within [today, today+30]
  for (const debt of debts) {
    const remaining = Math.max(0, debt.totalAmount - debt.paidAmount);
    if (remaining <= 0 || !debt.dueDate) continue;
    if (debt.dueDate <= endISO) {
      const targetDate = debt.dueDate < todayISO ? todayISO : debt.dueDate;
      const signed = debt.kind === 'lent' ? remaining : -remaining;
      pushEvent(targetDate, {
        title: debt.personName,
        amount: signed,
        kind: debt.kind === 'tontine' ? 'tontine' : 'debt',
      });
      if (signed >= 0) scheduledInflows += signed;
      else scheduledOutflows += Math.abs(signed);
    }
  }

  // Build 31 daily points (day 0 .. day 30)
  const validPurchase =
    purchase && purchase.amount > 0
      ? {
          title: purchase.title.trim() || 'Achat simulé',
          amount: Math.round(purchase.amount),
          date:
            purchase.date < todayISO
              ? todayISO
              : purchase.date > endISO
                ? endISO
                : purchase.date,
        }
      : null;

  const days: CashflowDayPoint[] = [];
  let runningBase = startingBalance;
  let runningSim = startingBalance;
  let minBaseBalance = startingBalance;
  let minSimulatedBalance = startingBalance;
  let minSimulatedDate = todayISO;

  for (let offset = 0; offset <= 30; offset++) {
    const dISO = toISODate(addDays(today, offset));
    const dayEvents = [...(eventsByDate.get(dISO) ?? [])];
    const baseDelta = dayEvents.reduce((sum, e) => sum + e.amount, 0);

    runningBase += baseDelta;
    runningSim += baseDelta;

    if (validPurchase && validPurchase.date === dISO) {
      runningSim -= validPurchase.amount;
      dayEvents.push({
        title: validPurchase.title,
        amount: -validPurchase.amount,
        kind: 'purchase',
      });
    }

    if (runningBase < minBaseBalance) {
      minBaseBalance = runningBase;
    }
    if (runningSim < minSimulatedBalance) {
      minSimulatedBalance = runningSim;
      minSimulatedDate = dISO;
    }

    days.push({
      date: dISO,
      dayOffset: offset,
      baseBalance: runningBase,
      simulatedBalance: runningSim,
      events: dayEvents,
    });
  }

  // Monthly budget check if purchase falls in current month
  const currentMonthPrefix = todayISO.slice(0, 7);
  const currentMonthExpenses = transactions
    .filter((tx) => tx.type === 'expense' && tx.date.startsWith(currentMonthPrefix))
    .reduce((sum, tx) => sum + tx.amount, 0);
  const purchaseInCurrentMonth =
    validPurchase && validPurchase.date.startsWith(currentMonthPrefix)
      ? validPurchase.amount
      : 0;
  const monthlySpentWithPurchase = currentMonthExpenses + purchaseInCurrentMonth;
  const monthlyLimitExceeded =
    settings.monthlyExpenseLimit > 0 &&
    purchaseInCurrentMonth > 0 &&
    monthlySpentWithPurchase > settings.monthlyExpenseLimit;

  // Determine safety buffer (~15% of starting balance or 25,000 FCFA minimum)
  const safetyBuffer = Math.max(25000, Math.round(Math.max(startingBalance, 0) * 0.15));

  let verdict: 'safe' | 'caution' | 'danger' = 'safe';
  if (minSimulatedBalance < 0) {
    verdict = 'danger';
  } else if (minSimulatedBalance < safetyBuffer || monthlyLimitExceeded) {
    verdict = 'caution';
  }

  // If caution or danger with a purchase, find the earliest date in the next 30 days
  // where buying it keeps every subsequent day >= safetyBuffer (or >= 0 as fallback)
  let recommendedDate: string | null = null;
  if (validPurchase && verdict !== 'safe') {
    for (let candidate = 0; candidate <= 30; candidate++) {
      let minAfter = Infinity;
      for (let i = candidate; i <= 30; i++) {
        const projected = days[i].baseBalance - validPurchase.amount;
        if (projected < minAfter) minAfter = projected;
      }
      if (minAfter >= safetyBuffer) {
        recommendedDate = days[candidate].date;
        break;
      }
    }
    if (!recommendedDate && verdict === 'danger') {
      for (let candidate = 0; candidate <= 30; candidate++) {
        let minAfter = Infinity;
        for (let i = candidate; i <= 30; i++) {
          const projected = days[i].baseBalance - validPurchase.amount;
          if (projected < minAfter) minAfter = projected;
        }
        if (minAfter >= 0) {
          recommendedDate = days[candidate].date;
          break;
        }
      }
    }
  }

  return {
    startingBalance,
    days,
    minBaseBalance,
    minSimulatedBalance,
    minSimulatedDate,
    endingBaseBalance: runningBase,
    endingSimulatedBalance: runningSim,
    scheduledInflows,
    scheduledOutflows,
    monthlySpentWithPurchase,
    monthlyLimitExceeded,
    verdict,
    recommendedDate,
  };
}

export function computeUpcomingReminders(
  recurringRules: RecurringRule[],
  debts: DebtRecord[],
  windowDays = 3
): ReminderItem[] {
  const todayISO = toISODate(new Date());
  const items: ReminderItem[] = [];

  for (const rule of recurringRules) {
    if (!rule.active) continue;
    const diff = daysBetweenISO(todayISO, rule.nextDueDate);
    if (diff <= windowDays) {
      items.push({
        id: `rem-rec-${rule.id}`,
        kind: 'recurring',
        title: rule.title,
        amount: rule.amount,
        dueDate: rule.nextDueDate,
        daysUntil: diff,
        sourceId: rule.id,
        isIncome: rule.type === 'income',
      });
    }
  }

  for (const debt of debts) {
    const remaining = Math.max(0, debt.totalAmount - debt.paidAmount);
    if (remaining <= 0 || !debt.dueDate) continue;
    const diff = daysBetweenISO(todayISO, debt.dueDate);
    if (diff <= windowDays) {
      items.push({
        id: `rem-debt-${debt.id}`,
        kind: debt.kind === 'tontine' ? 'tontine' : 'debt',
        title: debt.personName,
        amount: remaining,
        dueDate: debt.dueDate,
        daysUntil: diff,
        sourceId: debt.id,
        isIncome: debt.kind === 'lent',
      });
    }
  }

  return items.sort((a, b) => a.daysUntil - b.daysUntil || b.amount - a.amount);
}
