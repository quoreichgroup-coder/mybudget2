import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Banknote,
  Building2,
  CalendarClock,
  Check,
  CreditCard,
  Pause,
  Pencil,
  PiggyBank,
  Play,
  Plus,
  Repeat,
  Smartphone,
  Target,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  BudgetSettings,
  CategoryBudgets,
  CategoryConfig,
  CategoryId,
  CustomIconName,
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
import { computeWalletBalances } from '../utils/storage';
import {
  CUSTOM_COLOR_OPTIONS,
  CUSTOM_ICON_OPTIONS,
  CategoryIcon,
  IconByName,
} from './CategoryIcon';

export type PlanningSubTab = 'wallets' | 'budgets' | 'goals' | 'recurring';

interface PlanningViewProps {
  transactions: Transaction[];
  settings: BudgetSettings;
  categoryBudgets: CategoryBudgets;
  savingsGoals: SavingsGoal[];
  recurringRules: RecurringRule[];
  walletTransfers: WalletTransfer[];
  customCategories: CategoryConfig[];
  initialSubTab?: PlanningSubTab;
  onUpdateCategoryBudget: (categoryId: CategoryId, limit: number) => void;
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
  savingsGoals,
  recurringRules,
  walletTransfers,
  customCategories,
  initialSubTab = 'wallets',
  onUpdateCategoryBudget,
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

  const allCategories = useMemo(() => getAllCategories(customCategories), [customCategories]);
  const expenseCategories = useMemo(
    () => allCategories.filter((c) => c.type === 'expense'),
    [allCategories]
  );
  const recCategories = useMemo(
    () => allCategories.filter((c) => c.type === recType),
    [allCategories, recType]
  );

  // Current month expenses by category
  const now = new Date();
  const currentYearMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const todayStr = toISODate(now);

  const monthExpenseByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.type === 'expense' && tx.date.startsWith(currentYearMonth)) {
        map.set(tx.category, (map.get(tx.category) ?? 0) + tx.amount);
      }
    }
    return map;
  }, [transactions, currentYearMonth]);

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

  const subTabs: { id: PlanningSubTab; label: string; count?: number }[] = [
    { id: 'wallets', label: t.tabWallets },
    { id: 'budgets', label: t.tabCategoryBudgets },
    { id: 'goals', label: t.tabSavingsGoals, count: savingsGoals.length },
    { id: 'recurring', label: t.tabRecurring, count: dueRecurringCount > 0 ? dueRecurringCount : undefined },
  ];

  return (
    <div className="space-y-6">
      {/* Header + Sub-Tab Navigation */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
            {t.planningTitle}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.planningSubtitle}</p>
        </div>

        {/* Responsive Segmented Tabs */}
        <div className="flex items-center gap-1 p-1 bg-slate-200/75 dark:bg-slate-800/80 rounded-xl overflow-x-auto no-scrollbar max-w-full">
          {subTabs.map((item) => {
            const active = subTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSubTab(item.id)}
                className={`min-h-[40px] px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                  active
                    ? 'bg-[#0F3D91] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span>{item.label}</span>
                {typeof item.count === 'number' && item.count > 0 && (
                  <span
                    className={`text-[11px] font-mono tabular-nums ${
                      active ? 'text-blue-200' : 'text-orange-600 dark:text-orange-400'
                    }`}
                  >
                    ({item.count})
                  </span>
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

      {/* SECTION 2: CATEGORY BUDGETS */}
      {subTab === 'budgets' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {t.categoryBudgetsTitle}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {formatMonthLabel(currentYearMonth, lang)} · {t.categoryBudgetsDesc}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {expenseCategories.map((cat) => {
              const spent = monthExpenseByCategory.get(cat.id) ?? 0;
              const limit = categoryBudgets[cat.id] ?? 0;
              const pct = limit > 0 ? Math.round((spent / limit) * 100) : 0;
              const isOver = limit > 0 && spent > limit;
              const isNear = limit > 0 && !isOver && pct >= 85;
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
                          {limit > 0 ? ` / ${formatFCFA(limit, lang, undefined, masked)}` : ''}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (isEditing) {
                          setEditingBudgetCat(null);
                        } else {
                          setEditingBudgetCat(cat.id);
                          setBudgetLimitInput(limit > 0 ? String(limit) : '');
                        }
                      }}
                      className="min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#1D4ED8] hover:text-[#0F3D91] dark:hover:text-blue-400 transition-colors whitespace-nowrap"
                    >
                      {t.editLimit}
                    </button>
                  </div>

                  {limit > 0 ? (
                    <div>
                      <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            isOver
                              ? 'bg-orange-600'
                              : isNear
                                ? 'bg-amber-500'
                                : 'bg-[#1D4ED8]'
                          }`}
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                      <div className="mt-2 flex items-center justify-between text-xs">
                        <span
                          className={`font-semibold ${
                            isOver
                              ? 'text-orange-600 dark:text-orange-400'
                              : isNear
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {isOver
                            ? t.overLimitLabel
                            : isNear
                              ? t.nearLimitLabel
                              : t.withinLimitLabel}
                        </span>
                        <span className="font-mono tabular-nums font-bold text-slate-700 dark:text-slate-300">
                          {pct}%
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
                        onUpdateCategoryBudget(cat.id, val);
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
    </div>
  );
}
