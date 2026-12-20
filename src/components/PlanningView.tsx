import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Banknote,
  Building2,
  Calendar,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  CreditCard,
  Gauge,
  Pause,
  Pencil,
  PiggyBank,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  Smartphone,
  Target,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  BudgetProject,
  BudgetSettings,
  CategoryBudgets,
  CategoryConfig,
  CategoryId,
  CustomIconName,
  DebtKind,
  DebtRecord,
  MonthlyBudgetsMap,
  PaymentMethod,
  RecurringFrequency,
  RecurringRule,
  SavingsGoal,
  Transaction,
  TransactionType,
  WalletOpeningBalances,
  WalletTransfer,
} from '../types';
import {
  PAYMENT_METHODS,
  TRANSLATIONS,
  formatDateLocalized,
  formatFCFA,
  formatMonthLabel,
  getAllCategories,
  getCategoryLabel,
  getFrequencyLabel,
  getPaymentMethodLabel,
  toISODate,
} from '../i18n';
import { computeWalletBalances, shiftYearMonth } from '../utils/storage';
import {
  DEFAULT_ROLLOVER_SETTINGS,
  PaceStatus,
  RolloverSettings,
  computeMonthBudgetIntelligence,
} from '../utils/budgetIntelligence';
import {
  CUSTOM_COLOR_OPTIONS,
  CUSTOM_ICON_OPTIONS,
  CategoryIcon,
  IconByName,
} from './CategoryIcon';
import { ProjectsSection } from './ProjectsSection';
import { GroupSplitSection } from './GroupSplitSection';
import { LoanCalculatorSection } from './LoanCalculatorSection';

export type PlanningSubTab =
  | 'wallets'
  | 'budgets'
  | 'goals'
  | 'recurring'
  | 'debts'
  | 'loan'
  | 'projects'
  | 'split';

type PlanningGroupId = 'daily' | 'goals_projects' | 'credit_sharing';

function getGroupForSubTab(tab: PlanningSubTab): PlanningGroupId {
  if (tab === 'wallets' || tab === 'budgets' || tab === 'recurring') return 'daily';
  if (tab === 'goals' || tab === 'projects') return 'goals_projects';
  return 'credit_sharing';
}

function getPaceBadgeText(status: PaceStatus, lang: 'fr' | 'en'): string {
  if (lang === 'fr') {
    switch (status) {
      case 'over':
        return 'Plafond dépassé';
      case 'fast':
        return 'Rythme trop rapide';
      case 'caution':
        return 'Proche du seuil';
      case 'on_track':
        return 'Rythme maîtrisé';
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

interface PlanningViewProps {
  transactions: Transaction[];
  settings: BudgetSettings;
  categoryBudgets: CategoryBudgets;
  monthlyBudgets: MonthlyBudgetsMap;
  rolloverSettings?: RolloverSettings;
  savingsGoals: SavingsGoal[];
  recurringRules: RecurringRule[];
  walletTransfers: WalletTransfer[];
  debts: DebtRecord[];
  projects: BudgetProject[];
  customCategories: CategoryConfig[];
  initialSubTab?: PlanningSubTab;
  onUpdateMonthlyCategoryBudget: (ym: string, categoryId: CategoryId, limit: number) => void;
  onUpdateMonthlyGlobalLimit: (ym: string, limit: number) => void;
  onCopyPreviousMonthBudget: (targetYM: string) => void;
  onUpdateRolloverSettings?: (patch: Partial<RolloverSettings>) => void;
  onApplyRolloverToMonth?: (targetYM: string) => void;
  onSaveGoal: (goal: Omit<SavingsGoal, 'id' | 'createdAt'>, existingId?: string) => void;
  onAdjustGoalAmount: (goalId: string, delta: number) => void;
  onDeleteGoal: (goalId: string) => void;
  onSaveRecurring: (rule: Omit<RecurringRule, 'id' | 'createdAt'>, existingId?: string) => void;
  onToggleRecurring: (ruleId: string) => void;
  onDeleteRecurring: (ruleId: string) => void;
  onApplyRecurringRule: (ruleId: string) => void;
  onApplyAllDueRecurring: () => void;
  onToggleAutoApplyRecurring: (enabled: boolean) => void;
  onAddTransfer: (transfer: Omit<WalletTransfer, 'id' | 'createdAt'>) => void;
  onDeleteTransfer: (transferId: string) => void;
  onUpdateOpeningBalance: (wallet: PaymentMethod, amount: number) => void;
  onSaveDebt: (debt: Omit<DebtRecord, 'id' | 'createdAt'>, existingId?: string) => void;
  onRecordDebtPayment: (debtId: string, amount: number, createTransaction: boolean) => void;
  onDeleteDebt: (debtId: string) => void;
  onSaveProject: (project: Omit<BudgetProject, 'id' | 'createdAt'>, existingId?: string) => void;
  onDeleteProject: (projectId: string) => void;
  onAddTransactionForProject: (projectId: string) => void;
  onEditTransaction: (tx: Transaction) => void;
  onCreateDebtsFromSplit: (
    debts: Omit<DebtRecord, 'id' | 'createdAt'>[],
    expenseTx?: Omit<Transaction, 'id' | 'createdAt'>
  ) => void;
  onNotify: (message: string) => void;
}

function WalletIcon({ method, className = 'w-5 h-5' }: { method: PaymentMethod; className?: string }) {
  switch (method) {
    case 'mobile_money':
      return <Smartphone className={className} />;
    case 'cash':
      return <Banknote className={className} />;
    case 'card':
      return <CreditCard className={className} />;
    case 'transfer':
    default:
      return <Building2 className={className} />;
  }
}

export function PlanningView({
  transactions,
  settings,
  categoryBudgets,
  monthlyBudgets,
  rolloverSettings = DEFAULT_ROLLOVER_SETTINGS,
  savingsGoals,
  recurringRules,
  walletTransfers,
  debts,
  projects,
  customCategories,
  initialSubTab = 'wallets',
  onUpdateMonthlyCategoryBudget,
  onUpdateMonthlyGlobalLimit,
  onCopyPreviousMonthBudget,
  onUpdateRolloverSettings,
  onApplyRolloverToMonth,
  onSaveGoal,
  onAdjustGoalAmount,
  onDeleteGoal,
  onSaveRecurring,
  onToggleRecurring,
  onDeleteRecurring,
  onApplyRecurringRule,
  onApplyAllDueRecurring,
  onToggleAutoApplyRecurring,
  onAddTransfer,
  onDeleteTransfer,
  onUpdateOpeningBalance,
  onSaveDebt,
  onRecordDebtPayment,
  onDeleteDebt,
  onSaveProject,
  onDeleteProject,
  onAddTransactionForProject,
  onEditTransaction,
  onCreateDebtsFromSplit,
  onNotify,
}: PlanningViewProps) {
  const lang = settings.language;
  const masked = settings.privacyMode;
  const t = TRANSLATIONS[lang];

  const [subTab, setSubTab] = useState<PlanningSubTab>(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  // Wallets & Transfers state
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [fromWallet, setFromWallet] = useState<PaymentMethod>('transfer');
  const [toWallet, setToWallet] = useState<PaymentMethod>('mobile_money');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferDate, setTransferDate] = useState(toISODate(new Date()));
  const [transferNote, setTransferNote] = useState('');
  const [transferError, setTransferError] = useState<string | null>(null);
  const [editingWalletOpening, setEditingWalletOpening] = useState<PaymentMethod | null>(null);
  const [openingInput, setOpeningInput] = useState('');

  // Category Budgets inline edit state
  const [editingBudgetCat, setEditingBudgetCat] = useState<string | null>(null);
  const [budgetLimitInput, setBudgetLimitInput] = useState('');

  // Savings Goals state
  const [goalFormOpen, setGoalFormOpen] = useState(false);
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [goalName, setGoalName] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalCurrent, setGoalCurrent] = useState('');
  const [goalDeadline, setGoalDeadline] = useState('');
  const [goalColor, setGoalColor] = useState(CUSTOM_COLOR_OPTIONS[0]);
  const [goalIcon, setGoalIcon] = useState<CustomIconName>('piggy');
  const [activeGoalDepositId, setActiveGoalDepositId] = useState<string | null>(null);
  const [goalDeltaInput, setGoalDeltaInput] = useState('');

  // Recurring Rules state
  const [recFormOpen, setRecFormOpen] = useState(false);
  const [editingRecId, setEditingRecId] = useState<string | null>(null);
  const [recType, setRecType] = useState<TransactionType>('expense');
  const [recTitle, setRecTitle] = useState('');
  const [recAmount, setRecAmount] = useState('');
  const [recCategory, setRecCategory] = useState<CategoryId>('housing');
  const [recWallet, setRecWallet] = useState<PaymentMethod>('mobile_money');
  const [recFrequency, setRecFrequency] = useState<RecurringFrequency>('monthly');
  const [recNextDate, setRecNextDate] = useState(toISODate(new Date()));
  const [recNote, setRecNote] = useState('');

  // Debts & Tontines state
  const [debtFormOpen, setDebtFormOpen] = useState(false);
  const [editingDebtId, setEditingDebtId] = useState<string | null>(null);
  const [debtKind, setDebtKind] = useState<DebtKind>('lent');
  const [debtName, setDebtName] = useState('');
  const [debtTotal, setDebtTotal] = useState('');
  const [debtPaid, setDebtPaid] = useState('');
  const [debtDueDate, setDebtDueDate] = useState('');
  const [debtWallet, setDebtWallet] = useState<PaymentMethod>('mobile_money');
  const [debtNote, setDebtNote] = useState('');
  const [activeDebtPayId, setActiveDebtPayId] = useState<string | null>(null);
  const [debtPayInput, setDebtPayInput] = useState('');
  const [debtCreateTx, setDebtCreateTx] = useState(true);

  const allCategories = useMemo(() => getAllCategories(customCategories), [customCategories]);
  const expenseCategories = useMemo(
    () => allCategories.filter((c) => c.type === 'expense'),
    [allCategories]
  );
  const recCategories = useMemo(
    () => allCategories.filter((c) => c.type === recType),
    [allCategories, recType]
  );

  // Current month reference
  const now = new Date();
  const currentYearMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const todayStr = toISODate(now);

  // Per-month Budgets selector & inline edit state
  const [selectedBudgetMonth, setSelectedBudgetMonth] = useState<string>(currentYearMonth);
  const [editingGlobalLimit, setEditingGlobalLimit] = useState(false);
  const [globalLimitInput, setGlobalLimitInput] = useState('');

  const budgetMonthOptions = useMemo(() => {
    const set = new Set<string>();
    for (let offset = -12; offset <= 3; offset++) {
      set.add(shiftYearMonth(currentYearMonth, offset));
    }
    Object.keys(monthlyBudgets).forEach((ym) => set.add(ym));
    transactions.forEach((tx) => {
      if (tx.date.length >= 7) set.add(tx.date.slice(0, 7));
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [currentYearMonth, monthlyBudgets, transactions]);

  const selectedMonthExpenseByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.type === 'expense' && tx.date.startsWith(selectedBudgetMonth)) {
        map.set(tx.category, (map.get(tx.category) ?? 0) + tx.amount);
      }
    }
    return map;
  }, [transactions, selectedBudgetMonth]);

  const selectedMonthTotalExpense = useMemo(() => {
    let sum = 0;
    selectedMonthExpenseByCategory.forEach((v) => {
      sum += v;
    });
    return sum;
  }, [selectedMonthExpenseByCategory]);

  const selectedMonthRecord = useMemo(() => {
    const rec = monthlyBudgets[selectedBudgetMonth];
    if (rec) return rec;
    if (selectedBudgetMonth === currentYearMonth) {
      return {
        monthlyLimit: settings.monthlyExpenseLimit,
        categories: categoryBudgets,
      };
    }
    return { monthlyLimit: 0, categories: {} as CategoryBudgets };
  }, [
    monthlyBudgets,
    selectedBudgetMonth,
    currentYearMonth,
    settings.monthlyExpenseLimit,
    categoryBudgets,
  ]);

  const prevBudgetMonth = shiftYearMonth(selectedBudgetMonth, -1);
  const hasPreviousMonthBudget = useMemo(() => {
    const direct = monthlyBudgets[prevBudgetMonth];
    if (direct && (direct.monthlyLimit > 0 || Object.keys(direct.categories).length > 0)) {
      return true;
    }
    return Object.keys(monthlyBudgets).some(
      (ym) =>
        ym < selectedBudgetMonth &&
        (monthlyBudgets[ym].monthlyLimit > 0 ||
          Object.keys(monthlyBudgets[ym].categories).length > 0)
    );
  }, [monthlyBudgets, prevBudgetMonth, selectedBudgetMonth]);

  const totalCategoryBudgetsSum = useMemo(
    () =>
      Object.values(selectedMonthRecord.categories).reduce(
        (sum, val) => sum + (val && val > 0 ? val : 0),
        0
      ),
    [selectedMonthRecord]
  );

  const selectedMonthIntel = useMemo(
    () =>
      computeMonthBudgetIntelligence({
        targetYM: selectedBudgetMonth,
        monthlyBudgets,
        fallbackCurrentGlobalLimit: settings.monthlyExpenseLimit,
        fallbackCurrentCategoryBudgets: categoryBudgets,
        transactions,
        rolloverSettings,
        referenceDate: now,
      }),
    [
      selectedBudgetMonth,
      monthlyBudgets,
      settings.monthlyExpenseLimit,
      categoryBudgets,
      transactions,
      rolloverSettings,
      todayStr,
    ]
  );

  const walletBalances = useMemo(
    () => computeWalletBalances(transactions, walletTransfers, settings.walletOpeningBalances),
    [transactions, walletTransfers, settings.walletOpeningBalances]
  );

  const dueRecurringCount = useMemo(
    () => recurringRules.filter((r) => r.active && r.nextDueDate <= todayStr).length,
    [recurringRules, todayStr]
  );

  const handleTransferSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(transferAmount.replace(/\D/g, '')) || 0;
    if (fromWallet === toWallet) {
      setTransferError(t.transferSameError);
      return;
    }
    if (amount <= 0) {
      setTransferError(t.amountError);
      return;
    }
    onAddTransfer({
      fromWallet,
      toWallet,
      amount,
      date: transferDate || todayStr,
      note: transferNote.trim() || undefined,
    });
    setTransferAmount('');
    setTransferNote('');
    setTransferError(null);
    setTransferModalOpen(false);
  };

  const resetGoalForm = () => {
    setEditingGoalId(null);
    setGoalName('');
    setGoalTarget('');
    setGoalCurrent('');
    setGoalDeadline('');
    setGoalColor(CUSTOM_COLOR_OPTIONS[0]);
    setGoalIcon('piggy');
    setGoalFormOpen(false);
  };

  const startEditGoal = (goal: SavingsGoal) => {
    setEditingGoalId(goal.id);
    setGoalName(goal.name);
    setGoalTarget(String(goal.targetAmount));
    setGoalCurrent(String(goal.currentAmount));
    setGoalDeadline(goal.deadline || '');
    setGoalColor(goal.color);
    setGoalIcon(goal.icon);
    setGoalFormOpen(true);
  };

  const handleGoalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const targetAmount = Number(goalTarget.replace(/\D/g, '')) || 0;
    const currentAmount = Number(goalCurrent.replace(/\D/g, '')) || 0;
    if (!goalName.trim() || targetAmount <= 0) return;
    onSaveGoal(
      {
        name: goalName.trim(),
        targetAmount,
        currentAmount: Math.min(currentAmount, targetAmount * 10),
        deadline: goalDeadline || undefined,
        color: goalColor,
        icon: goalIcon,
      },
      editingGoalId ?? undefined
    );
    resetGoalForm();
  };

  const resetRecForm = () => {
    setEditingRecId(null);
    setRecType('expense');
    setRecTitle('');
    setRecAmount('');
    setRecCategory('housing');
    setRecWallet('mobile_money');
    setRecFrequency('monthly');
    setRecNextDate(todayStr);
    setRecNote('');
    setRecFormOpen(false);
  };

  const startEditRec = (rule: RecurringRule) => {
    setEditingRecId(rule.id);
    setRecType(rule.type);
    setRecTitle(rule.title);
    setRecAmount(String(rule.amount));
    setRecCategory(rule.category);
    setRecWallet(rule.paymentMethod);
    setRecFrequency(rule.frequency);
    setRecNextDate(rule.nextDueDate);
    setRecNote(rule.note || '');
    setRecFormOpen(true);
  };

  const handleRecSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(recAmount.replace(/\D/g, '')) || 0;
    if (!recTitle.trim() || amount <= 0) return;
    const existingRule = editingRecId
      ? recurringRules.find((r) => r.id === editingRecId)
      : undefined;
    onSaveRecurring(
      {
        type: recType,
        title: recTitle.trim(),
        amount,
        category: recCategory,
        paymentMethod: recWallet,
        frequency: recFrequency,
        nextDueDate: recNextDate || todayStr,
        active: existingRule ? existingRule.active : true,
        lastAppliedDate: existingRule?.lastAppliedDate,
        note: recNote.trim() || undefined,
      },
      editingRecId ?? undefined
    );
    resetRecForm();
  };

  const resetDebtForm = () => {
    setEditingDebtId(null);
    setDebtKind('lent');
    setDebtName('');
    setDebtTotal('');
    setDebtPaid('');
    setDebtDueDate('');
    setDebtWallet('mobile_money');
    setDebtNote('');
    setDebtFormOpen(false);
  };

  const startEditDebt = (d: DebtRecord) => {
    setEditingDebtId(d.id);
    setDebtKind(d.kind);
    setDebtName(d.personName);
    setDebtTotal(String(d.totalAmount));
    setDebtPaid(String(d.paidAmount));
    setDebtDueDate(d.dueDate || '');
    setDebtWallet(d.paymentMethod);
    setDebtNote(d.note || '');
    setDebtFormOpen(true);
  };

  const handleDebtSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const totalAmount = Number(debtTotal.replace(/\D/g, '')) || 0;
    const paidAmount = Number(debtPaid.replace(/\D/g, '')) || 0;
    if (!debtName.trim() || totalAmount <= 0) return;
    onSaveDebt(
      {
        kind: debtKind,
        personName: debtName.trim(),
        totalAmount,
        paidAmount: Math.min(paidAmount, totalAmount),
        dueDate: debtDueDate || undefined,
        paymentMethod: debtWallet,
        note: debtNote.trim() || undefined,
      },
      editingDebtId ?? undefined
    );
    resetDebtForm();
  };

  const activeDebtsCount = useMemo(
    () => debts.filter((d) => d.paidAmount < d.totalAmount).length,
    [debts]
  );

  const planningGroups: {
    id: PlanningGroupId;
    label: string;
    badge?: number;
    tabs: { id: PlanningSubTab; label: string; count?: number }[];
  }[] = [
    {
      id: 'daily',
      label: lang === 'fr' ? 'Quotidien' : 'Daily',
      badge: dueRecurringCount > 0 ? dueRecurringCount : undefined,
      tabs: [
        { id: 'wallets', label: t.tabWallets },
        { id: 'budgets', label: t.tabCategoryBudgets },
        {
          id: 'recurring',
          label: t.tabRecurring,
          count: dueRecurringCount > 0 ? dueRecurringCount : undefined,
        },
      ],
    },
    {
      id: 'goals_projects',
      label: lang === 'fr' ? 'Objectifs & Projets' : 'Goals & Projects',
      badge:
        savingsGoals.length + projects.length > 0
          ? savingsGoals.length + projects.length
          : undefined,
      tabs: [
        {
          id: 'goals',
          label: t.tabSavingsGoals,
          count: savingsGoals.length > 0 ? savingsGoals.length : undefined,
        },
        {
          id: 'projects',
          label: lang === 'fr' ? 'Projets' : 'Projects',
          count: projects.length > 0 ? projects.length : undefined,
        },
      ],
    },
    {
      id: 'credit_sharing',
      label: lang === 'fr' ? 'Crédit & Partage' : 'Credit & Split',
      badge: activeDebtsCount > 0 ? activeDebtsCount : undefined,
      tabs: [
        {
          id: 'debts',
          label: lang === 'fr' ? 'Dettes & Tontine' : 'Debts & Tontine',
          count: activeDebtsCount > 0 ? activeDebtsCount : undefined,
        },
        {
          id: 'loan',
          label: lang === 'fr' ? 'Calculateur crédit' : 'Loan calculator',
        },
        {
          id: 'split',
          label: lang === 'fr' ? 'Partage de frais' : 'Group split',
        },
      ],
    },
  ];

  const activeGroupId = getGroupForSubTab(subTab);
  const activeGroup =
    planningGroups.find((g) => g.id === activeGroupId) ?? planningGroups[0];

  return (
    <div className="space-y-6">
      {/* Header + 2-Tier Grouped Navigation (3 Clean Domain Groups -> 2-3 Tools) */}
      <div className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
              {t.planningTitle}
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.planningSubtitle}</p>
          </div>

          {/* Tier 1: 3 Primary Domain Groups */}
          <div className="flex items-center gap-1 p-1 bg-slate-200/75 dark:bg-slate-800/80 rounded-xl overflow-x-auto no-scrollbar max-w-full">
            {planningGroups.map((group) => {
              const isGroupActive = group.id === activeGroupId;
              return (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => {
                    if (!isGroupActive) {
                      setSubTab(group.tabs[0].id);
                    }
                  }}
                  className={`min-h-[40px] px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                    isGroupActive
                      ? 'bg-[#0F3D91] text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span>{group.label}</span>
                  {typeof group.badge === 'number' && group.badge > 0 && (
                    <span
                      className={`text-[11px] font-mono tabular-nums ${
                        isGroupActive ? 'text-blue-200' : 'text-orange-600 dark:text-orange-400'
                      }`}
                    >
                      ({group.badge})
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Tier 2: Clean Underline Sub-Tabs for the Active Group (2-3 items max) */}
        <div className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800 overflow-x-auto no-scrollbar">
          {activeGroup.tabs.map((item) => {
            const active = subTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSubTab(item.id)}
                className={`relative min-h-[42px] px-4 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                  active
                    ? 'text-[#0F3D91] dark:text-blue-400'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <span>{item.label}</span>
                {typeof item.count === 'number' && item.count > 0 && (
                  <span
                    className={`text-[11px] font-mono tabular-nums ${
                      active
                        ? 'text-[#0F3D91] dark:text-blue-400'
                        : 'text-orange-600 dark:text-orange-400'
                    }`}
                  >
                    ({item.count})
                  </span>
                )}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-2 right-2 bottom-0 h-0.5 rounded-full bg-[#0F3D91] dark:bg-blue-400"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* SECTION 1: WALLETS & TRANSFERS */}
      {subTab === 'wallets' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {t.walletsTitle}
            </h2>
            <button
              type="button"
              onClick={() => {
                setTransferError(null);
                setTransferModalOpen(true);
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <ArrowLeftRight className="w-4 h-4" />
              <span>{t.transferBtn}</span>
            </button>
          </div>

          {/* 4 Responsive Wallet Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {PAYMENT_METHODS.map((pm) => {
              const balance = walletBalances[pm.id];
              const opening = settings.walletOpeningBalances[pm.id as keyof WalletOpeningBalances] || 0;
              const isEditing = editingWalletOpening === pm.id;

              return (
                <div
                  key={pm.id}
                  className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span
                      className="w-11 h-11 rounded-xl flex items-center justify-center text-white shrink-0"
                      style={{ backgroundColor: pm.color }}
                    >
                      <WalletIcon method={pm.id} className="w-5 h-5" />
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (isEditing) {
                          setEditingWalletOpening(null);
                        } else {
                          setEditingWalletOpening(pm.id);
                          setOpeningInput(opening > 0 ? String(opening) : '');
                        }
                      }}
                      className="text-xs font-semibold text-[#1D4ED8] dark:text-blue-400 hover:underline whitespace-nowrap"
                    >
                      {t.openingBalanceLabel}
                    </button>
                  </div>

                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {lang === 'fr' ? pm.labelFr : pm.labelEn}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {lang === 'fr' ? pm.hintFr : pm.hintEn}
                    </p>
                    <p
                      className={`mt-3 text-xl font-extrabold font-mono tabular-nums ${
                        balance < 0
                          ? 'text-orange-600 dark:text-orange-400'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {formatFCFA(balance, lang, undefined, masked)}
                    </p>
                  </div>

                  {isEditing && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const val = Number(openingInput.replace(/\D/g, '')) || 0;
                        onUpdateOpeningBalance(pm.id, val);
                        setEditingWalletOpening(null);
                      }}
                      className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2"
                    >
                      <input
                        type="text"
                        inputMode="numeric"
                        value={openingInput}
                        onChange={(e) => setOpeningInput(e.target.value.replace(/\D/g, '').slice(0, 10))}
                        placeholder="0 FCFA"
                        className="flex-1 min-w-0 h-10 px-3 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                      />
                      <button
                        type="submit"
                        aria-label={t.saveBtn}
                        className="min-h-[40px] min-w-[40px] rounded-lg bg-[#0F3D91] text-white flex items-center justify-center shrink-0"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                    </form>
                  )}
                </div>
              );
            })}
          </div>

          {/* Transfer Modal */}
          {transferModalOpen && (
            <div
              className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs sm:p-4 animate-fade-in"
              role="dialog"
              aria-modal="true"
              onClick={() => setTransferModalOpen(false)}
            >
              <div
                className="w-full sm:max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-2xl animate-sheet-in"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                    {t.transferModalTitle}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setTransferModalOpen(false)}
                    className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <form onSubmit={handleTransferSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                        {t.fromWalletLabel}
                      </label>
                      <select
                        value={fromWallet}
                        onChange={(e) => {
                          setFromWallet(e.target.value as PaymentMethod);
                          setTransferError(null);
                        }}
                        className="w-full h-11 px-3 text-sm font-medium bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl"
                      >
                        {PAYMENT_METHODS.map((pm) => (
                          <option key={pm.id} value={pm.id}>
                            {lang === 'fr' ? pm.labelFr : pm.labelEn}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                        {t.toWalletLabel}
                      </label>
                      <select
                        value={toWallet}
                        onChange={(e) => {
                          setToWallet(e.target.value as PaymentMethod);
                          setTransferError(null);
                        }}
                        className="w-full h-11 px-3 text-sm font-medium bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl"
                      >
                        {PAYMENT_METHODS.map((pm) => (
                          <option key={pm.id} value={pm.id}>
                            {lang === 'fr' ? pm.labelFr : pm.labelEn}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                        {t.amountLabel}
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={transferAmount}
                        onChange={(e) => {
                          setTransferAmount(e.target.value.replace(/\D/g, '').slice(0, 10));
                          setTransferError(null);
                        }}
                        placeholder="25000"
                        className="w-full h-11 px-3.5 text-sm font-bold font-mono tabular-nums bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                        {t.dateLabel}
                      </label>
                      <input
                        type="date"
                        value={transferDate}
                        onChange={(e) => setTransferDate(e.target.value)}
                        className="w-full h-11 px-3 text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                      {t.noteLabel}
                    </label>
                    <input
                      type="text"
                      maxLength={100}
                      value={transferNote}
                      onChange={(e) => setTransferNote(e.target.value)}
                      placeholder={lang === 'fr' ? 'Ex: Retrait espèces, Dépôt Wave...' : 'e.g. Cash withdrawal...'}
                      className="w-full h-11 px-3.5 text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl"
                    />
                  </div>

                  {transferError && (
                    <p className="text-xs font-semibold text-orange-600 dark:text-orange-400">
                      {transferError}
                    </p>
                  )}

                  <div className="pt-2 flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setTransferModalOpen(false)}
                      className="min-h-[46px] px-4 text-sm font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-xl"
                    >
                      {t.cancelBtn}
                    </button>
                    <button
                      type="submit"
                      className="flex-1 min-h-[46px] px-5 text-sm font-bold text-white bg-[#0F3D91] hover:bg-[#1D4ED8] rounded-xl transition-colors"
                    >
                      {t.saveBtn}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Internal Transfers History */}
          <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
            <div className="px-5 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {t.transferHistoryTitle}
              </h3>
            </div>
            {walletTransfers.length === 0 ? (
              <p className="px-6 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                {t.noTransfersYet}
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {walletTransfers.slice(0, 12).map((tr) => (
                  <li
                    key={tr.id}
                    className="px-5 sm:px-6 py-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#0F3D91] dark:text-blue-300 flex items-center justify-center shrink-0">
                        <ArrowLeftRight className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {getPaymentMethodLabel(tr.fromWallet, lang)} →{' '}
                          {getPaymentMethodLabel(tr.toWallet, lang)}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {formatDateLocalized(tr.date, lang)}
                          {tr.note ? ` · ${tr.note}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {formatFCFA(tr.amount, lang, undefined, masked)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteTransfer(tr.id)}
                        aria-label={t.deleteBtn}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-orange-600 hover:bg-orange-50 dark:hover:bg-orange-950/40"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* SECTION 2: PER-MONTH BUDGETS (GLOBAL + CATEGORIES) */}
      {subTab === 'budgets' && (
        <div className="space-y-4">
          {/* Header + Month Selector + Copy Previous Month */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#0F3D91] dark:text-blue-400 shrink-0" />
                  <span>{t.categoryBudgetsTitle}</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {lang === 'fr'
                    ? 'Définissez un budget indépendant pour chaque mois sans jamais modifier les mois passés.'
                    : 'Set an independent budget for each month without ever overwriting past months.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 p-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedBudgetMonth((m) => shiftYearMonth(m, -1));
                      setEditingBudgetCat(null);
                      setEditingGlobalLimit(false);
                    }}
                    aria-label={lang === 'fr' ? 'Mois précédent' : 'Previous month'}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  <select
                    aria-label={lang === 'fr' ? 'Mois du budget' : 'Budget month'}
                    value={selectedBudgetMonth}
                    onChange={(e) => {
                      setSelectedBudgetMonth(e.target.value);
                      setEditingBudgetCat(null);
                      setEditingGlobalLimit(false);
                    }}
                    className="min-h-[38px] bg-transparent px-2 text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 focus:outline-none cursor-pointer"
                  >
                    {budgetMonthOptions.map((ym) => (
                      <option
                        key={ym}
                        value={ym}
                        className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                      >
                        {formatMonthLabel(ym, lang)}
                        {ym === currentYearMonth
                          ? lang === 'fr'
                            ? ' (Actuel)'
                            : ' (Current)'
                          : ''}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedBudgetMonth((m) => shiftYearMonth(m, 1));
                      setEditingBudgetCat(null);
                      setEditingGlobalLimit(false);
                    }}
                    aria-label={lang === 'fr' ? 'Mois suivant' : 'Next month'}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {selectedBudgetMonth !== currentYearMonth && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedBudgetMonth(currentYearMonth);
                      setEditingBudgetCat(null);
                      setEditingGlobalLimit(false);
                    }}
                    className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#1D4ED8] hover:text-[#0F3D91] dark:hover:text-blue-400 transition-colors whitespace-nowrap"
                  >
                    {lang === 'fr' ? 'Mois actuel' : 'This month'}
                  </button>
                )}

                <button
                  type="button"
                  disabled={!hasPreviousMonthBudget}
                  onClick={() => onCopyPreviousMonthBudget(selectedBudgetMonth)}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#0F3D91] hover:bg-[#1D4ED8] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'fr'
                      ? 'Reconduire le mois précédent'
                      : 'Copy previous month'}
                  </span>
                </button>
              </div>
            </div>

            {selectedBudgetMonth !== currentYearMonth && (
              <p className="text-xs text-slate-600 dark:text-slate-300 pt-2 border-t border-slate-100 dark:border-slate-800">
                {selectedBudgetMonth < currentYearMonth
                  ? lang === 'fr'
                    ? `Archive de ${formatMonthLabel(selectedBudgetMonth, lang)} — vos données et plafonds de ce mois sont conservés séparément.`
                    : `${formatMonthLabel(selectedBudgetMonth, lang)} archive — this month’s spending and limits are stored independently.`
                  : lang === 'fr'
                    ? `Préparation du budget de ${formatMonthLabel(selectedBudgetMonth, lang)} — vos mois passés restent intacts.`
                    : `Planning ${formatMonthLabel(selectedBudgetMonth, lang)} — all previous months remain untouched.`}
              </p>
            )}

            {/* Smart Budget Rollover Control Bar */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rolloverSettings.enabled}
                    onChange={(e) => onUpdateRolloverSettings?.({ enabled: e.target.checked })}
                    className="w-4 h-4 rounded accent-[#0F3D91]"
                  />
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5">
                    <RefreshCw className="w-3.5 h-3.5 text-[#0F3D91] dark:text-blue-400" />
                    <span>
                      {lang === 'fr'
                        ? 'Report automatique du reste du mois précédent'
                        : 'Auto-rollover unused budget from last month'}
                    </span>
                  </span>
                </label>

                {rolloverSettings.enabled && (
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={rolloverSettings.includeDeficit}
                      onChange={(e) =>
                        onUpdateRolloverSettings?.({ includeDeficit: e.target.checked })
                      }
                      className="w-3.5 h-3.5 rounded accent-orange-600"
                    />
                    <span className="text-xs text-slate-600 dark:text-slate-400">
                      {lang === 'fr'
                        ? 'Inclure aussi les dépassements'
                        : 'Carry overspending too'}
                    </span>
                  </label>
                )}
              </div>

              {selectedMonthIntel.hasPreviousMonthData &&
                (selectedMonthIntel.global.availableRollover !== 0 ||
                  selectedMonthIntel.totalAvailableCategoryRollover !== 0) && (
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                      {lang === 'fr'
                        ? `Report ${formatMonthLabel(selectedMonthIntel.prevYM, lang)} : `
                        : `${formatMonthLabel(selectedMonthIntel.prevYM, lang)} rollover: `}
                      <strong
                        className={
                          selectedMonthIntel.global.availableRollover >= 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-orange-600 dark:text-orange-400'
                        }
                      >
                        {selectedMonthIntel.global.availableRollover >= 0 ? '+' : '-'}
                        {formatFCFA(
                          Math.abs(
                            selectedMonthIntel.global.availableRollover !== 0
                              ? selectedMonthIntel.global.availableRollover
                              : selectedMonthIntel.totalAvailableCategoryRollover
                          ),
                          lang,
                          undefined,
                          masked
                        )}
                      </strong>
                    </span>
                    {onApplyRolloverToMonth && (
                      <button
                        type="button"
                        onClick={() => onApplyRolloverToMonth(selectedBudgetMonth)}
                        className="min-h-[34px] px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#1D4ED8] text-xs font-semibold text-[#0F3D91] dark:text-blue-400 transition-colors whitespace-nowrap"
                      >
                        {lang === 'fr' ? 'Intégrer aux plafonds' : 'Lock into limits'}
                      </button>
                    )}
                  </div>
                )}
            </div>

            {/* Editable Monthly Global Spending Limit + Smart Pace Card */}
            {(() => {
              const g = selectedMonthIntel.global;
              const baseGlobalLimit = selectedMonthRecord.monthlyLimit ?? 0;

              return (
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        {lang === 'fr'
                          ? `Plafond global · ${formatMonthLabel(selectedBudgetMonth, lang)}`
                          : `Global limit · ${formatMonthLabel(selectedBudgetMonth, lang)}`}
                        {selectedMonthIntel.isCurrentMonth && (
                          <span className="ml-2 font-mono tabular-nums text-slate-400 dark:text-slate-500">
                            ·{' '}
                            {lang === 'fr'
                              ? `Jour ${selectedMonthIntel.dayOfMonth}/${selectedMonthIntel.daysInMonth}`
                              : `Day ${selectedMonthIntel.dayOfMonth}/${selectedMonthIntel.daysInMonth}`}
                          </span>
                        )}
                      </p>
                      <p className="mt-1 text-base sm:text-lg font-extrabold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {formatFCFA(g.spent, lang, undefined, masked)}
                        {g.effectiveLimit > 0 && (
                          <span className="text-xs sm:text-sm font-semibold text-slate-500 dark:text-slate-400">
                            {' '}
                            / {formatFCFA(g.effectiveLimit, lang, undefined, masked)}
                          </span>
                        )}
                      </p>
                      {g.rolloverDelta !== 0 && (
                        <p className="mt-0.5 text-[11px] font-mono tabular-nums text-[#0F3D91] dark:text-blue-400">
                          {lang === 'fr' ? 'Base :' : 'Base:'}{' '}
                          {formatFCFA(baseGlobalLimit, lang, undefined, masked)}
                          <span aria-hidden="true" className="mx-1.5">
                            ·
                          </span>
                          {lang === 'fr' ? 'Report :' : 'Rollover:'}{' '}
                          {g.rolloverDelta > 0 ? '+' : '-'}
                          {formatFCFA(Math.abs(g.rolloverDelta), lang, undefined, masked)}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (editingGlobalLimit) {
                          setEditingGlobalLimit(false);
                        } else {
                          setEditingGlobalLimit(true);
                          setGlobalLimitInput(baseGlobalLimit > 0 ? String(baseGlobalLimit) : '');
                        }
                      }}
                      className="min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#1D4ED8] hover:text-[#0F3D91] dark:hover:text-blue-400 transition-colors whitespace-nowrap"
                    >
                      {baseGlobalLimit > 0
                        ? t.editLimit
                        : lang === 'fr'
                          ? 'Définir le plafond'
                          : 'Set global limit'}
                    </button>
                  </div>

                  {g.effectiveLimit > 0 ? (
                    <div className="space-y-2.5">
                      <div className="relative h-2.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-700">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            g.status === 'over'
                              ? 'bg-orange-600'
                              : g.status === 'fast' || g.status === 'caution'
                                ? 'bg-amber-500'
                                : 'bg-[#0F3D91] dark:bg-blue-500'
                          }`}
                          style={{ width: `${g.clampedPct}%` }}
                        />
                        {selectedMonthIntel.isCurrentMonth && (
                          <span
                            aria-hidden="true"
                            title={
                              lang === 'fr'
                                ? `Repère du jour (${selectedMonthIntel.monthProgressPct}% du mois)`
                                : `Today marker (${selectedMonthIntel.monthProgressPct}% of month)`
                            }
                            className="absolute -top-1 bottom-[-4px] w-0.5 bg-slate-900 dark:bg-white rounded-full"
                            style={{ left: `${selectedMonthIntel.monthProgressPct}%` }}
                          />
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span
                          className={`font-semibold inline-flex items-center gap-1.5 ${
                            g.status === 'over'
                              ? 'text-orange-600 dark:text-orange-400'
                              : g.status === 'fast' || g.status === 'caution'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          <Gauge className="w-3.5 h-3.5 shrink-0" />
                          <span>{getPaceBadgeText(g.status, lang)}</span>
                          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                            ·
                          </span>
                          <span className="font-mono tabular-nums">
                            {g.remaining >= 0
                              ? `${lang === 'fr' ? 'Reste' : 'Remaining'} : ${formatFCFA(g.remaining, lang, undefined, masked)}`
                              : `${lang === 'fr' ? 'Dépassement' : 'Over by'} : ${formatFCFA(Math.abs(g.remaining), lang, undefined, masked)}`}
                          </span>
                        </span>
                        <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          <strong className="font-bold">{g.rawPct}%</strong>
                          {totalCategoryBudgetsSum > 0 && (
                            <span className="ml-2 text-slate-400 dark:text-slate-500">
                              · {lang === 'fr' ? 'Enveloppes' : 'Categories'}:{' '}
                              {formatFCFA(totalCategoryBudgetsSum, lang, undefined, masked)}
                            </span>
                          )}
                        </span>
                      </div>

                      {selectedMonthIntel.isCurrentMonth && (
                        <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/70 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                          <span>
                            {lang === 'fr' ? 'Cap quotidien sûr :' : 'Safe daily cap:'}{' '}
                            <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
                              {formatFCFA(g.safeDailyAllowance, lang, undefined, masked)}
                              {lang === 'fr' ? '/j' : '/d'}
                            </strong>
                          </span>
                          <span>
                            {lang === 'fr' ? 'Projection fin de mois :' : 'Month-end projection:'}{' '}
                            <strong
                              className={`font-mono tabular-nums ${
                                g.projectedMonthEnd > g.effectiveLimit
                                  ? 'text-orange-600 dark:text-orange-400'
                                  : 'text-slate-900 dark:text-white'
                              }`}
                            >
                              {formatFCFA(g.projectedMonthEnd, lang, undefined, masked)}
                            </strong>
                          </span>
                          {g.estimatedRunoutDay !== null && (
                            <span className="font-semibold text-amber-700 dark:text-amber-400">
                              {lang === 'fr'
                                ? `Épuisement estimé vers le jour ${g.estimatedRunoutDay}`
                                : `Projected runout around day ${g.estimatedRunoutDay}`}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {lang === 'fr'
                        ? 'Aucun plafond global défini pour ce mois.'
                        : 'No global spending limit set for this month.'}
                      {totalCategoryBudgetsSum > 0 && (
                        <span className="ml-2 font-mono tabular-nums">
                          · {lang === 'fr' ? 'Total des catégories' : 'Categories total'}:{' '}
                          {formatFCFA(totalCategoryBudgetsSum, lang, undefined, masked)}
                        </span>
                      )}
                    </p>
                  )}

                  {editingGlobalLimit && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const val = Number(globalLimitInput.replace(/\D/g, '')) || 0;
                        onUpdateMonthlyGlobalLimit(selectedBudgetMonth, val);
                        setEditingGlobalLimit(false);
                      }}
                      className="pt-3 border-t border-slate-200/70 dark:border-slate-700 flex items-center gap-2"
                    >
                      <input
                        type="text"
                        inputMode="numeric"
                        value={globalLimitInput}
                        onChange={(e) =>
                          setGlobalLimitInput(e.target.value.replace(/\D/g, '').slice(0, 10))
                        }
                        placeholder="Ex: 350000"
                        className="flex-1 min-w-0 h-10 px-3 text-sm font-mono tabular-nums bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                      />
                      <button
                        type="submit"
                        className="min-h-[40px] px-3.5 rounded-lg bg-[#0F3D91] text-white text-xs font-bold whitespace-nowrap"
                      >
                        {t.saveBtn}
                      </button>
                    </form>
                  )}
                </div>
              );
            })()}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {expenseCategories.map((cat) => {
              const baseLimit = selectedMonthRecord.categories[cat.id] ?? 0;
              const catIntel = selectedMonthIntel.categories[cat.id];
              const spent = catIntel?.spent ?? (selectedMonthExpenseByCategory.get(cat.id) ?? 0);
              const effectiveLimit = catIntel?.effectiveLimit ?? baseLimit;
              const rolloverDelta = catIntel?.rolloverDelta ?? 0;
              const rawPct = catIntel?.rawPct ?? (effectiveLimit > 0 ? Math.round((spent / effectiveLimit) * 100) : 0);
              const clampedPct = Math.min(100, Math.max(0, rawPct));
              const status: PaceStatus = catIntel?.status ?? (effectiveLimit > 0 ? 'on_track' : 'no_limit');
              const isEditing = editingBudgetCat === cat.id;

              return (
                <div
                  key={cat.id}
                  className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 space-y-3.5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: cat.color }}
                      >
                        <CategoryIcon
                          category={cat.id}
                          customCategories={customCategories}
                          className="w-5 h-5"
                        />
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                          {lang === 'fr' ? cat.labelFr : cat.labelEn}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          {formatFCFA(spent, lang, undefined, masked)}
                          {effectiveLimit > 0
                            ? ` / ${formatFCFA(effectiveLimit, lang, undefined, masked)}`
                            : ''}
                        </p>
                        {rolloverDelta !== 0 && (
                          <p className="text-[11px] font-mono tabular-nums text-[#0F3D91] dark:text-blue-400">
                            {lang === 'fr' ? 'Report :' : 'Rollover:'}{' '}
                            {rolloverDelta > 0 ? '+' : '-'}
                            {formatFCFA(Math.abs(rolloverDelta), lang, undefined, masked)}
                          </p>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (isEditing) {
                          setEditingBudgetCat(null);
                        } else {
                          setEditingBudgetCat(cat.id);
                          setBudgetLimitInput(baseLimit > 0 ? String(baseLimit) : '');
                        }
                      }}
                      className="min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#1D4ED8] hover:text-[#0F3D91] dark:hover:text-blue-400 transition-colors whitespace-nowrap"
                    >
                      {t.editLimit}
                    </button>
                  </div>

                  {effectiveLimit > 0 ? (
                    <div className="space-y-2">
                      <div className="relative h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            status === 'over'
                              ? 'bg-orange-600'
                              : status === 'fast' || status === 'caution'
                                ? 'bg-amber-500'
                                : 'bg-[#1D4ED8]'
                          }`}
                          style={{ width: `${clampedPct}%` }}
                        />
                        {selectedMonthIntel.isCurrentMonth && (
                          <span
                            aria-hidden="true"
                            className="absolute -top-0.5 bottom-[-2px] w-0.5 bg-slate-900/75 dark:bg-white/80 rounded-full"
                            style={{ left: `${selectedMonthIntel.monthProgressPct}%` }}
                          />
                        )}
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span
                          className={`font-semibold ${
                            status === 'over'
                              ? 'text-orange-600 dark:text-orange-400'
                              : status === 'fast' || status === 'caution'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {getPaceBadgeText(status, lang)}
                        </span>
                        <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          <strong className="font-bold text-slate-800 dark:text-slate-100">
                            {rawPct}%
                          </strong>
                          {selectedMonthIntel.isCurrentMonth && catIntel && (
                            <span className="ml-2 text-slate-400 dark:text-slate-500">
                              ·{' '}
                              {catIntel.remaining >= 0
                                ? `${formatFCFA(catIntel.safeDailyAllowance, lang, undefined, masked)}${lang === 'fr' ? '/j' : '/d'}`
                                : `-${formatFCFA(Math.abs(catIntel.remaining), lang, undefined, masked)}`}
                            </span>
                          )}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400 dark:text-slate-500">{t.noLimitSet}</p>
                  )}

                  {isEditing && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const val = Number(budgetLimitInput.replace(/\D/g, '')) || 0;
                        onUpdateMonthlyCategoryBudget(selectedBudgetMonth, cat.id, val);
                        setEditingBudgetCat(null);
                      }}
                      className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2"
                    >
                      <input
                        type="text"
                        inputMode="numeric"
                        value={budgetLimitInput}
                        onChange={(e) =>
                          setBudgetLimitInput(e.target.value.replace(/\D/g, '').slice(0, 10))
                        }
                        placeholder="Ex: 50000"
                        className="flex-1 min-w-0 h-10 px-3 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                      />
                      <button
                        type="submit"
                        className="min-h-[40px] px-3.5 rounded-lg bg-[#0F3D91] text-white text-xs font-bold whitespace-nowrap"
                      >
                        {t.saveBtn}
                      </button>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION 3: SAVINGS GOALS */}
      {subTab === 'goals' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {t.savingsGoalsTitle}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {t.savingsGoalsDesc}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (goalFormOpen && !editingGoalId) {
                  resetGoalForm();
                } else {
                  setEditingGoalId(null);
                  setGoalName('');
                  setGoalTarget('');
                  setGoalCurrent('');
                  setGoalDeadline('');
                  setGoalColor(CUSTOM_COLOR_OPTIONS[0]);
                  setGoalIcon('piggy');
                  setGoalFormOpen(true);
                }
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0F3D91] hover:bg-[#1D4ED8] text-white text-sm font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{t.addGoalBtn}</span>
            </button>
          </div>

          {goalFormOpen && (
            <form
              onSubmit={handleGoalSubmit}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {t.goalNameLabel}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={goalName}
                    onChange={(e) => setGoalName(e.target.value)}
                    placeholder={t.goalNamePlaceholder}
                    className="w-full h-11 px-3.5 text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {t.goalTargetLabel}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    value={goalTarget}
                    onChange={(e) => setGoalTarget(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="500000"
                    className="w-full h-11 px-3.5 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {t.goalCurrentLabel}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={goalCurrent}
                    onChange={(e) => setGoalCurrent(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="0"
                    className="w-full h-11 px-3.5 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {t.goalDeadlineLabel}
                  </label>
                  <input
                    type="date"
                    value={goalDeadline}
                    onChange={(e) => setGoalDeadline(e.target.value)}
                    className="w-full h-11 px-3 text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-2">
                  {CUSTOM_COLOR_OPTIONS.slice(0, 6).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setGoalColor(c)}
                      className={`w-7 h-7 rounded-full transition-transform ${
                        goalColor === c ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white scale-110' : ''
                      }`}
                      style={{ backgroundColor: c }}
                      aria-label={c}
                    />
                  ))}
                  <span className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-1" />
                  {(['piggy', 'plane', 'home', 'car', 'graduation', 'sparkles'] as CustomIconName[]).map(
                    (ic) => (
                      <button
                        key={ic}
                        type="button"
                        onClick={() => setGoalIcon(ic)}
                        className={`w-9 h-9 rounded-lg flex items-center justify-center border ${
                          goalIcon === ic
                            ? 'bg-blue-50 dark:bg-blue-950 border-[#1D4ED8] text-[#0F3D91] dark:text-blue-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-500'
                        }`}
                      >
                        <IconByName name={ic} className="w-4 h-4" />
                      </button>
                    )
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={resetGoalForm}
                    className="min-h-[42px] px-4 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-xl"
                  >
                    {t.cancelBtn}
                  </button>
                  <button
                    type="submit"
                    className="min-h-[42px] px-5 text-xs font-bold text-white bg-orange-600 hover:bg-orange-700 rounded-xl"
                  >
                    {t.saveBtn}
                  </button>
                </div>
              </div>
            </form>
          )}

          {savingsGoals.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 px-6 py-14 text-center">
              <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-[#1D4ED8] dark:text-blue-400 flex items-center justify-center mx-auto mb-3">
                <PiggyBank className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {t.noGoalsTitle}
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                {t.noGoalsDesc}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {savingsGoals.map((goal) => {
                const pct =
                  goal.targetAmount > 0
                    ? Math.min(100, Math.round((goal.currentAmount / goal.targetAmount) * 100))
                    : 0;
                const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);
                const isAdjusting = activeGoalDepositId === goal.id;

                return (
                  <div
                    key={goal.id}
                    className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-11 h-11 rounded-xl flex items-center justify-center text-white shrink-0"
                          style={{ backgroundColor: goal.color }}
                        >
                          <IconByName name={goal.icon} className="w-5 h-5" />
                        </span>
                        <div className="min-w-0">
                          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                            {goal.name}
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {pct >= 100
                              ? t.goalCompleted
                              : goal.deadline
                                ? `${t.goalDeadlineLabel.replace(' (optionnel)', '').replace(' (optional)', '')}: ${formatDateLocalized(goal.deadline, lang)}`
                                : `${formatFCFA(remaining, lang, undefined, masked)} ${lang === 'fr' ? 'restants' : 'to go'}`}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditGoal(goal)}
                          aria-label={lang === 'fr' ? 'Modifier' : 'Edit'}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-[#0F3D91] dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteGoal(goal.id)}
                          aria-label={t.deleteBtn}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-orange-600 hover:bg-orange-50 dark:hover:bg-orange-950/40"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-baseline justify-between gap-2 text-xs mb-2">
                        <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                          {formatFCFA(goal.currentAmount, lang, undefined, masked)}
                        </span>
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          / {formatFCFA(goal.targetAmount, lang, undefined, masked)} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ width: `${pct}%`, backgroundColor: goal.color }}
                        />
                      </div>
                    </div>

                    {isAdjusting ? (
                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={goalDeltaInput}
                          onChange={(e) =>
                            setGoalDeltaInput(e.target.value.replace(/\D/g, '').slice(0, 10))
                          }
                          placeholder="10000"
                          className="flex-1 min-w-[110px] h-10 px-3 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const val = Number(goalDeltaInput.replace(/\D/g, '')) || 0;
                            if (val > 0) onAdjustGoalAmount(goal.id, val);
                            setGoalDeltaInput('');
                            setActiveGoalDepositId(null);
                          }}
                          className="min-h-[40px] px-3 rounded-lg bg-[#0F3D91] text-white text-xs font-bold whitespace-nowrap"
                        >
                          + {t.depositBtn}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const val = Number(goalDeltaInput.replace(/\D/g, '')) || 0;
                            if (val > 0) onAdjustGoalAmount(goal.id, -val);
                            setGoalDeltaInput('');
                            setActiveGoalDepositId(null);
                          }}
                          className="min-h-[40px] px-3 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold whitespace-nowrap"
                        >
                          - {t.withdrawBtn}
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveGoalDepositId(goal.id);
                            setGoalDeltaInput('');
                          }}
                          className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/60 text-slate-800 dark:text-slate-100 hover:text-[#0F3D91] dark:hover:text-blue-300 text-xs font-bold transition-colors whitespace-nowrap"
                        >
                          + {t.depositBtn} / {t.withdrawBtn}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SECTION 4: RECURRING TRANSACTIONS */}
      {subTab === 'recurring' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {t.recurringTitle}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {t.recurringDesc}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.autoApplyRecurring}
                  onChange={(e) => onToggleAutoApplyRecurring(e.target.checked)}
                  className="w-4 h-4 rounded accent-[#0F3D91]"
                />
                <span>{t.autoApplyLabel}</span>
              </label>
              <button
                type="button"
                onClick={() => {
                  if (recFormOpen && !editingRecId) {
                    resetRecForm();
                  } else {
                    setEditingRecId(null);
                    setRecType('expense');
                    setRecTitle('');
                    setRecAmount('');
                    setRecCategory('housing');
                    setRecWallet('mobile_money');
                    setRecFrequency('monthly');
                    setRecNextDate(todayStr);
                    setRecNote('');
                    setRecFormOpen(true);
                  }
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>{t.addRecurringBtn}</span>
              </button>
            </div>
          </div>

          {dueRecurringCount > 0 && (
            <div className="rounded-2xl border border-orange-300 dark:border-orange-800 bg-orange-50 dark:bg-orange-950/40 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-orange-600 text-white flex items-center justify-center shrink-0">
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
                className="min-h-[42px] px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold whitespace-nowrap"
              >
                {t.applyDueBtn}
              </button>
            </div>
          )}

          {recFormOpen && (
            <form
              onSubmit={handleRecSubmit}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Type
                  </label>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl h-11">
                    <button
                      type="button"
                      onClick={() => {
                        setRecType('expense');
                        setRecCategory('housing');
                      }}
                      className={`rounded-lg text-xs font-bold ${
                        recType === 'expense'
                          ? 'bg-orange-600 text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {t.typeExpense}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRecType('income');
                        setRecCategory('salary');
                      }}
                      className={`rounded-lg text-xs font-bold ${
                        recType === 'income'
                          ? 'bg-[#0F3D91] text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {t.typeIncome}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {t.titleLabel}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={70}
                    value={recTitle}
                    onChange={(e) => setRecTitle(e.target.value)}
                    placeholder={lang === 'fr' ? 'Ex: Loyer, Salaire, Tontine...' : 'e.g. Rent, Salary...'}
                    className="w-full h-11 px-3.5 text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {t.amountLabel}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    value={recAmount}
                    onChange={(e) => setRecAmount(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="95000"
                    className="w-full h-11 px-3.5 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {t.categoryLabel}
                  </label>
                  <select
                    value={recCategory}
                    onChange={(e) => setRecCategory(e.target.value)}
                    className="w-full h-11 px-3 text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl"
                  >
                    {recCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {lang === 'fr' ? c.labelFr : c.labelEn}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {t.frequencyLabel}
                  </label>
                  <select
                    value={recFrequency}
                    onChange={(e) => setRecFrequency(e.target.value as RecurringFrequency)}
                    className="w-full h-11 px-3 text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl"
                  >
                    <option value="weekly">{getFrequencyLabel('weekly', lang)}</option>
                    <option value="monthly">{getFrequencyLabel('monthly', lang)}</option>
                    <option value="yearly">{getFrequencyLabel('yearly', lang)}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {t.nextDueLabel}
                  </label>
                  <input
                    type="date"
                    value={recNextDate}
                    onChange={(e) => setRecNextDate(e.target.value)}
                    className="w-full h-11 px-3 text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {t.paymentMethodLabel}
                  </label>
                  <select
                    value={recWallet}
                    onChange={(e) => setRecWallet(e.target.value as PaymentMethod)}
                    className="w-full h-11 px-3 text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl"
                  >
                    {PAYMENT_METHODS.map((pm) => (
                      <option key={pm.id} value={pm.id}>
                        {lang === 'fr' ? pm.labelFr : pm.labelEn}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {t.noteLabel}
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={recNote}
                    onChange={(e) => setRecNote(e.target.value)}
                    placeholder={t.notePlaceholder}
                    className="w-full h-11 px-3.5 text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={resetRecForm}
                  className="min-h-[42px] px-4 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-xl"
                >
                  {t.cancelBtn}
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] px-5 text-xs font-bold text-white bg-[#0F3D91] hover:bg-[#1D4ED8] rounded-xl"
                >
                  {t.saveBtn}
                </button>
              </div>
            </form>
          )}

          {recurringRules.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 px-6 py-14 text-center">
              <div className="w-12 h-12 rounded-2xl bg-orange-50 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400 flex items-center justify-center mx-auto mb-3">
                <Repeat className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {t.noRecurringTitle}
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                {t.noRecurringDesc}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {recurringRules.map((rule) => {
                const isIncome = rule.type === 'income';
                const isDue = rule.active && rule.nextDueDate <= todayStr;
                return (
                  <div
                    key={rule.id}
                    className={`bg-white dark:bg-slate-900 rounded-2xl border p-5 flex flex-col justify-between gap-4 ${
                      isDue
                        ? 'border-orange-300 dark:border-orange-700'
                        : 'border-slate-200/80 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                            isIncome
                              ? 'bg-blue-50 dark:bg-blue-950/60 text-[#0F3D91] dark:text-blue-300'
                              : 'bg-orange-50 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400'
                          }`}
                        >
                          <CategoryIcon
                            category={rule.category}
                            customCategories={customCategories}
                            className="w-5 h-5"
                          />
                        </span>
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                            {rule.title}
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {getCategoryLabel(rule.category, lang, customCategories)} ·{' '}
                            {getFrequencyLabel(rule.frequency, lang)} ·{' '}
                            {getPaymentMethodLabel(rule.paymentMethod, lang)}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`text-sm font-extrabold font-mono tabular-nums shrink-0 ${
                          isIncome
                            ? 'text-[#0F3D91] dark:text-blue-400'
                            : 'text-orange-600 dark:text-orange-400'
                        }`}
                      >
                        {formatFCFA(rule.amount, lang, isIncome ? '+' : '-', masked)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                      <span className="text-slate-500 dark:text-slate-400">
                        {rule.active ? t.activeLabel : t.pausedLabel} · {t.nextDueLabel}:{' '}
                        <strong className="text-slate-800 dark:text-slate-200">
                          {formatDateLocalized(rule.nextDueDate, lang)}
                        </strong>
                      </span>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onApplyRecurringRule(rule.id)}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-[#0F3D91] dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60 font-semibold whitespace-nowrap"
                        >
                          {t.applySingleBtn}
                        </button>
                        <button
                          type="button"
                          onClick={() => startEditRec(rule)}
                          aria-label={lang === 'fr' ? 'Modifier' : 'Edit'}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-[#0F3D91] dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleRecurring(rule.id)}
                          aria-label={rule.active ? t.pausedLabel : t.activeLabel}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          {rule.active ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteRecurring(rule.id)}
                          aria-label={t.deleteBtn}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-orange-600 hover:bg-orange-50 dark:hover:bg-orange-950/40"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SECTION 5: DEBTS, LOANS & TONTINES */}
      {subTab === 'debts' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {lang === 'fr' ? 'Dettes, Prêts & Tontines' : 'Debts, Loans & Tontines'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {lang === 'fr'
                  ? 'Suivez ce qu’on vous doit, vos emprunts et vos cotisations de tontine.'
                  : 'Track money lent, borrowed, and group tontine contributions.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (debtFormOpen && !editingDebtId) {
                  resetDebtForm();
                } else {
                  setEditingDebtId(null);
                  setDebtKind('lent');
                  setDebtName('');
                  setDebtTotal('');
                  setDebtPaid('');
                  setDebtDueDate('');
                  setDebtWallet('mobile_money');
                  setDebtNote('');
                  setDebtFormOpen(true);
                }
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0F3D91] hover:bg-[#1D4ED8] text-white text-sm font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{lang === 'fr' ? 'Nouvel engagement' : 'Add entry'}</span>
            </button>
          </div>

          {/* Summary 3-Card Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4">
              <span className="text-xs text-slate-500 dark:text-slate-400 block">
                {lang === 'fr' ? 'On me doit (restant)' : 'Owed to me (left)'}
              </span>
              <p className="mt-1 text-lg font-extrabold font-mono tabular-nums text-[#0F3D91] dark:text-blue-400">
                {formatFCFA(
                  debts
                    .filter((d) => d.kind === 'lent')
                    .reduce((s, d) => s + Math.max(0, d.totalAmount - d.paidAmount), 0),
                  lang,
                  undefined,
                  masked
                )}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4">
              <span className="text-xs text-slate-500 dark:text-slate-400 block">
                {lang === 'fr' ? 'Je dois (restant)' : 'I owe (left)'}
              </span>
              <p className="mt-1 text-lg font-extrabold font-mono tabular-nums text-orange-600 dark:text-orange-400">
                {formatFCFA(
                  debts
                    .filter((d) => d.kind === 'borrowed')
                    .reduce((s, d) => s + Math.max(0, d.totalAmount - d.paidAmount), 0),
                  lang,
                  undefined,
                  masked
                )}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4">
              <span className="text-xs text-slate-500 dark:text-slate-400 block">
                {lang === 'fr' ? 'Tontines cotisées' : 'Tontine contributed'}
              </span>
              <p className="mt-1 text-lg font-extrabold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                {formatFCFA(
                  debts.filter((d) => d.kind === 'tontine').reduce((s, d) => s + d.paidAmount, 0),
                  lang,
                  undefined,
                  masked
                )}
              </p>
            </div>
          </div>

          {debtFormOpen && (
            <form
              onSubmit={handleDebtSubmit}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {lang === 'fr' ? 'Type' : 'Kind'}
                  </label>
                  <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl h-11">
                    {([
                      ['lent', lang === 'fr' ? 'Prêté' : 'Lent'],
                      ['borrowed', lang === 'fr' ? 'Emprunt' : 'Borrowed'],
                      ['tontine', 'Tontine'],
                    ] as const).map(([k, lbl]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setDebtKind(k)}
                        className={`rounded-lg text-xs font-bold transition-colors ${
                          debtKind === k
                            ? k === 'borrowed'
                              ? 'bg-orange-600 text-white'
                              : 'bg-[#0F3D91] text-white'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {lang === 'fr' ? 'Personne / Groupe' : 'Person / Group'}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={70}
                    value={debtName}
                    onChange={(e) => setDebtName(e.target.value)}
                    placeholder={
                      lang === 'fr' ? 'Ex: Moussa, Tontine bureau...' : 'e.g. Alex, Office tontine...'
                    }
                    className="w-full h-11 px-3.5 text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {lang === 'fr' ? 'Montant total (FCFA)' : 'Total amount (FCFA)'}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    value={debtTotal}
                    onChange={(e) => setDebtTotal(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="100000"
                    className="w-full h-11 px-3.5 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {lang === 'fr' ? 'Déjà remboursé / cotisé' : 'Already paid'}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={debtPaid}
                    onChange={(e) => setDebtPaid(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="0"
                    className="w-full h-11 px-3.5 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {lang === 'fr' ? 'Échéance (optionnel)' : 'Due date (optional)'}
                  </label>
                  <input
                    type="date"
                    value={debtDueDate}
                    onChange={(e) => setDebtDueDate(e.target.value)}
                    className="w-full h-11 px-3 text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {t.paymentMethodLabel}
                  </label>
                  <select
                    value={debtWallet}
                    onChange={(e) => setDebtWallet(e.target.value as PaymentMethod)}
                    className="w-full h-11 px-3 text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl"
                  >
                    {PAYMENT_METHODS.map((pm) => (
                      <option key={pm.id} value={pm.id}>
                        {lang === 'fr' ? pm.labelFr : pm.labelEn}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2 lg:col-span-3">
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {t.noteLabel}
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={debtNote}
                    onChange={(e) => setDebtNote(e.target.value)}
                    placeholder={t.notePlaceholder}
                    className="w-full h-11 px-3.5 text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={resetDebtForm}
                  className="min-h-[42px] px-4 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-xl"
                >
                  {t.cancelBtn}
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] px-5 text-xs font-bold text-white bg-orange-600 hover:bg-orange-700 rounded-xl"
                >
                  {t.saveBtn}
                </button>
              </div>
            </form>
          )}

          {debts.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 px-6 py-14 text-center">
              <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-[#1D4ED8] dark:text-blue-400 flex items-center justify-center mx-auto mb-3">
                <Users className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {lang === 'fr' ? 'Aucune dette ni tontine en cours' : 'No active debts or tontines'}
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                {lang === 'fr'
                  ? 'Ajoutez un prêt, un emprunt ou une tontine pour suivre chaque versement.'
                  : 'Add a loan, debt, or tontine to track every installment.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {debts.map((item) => {
                const pct =
                  item.totalAmount > 0
                    ? Math.min(100, Math.round((item.paidAmount / item.totalAmount) * 100))
                    : 0;
                const remaining = Math.max(0, item.totalAmount - item.paidAmount);
                const isDone = remaining === 0;
                const isPaying = activeDebtPayId === item.id;
                const kindLabel =
                  item.kind === 'lent'
                    ? lang === 'fr'
                      ? 'Prêté (on me doit)'
                      : 'Lent (owed to me)'
                    : item.kind === 'borrowed'
                      ? lang === 'fr'
                        ? 'Emprunt (je dois)'
                        : 'Borrowed (I owe)'
                      : 'Tontine';
                const accentBar =
                  item.kind === 'borrowed'
                    ? 'bg-orange-600'
                    : item.kind === 'tontine'
                      ? 'bg-emerald-600'
                      : 'bg-[#1D4ED8]';

                return (
                  <div
                    key={item.id}
                    className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          {kindLabel}
                        </span>
                        <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                          {item.personName}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {getPaymentMethodLabel(item.paymentMethod, lang)}
                          {item.dueDate ? ` · ${formatDateLocalized(item.dueDate, lang)}` : ''}
                          {item.note ? ` · ${item.note}` : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditDebt(item)}
                          aria-label={lang === 'fr' ? 'Modifier' : 'Edit'}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-[#0F3D91] dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteDebt(item.id)}
                          aria-label={t.deleteBtn}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-orange-600 hover:bg-orange-50 dark:hover:bg-orange-950/40"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-baseline justify-between gap-2 text-xs mb-2">
                        <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                          {formatFCFA(item.paidAmount, lang, undefined, masked)} /{' '}
                          {formatFCFA(item.totalAmount, lang, undefined, masked)}
                        </span>
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {isDone
                            ? lang === 'fr'
                              ? 'Soldé (100%)'
                              : 'Settled (100%)'
                            : `${formatFCFA(remaining, lang, undefined, masked)} ${lang === 'fr' ? 'restants' : 'left'}`}
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${accentBar}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    {!isDone &&
                      (isPaying ? (
                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              inputMode="numeric"
                              value={debtPayInput}
                              onChange={(e) =>
                                setDebtPayInput(e.target.value.replace(/\D/g, '').slice(0, 10))
                              }
                              placeholder={String(remaining)}
                              className="flex-1 min-w-0 h-10 px-3 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const val = Number(debtPayInput.replace(/\D/g, '')) || 0;
                                if (val > 0) onRecordDebtPayment(item.id, val, debtCreateTx);
                                setDebtPayInput('');
                                setActiveDebtPayId(null);
                              }}
                              className="min-h-[40px] px-3.5 rounded-lg bg-[#0F3D91] text-white text-xs font-bold whitespace-nowrap"
                            >
                              {lang === 'fr' ? 'Valider' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveDebtPayId(null)}
                              aria-label={t.cancelBtn}
                              className="min-h-[40px] min-w-[40px] rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                          <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={debtCreateTx}
                              onChange={(e) => setDebtCreateTx(e.target.checked)}
                              className="w-4 h-4 rounded accent-[#0F3D91]"
                            />
                            <span>
                              {lang === 'fr'
                                ? 'Enregistrer aussi comme transaction dans le budget'
                                : 'Also record as a budget transaction'}
                            </span>
                          </label>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveDebtPayId(item.id);
                            setDebtPayInput('');
                          }}
                          className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/60 text-slate-800 dark:text-slate-100 hover:text-[#0F3D91] dark:hover:text-blue-300 text-xs font-bold transition-colors whitespace-nowrap"
                        >
                          {item.kind === 'tontine'
                            ? lang === 'fr'
                              ? '+ Enregistrer une cotisation'
                              : '+ Record contribution'
                            : lang === 'fr'
                              ? '+ Enregistrer un remboursement'
                              : '+ Record repayment'}
                        </button>
                      ))}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SECTION 6: EVENT & PROJECT BUDGETS */}
      {subTab === 'projects' && (
        <ProjectsSection
          projects={projects}
          transactions={transactions}
          customCategories={customCategories}
          lang={lang}
          masked={masked}
          onSaveProject={onSaveProject}
          onDeleteProject={onDeleteProject}
          onAddTransactionForProject={onAddTransactionForProject}
          onEditTransaction={onEditTransaction}
        />
      )}

      {/* SECTION 7: GROUP EXPENSE SPLIT */}
      {subTab === 'split' && (
        <GroupSplitSection
          lang={lang}
          masked={masked}
          onCreateDebtsFromSplit={(newDebts, expenseTx) => {
            onCreateDebtsFromSplit(newDebts, expenseTx);
            setSubTab('debts');
          }}
          onNotify={onNotify}
        />
      )}

      {/* SECTION 8: FCFA LOAN & CREDIT CALCULATOR */}
      {subTab === 'loan' && (
        <LoanCalculatorSection
          transactions={transactions}
          lang={lang}
          masked={masked}
          onSaveDebt={(debt) => {
            onSaveDebt(debt);
            setSubTab('debts');
          }}
          onSaveRecurring={(rule) => {
            onSaveRecurring(rule);
            setSubTab('recurring');
          }}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
