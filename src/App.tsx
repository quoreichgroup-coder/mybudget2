import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  Clock,
  Eye,
  EyeOff,
  Home,
  Layers,
  Lock,
  Moon,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import {
  BudgetProject,
  BudgetSettings,
  CategoryBudgets,
  CategoryConfig,
  CategoryId,
  DebtRecord,
  Language,
  MonthlyBudgetsMap,
  PaymentMethod,
  QuickPreset,
  RecurringRule,
  SavingsGoal,
  TabView,
  ThemeMode,
  Transaction,
  TransactionType,
  WalletTransfer,
} from './types';
import { TRANSLATIONS, formatMonthLabel, toISODate } from './i18n';
import {
  ImportedBackupPayload,
  advanceRecurringDate,
  buildDefaultQuickPresets,
  buildSampleCategoryBudgets,
  buildSampleDebts,
  buildSampleMonthlyBudgets,
  buildSampleProjects,
  buildSampleRecurringRules,
  buildSampleSavingsGoals,
  buildSampleTransactions,
  buildSampleTransfers,
  getYearMonthKey,
  loadCategoryBudgets,
  loadCustomCategories,
  loadDebts,
  loadInitialTransactions,
  loadMonthlyBudgets,
  loadProjects,
  loadQuickPresets,
  loadRecurringRules,
  loadSavingsGoals,
  loadSettings,
  loadWalletTransfers,
  saveCategoryBudgets,
  saveCustomCategories,
  saveDebts,
  saveMonthlyBudgets,
  saveProjects,
  saveQuickPresets,
  saveRecurringRules,
  saveSavingsGoals,
  saveSettings,
  saveTransactions,
  saveWalletTransfers,
  setDemoFlag,
  shiftYearMonth,
} from './utils/storage';
import { computeUpcomingReminders } from './utils/cashflow';
import { DashboardView } from './components/DashboardView';
import { PlanningSubTab, PlanningView } from './components/PlanningView';
import { HistoryView } from './components/HistoryView';
import { AnalyticsView } from './components/AnalyticsView';
import { SettingsView } from './components/SettingsView';
import { TransactionModal } from './components/TransactionModal';
import { SmartImportModal } from './components/SmartImportModal';
import { RemindersDrawer } from './components/RemindersDrawer';
import { ConfirmDialog } from './components/ConfirmDialog';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PinLockScreen, PinSetupModal } from './components/PinLockScreen';
import { MonthlyPrintReport } from './components/MonthlyPrintReport';
import {
  LocalAIModel,
  ParsedNaturalEntry,
  loadSavedLocalAIModel,
  saveLocalAIModel,
  trainLocalModel,
} from './utils/localAI';

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function App() {
  const [initialData] = useState(() => loadInitialTransactions());
  const [transactions, setTransactions] = useState<Transaction[]>(initialData.transactions);
  const [isDemo, setIsDemo] = useState<boolean>(initialData.isDemo);
  const [settings, setSettings] = useState<BudgetSettings>(() => loadSettings());

  const [categoryBudgets, setCategoryBudgets] = useState<CategoryBudgets>(() =>
    loadCategoryBudgets(initialData.isDemo)
  );
  const [monthlyBudgets, setMonthlyBudgets] = useState<MonthlyBudgetsMap>(() =>
    loadMonthlyBudgets(
      initialData.isDemo,
      loadSettings().monthlyExpenseLimit,
      loadCategoryBudgets(initialData.isDemo)
    )
  );
  const [savingsGoals, setSavingsGoals] = useState<SavingsGoal[]>(() =>
    loadSavingsGoals(initialData.isDemo)
  );
  const [recurringRules, setRecurringRules] = useState<RecurringRule[]>(() =>
    loadRecurringRules(initialData.isDemo)
  );
  const [walletTransfers, setWalletTransfers] = useState<WalletTransfer[]>(() =>
    loadWalletTransfers(initialData.isDemo)
  );
  const [debts, setDebts] = useState<DebtRecord[]>(() => loadDebts(initialData.isDemo));
  const [projects, setProjects] = useState<BudgetProject[]>(() => loadProjects(initialData.isDemo));
  const [customCategories, setCustomCategories] = useState<CategoryConfig[]>(() =>
    loadCustomCategories()
  );
  const [quickPresets, setQuickPresets] = useState<QuickPreset[]>(() => loadQuickPresets());

  const [activeTab, setActiveTab] = useState<TabView>('dashboard');
  const [planningSubTab, setPlanningSubTab] = useState<PlanningSubTab>('wallets');
  const [historyInitialType, setHistoryInitialType] = useState<'all' | TransactionType>('all');
  const [reportMonth, setReportMonth] = useState<string>(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });

  // PIN Lock state
  const [isLocked, setIsLocked] = useState<boolean>(() => Boolean(loadSettings().pinHash));
  const [pinSetupOpen, setPinSetupOpen] = useState(false);

  // Local Portable AI Model state
  const [localAIModel, setLocalAIModel] = useState<LocalAIModel>(
    () => loadSavedLocalAIModel() ?? trainLocalModel(initialData.transactions, loadCustomCategories())
  );
  const usingImportedModelRef = useRef(false);

  // Transaction, Smart Import & Reminders Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [modalInitialType, setModalInitialType] = useState<TransactionType>('expense');
  const [modalAutoScan, setModalAutoScan] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [modalDraft, setModalDraft] = useState<ParsedNaturalEntry | null>(null);
  const [modalInitialProjectId, setModalInitialProjectId] = useState<string>('');
  const [smartImportOpen, setSmartImportOpen] = useState(false);
  const [remindersOpen, setRemindersOpen] = useState(false);

  // Confirmation Dialog State
  const [deleteTarget, setDeleteTarget] = useState<Transaction | null>(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  // Subtle Toast Notification + 5s Undo Delete Snapshot
  const [toast, setToast] = useState<string | null>(null);
  const [undoSnapshot, setUndoSnapshot] = useState<Transaction[] | null>(null);
  const autoAppliedOnceRef = useRef(false);

  const lang = settings.language;
  const t = TRANSLATIONS[lang];

  const notify = (message: string, undoState: Transaction[] | null = null) => {
    setUndoSnapshot(undoState);
    setToast(message);
  };

  useEffect(() => {
    if (!toast) return;
    const duration = undoSnapshot ? 5000 : 2600;
    const timer = window.setTimeout(() => {
      setToast(null);
      setUndoSnapshot(null);
    }, duration);
    return () => window.clearTimeout(timer);
  }, [toast, undoSnapshot]);

  // Automatic PIN lock after configurable inactivity timeout
  useEffect(() => {
    if (!settings.pinHash || settings.autoLockMinutes <= 0 || isLocked) return;
    const timeoutMs = settings.autoLockMinutes * 60_000;
    let timerId = window.setTimeout(() => setIsLocked(true), timeoutMs);

    const resetTimer = () => {
      window.clearTimeout(timerId);
      timerId = window.setTimeout(() => setIsLocked(true), timeoutMs);
    };

    const events: (keyof WindowEventMap)[] = ['pointerdown', 'keydown', 'touchstart', 'scroll'];
    events.forEach((evt) => window.addEventListener(evt, resetTimer, { passive: true }));
    return () => {
      window.clearTimeout(timerId);
      events.forEach((evt) => window.removeEventListener(evt, resetTimer));
    };
  }, [settings.pinHash, settings.autoLockMinutes, isLocked]);

  // Sync <html lang> and dark theme class + theme-color meta
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    const isDark = settings.theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#090E1A' : '#0F3D91');
    }
  }, [settings.theme]);

  // Auto-retrain local AI model incrementally whenever transactions or custom categories change
  useEffect(() => {
    if (usingImportedModelRef.current) {
      usingImportedModelRef.current = false;
      return;
    }
    const trained = trainLocalModel(transactions, customCategories);
    setLocalAIModel(trained);
    saveLocalAIModel(trained);
  }, [transactions, customCategories]);

  // Auto-apply due recurring rules once on launch if enabled
  useEffect(() => {
    if (autoAppliedOnceRef.current || !settings.autoApplyRecurring) return;
    autoAppliedOnceRef.current = true;
    const todayStr = toISODate(new Date());
    const dueRules = recurringRules.filter((r) => r.active && r.nextDueDate <= todayStr);
    if (dueRules.length === 0) return;

    const generated: Transaction[] = [];
    const updatedRules = recurringRules.map((rule) => {
      if (!rule.active || rule.nextDueDate > todayStr) return rule;
      let cursor = rule.nextDueDate;
      let guard = 0;
      while (cursor <= todayStr && guard < 12) {
        generated.push({
          id: makeId('rec-tx'),
          type: rule.type,
          amount: rule.amount,
          title: rule.title,
          category: rule.category,
          date: cursor,
          paymentMethod: rule.paymentMethod,
          note: rule.note,
          recurringId: rule.id,
          createdAt: Date.now() + guard,
        });
        cursor = advanceRecurringDate(cursor, rule.frequency);
        guard++;
      }
      return { ...rule, nextDueDate: cursor, lastAppliedDate: todayStr };
    });

    if (generated.length > 0) {
      const nextTx = [...generated, ...transactions];
      setTransactions(nextTx);
      saveTransactions(nextTx, true);
      setIsDemo(false);
      setRecurringRules(updatedRules);
      saveRecurringRules(updatedRules);
      notify(t.toastRecurringApplied);
    }
  }, [settings.autoApplyRecurring, recurringRules, transactions, t.toastRecurringApplied]);

  // Upcoming J-3 reminders (recurring bills, debts, tontines)
  const upcomingReminders = useMemo(
    () => computeUpcomingReminders(recurringRules, debts, 3),
    [recurringRules, debts]
  );

  // Fire at most one local browser/PWA notification per day when reminders are due
  useEffect(() => {
    if (
      upcomingReminders.length === 0 ||
      typeof window === 'undefined' ||
      !('Notification' in window) ||
      Notification.permission !== 'granted'
    ) {
      return;
    }
    const todayISO = toISODate(new Date());
    try {
      const lastKey = 'mybudget_last_reminder_notif_v1';
      if (localStorage.getItem(lastKey) === todayISO) return;
      localStorage.setItem(lastKey, todayISO);
      const first = upcomingReminders[0];
      new Notification('MyBudget', {
        body:
          lang === 'fr'
            ? `${upcomingReminders.length} échéance(s) à venir — ex : ${first.title}.`
            : `${upcomingReminders.length} upcoming due item(s) — e.g. ${first.title}.`,
      });
    } catch {
      // Ignore browser notification restrictions
    }
  }, [upcomingReminders, lang]);

  // Multi-tab localStorage sync
  useEffect(() => {
    const onStorage = () => {
      const latest = loadInitialTransactions();
      setTransactions(latest.transactions);
      setIsDemo(latest.isDemo);
      const latestSettings = loadSettings();
      const latestCatBudgets = loadCategoryBudgets(latest.isDemo);
      setSettings(latestSettings);
      setCategoryBudgets(latestCatBudgets);
      setMonthlyBudgets(
        loadMonthlyBudgets(latest.isDemo, latestSettings.monthlyExpenseLimit, latestCatBudgets)
      );
      setSavingsGoals(loadSavingsGoals(latest.isDemo));
      setRecurringRules(loadRecurringRules(latest.isDemo));
      setWalletTransfers(loadWalletTransfers(latest.isDemo));
      setDebts(loadDebts(latest.isDemo));
      setProjects(loadProjects(latest.isDemo));
      setCustomCategories(loadCustomCategories());
      setQuickPresets(loadQuickPresets());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const updateSettings = (patch: Partial<BudgetSettings>) => {
    setSettings((prev) => {
      const next: BudgetSettings = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  };

  const persistTransactions = (next: Transaction[], markNonDemo = true) => {
    setTransactions(next);
    saveTransactions(next, markNonDemo);
    if (markNonDemo) {
      setIsDemo(false);
    }
  };

  const handleChangeLanguage = (nextLang: Language) => {
    updateSettings({ language: nextLang });
  };

  const handleChangeTheme = (theme: ThemeMode) => {
    updateSettings({ theme });
  };

  const handleToggleTheme = () => {
    updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' });
  };

  const handleTogglePrivacy = () => {
    updateSettings({ privacyMode: !settings.privacyMode });
  };

  const currentYM = getYearMonthKey();
  const currentMonthBudgetRecord = monthlyBudgets[currentYM];
  const effectiveCurrentCategoryBudgets: CategoryBudgets =
    currentMonthBudgetRecord?.categories ?? categoryBudgets;
  const effectiveCurrentSettings: BudgetSettings =
    currentMonthBudgetRecord !== undefined
      ? { ...settings, monthlyExpenseLimit: currentMonthBudgetRecord.monthlyLimit }
      : settings;

  const handleUpdateMonthlyGlobalLimit = (ym: string, limit: number) => {
    const cleanLimit = Math.max(0, Math.round(limit));
    setMonthlyBudgets((prev) => {
      const existing = prev[ym] ?? { monthlyLimit: 0, categories: {} };
      const next: MonthlyBudgetsMap = {
        ...prev,
        [ym]: { ...existing, monthlyLimit: cleanLimit },
      };
      saveMonthlyBudgets(next);
      return next;
    });
    if (ym === currentYM) {
      updateSettings({ monthlyExpenseLimit: cleanLimit });
    }
    notify(t.limitSaved);
  };

  const handleUpdateMonthlyLimit = (limit: number) => {
    handleUpdateMonthlyGlobalLimit(currentYM, limit);
  };

  const handlePinSaved = (pinHash: string) => {
    updateSettings({ pinHash });
    notify(lang === 'fr' ? 'Code PIN activé.' : 'PIN lock enabled.');
  };

  const handleDisablePin = () => {
    updateSettings({ pinHash: null });
    setIsLocked(false);
    notify(lang === 'fr' ? 'Code PIN désactivé.' : 'PIN lock disabled.');
  };

  const openAddModal = (
    type: TransactionType = 'expense',
    autoScan = false,
    projectId = ''
  ) => {
    setEditingTx(null);
    setModalDraft(null);
    setModalInitialProjectId(projectId);
    setModalInitialType(type);
    setModalAutoScan(autoScan);
    setModalOpen(true);
  };

  const openEditModal = (tx: Transaction) => {
    setEditingTx(tx);
    setModalDraft(null);
    setModalInitialProjectId('');
    setModalInitialType(tx.type);
    setModalAutoScan(false);
    setModalOpen(true);
  };

  const handleSaveNaturalEntry = (entry: ParsedNaturalEntry) => {
    const created: Transaction = {
      id: makeId('tx'),
      type: entry.type,
      amount: entry.amount,
      title: entry.title,
      category: entry.category,
      date: entry.date,
      paymentMethod: entry.paymentMethod,
      createdAt: Date.now(),
    };
    persistTransactions([created, ...transactions], true);
    notify(`${entry.title} — ${t.toastAdded}`);
  };

  const handleEditNaturalEntry = (entry: ParsedNaturalEntry) => {
    setEditingTx(null);
    setModalDraft(entry);
    setModalInitialType(entry.type);
    setModalAutoScan(false);
    setModalOpen(true);
  };

  const handleRetrainLocalAI = () => {
    const trained = trainLocalModel(transactions, customCategories);
    setLocalAIModel(trained);
    saveLocalAIModel(trained);
    notify(
      lang === 'fr'
        ? `Modèle IA local ré-entraîné (${trained.trainedSamples} transactions).`
        : `Local AI retrained (${trained.trainedSamples} transactions).`
    );
  };

  const handleImportLocalAI = (model: LocalAIModel) => {
    usingImportedModelRef.current = true;
    setLocalAIModel(model);
    saveLocalAIModel(model);
    notify(
      lang === 'fr'
        ? `Modèle IA importé (${model.vocabularySize} tokens).`
        : `Local AI model imported (${model.vocabularySize} tokens).`
    );
  };

  const handleSaveTransaction = (
    payload: Omit<Transaction, 'id' | 'createdAt'>,
    existingId?: string
  ) => {
    if (existingId) {
      const next = transactions.map((tx) =>
        tx.id === existingId ? { ...tx, ...payload } : tx
      );
      persistTransactions(next, true);
      notify(t.toastUpdated);
    } else {
      const created: Transaction = {
        ...payload,
        id: makeId('tx'),
        createdAt: Date.now(),
      };
      persistTransactions([created, ...transactions], true);
      notify(t.toastAdded);
    }
    setModalOpen(false);
    setEditingTx(null);
    setModalAutoScan(false);
  };

  const handleApplyQuickPreset = (preset: QuickPreset) => {
    const created: Transaction = {
      id: makeId('tx'),
      type: preset.type,
      amount: preset.amount,
      title: preset.title,
      category: preset.category,
      date: toISODate(new Date()),
      paymentMethod: preset.paymentMethod,
      createdAt: Date.now(),
    };
    persistTransactions([created, ...transactions], true);
    notify(`${preset.title} — ${t.toastAdded}`);
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    const previous = transactions;
    const next = transactions.filter((tx) => tx.id !== deleteTarget.id);
    persistTransactions(next, true);
    setDeleteTarget(null);
    setModalOpen(false);
    setEditingTx(null);
    notify(t.toastDeleted, previous);
  };

  const handleUndoDelete = () => {
    if (!undoSnapshot) return;
    persistTransactions(undoSnapshot, true);
    setUndoSnapshot(null);
    notify(lang === 'fr' ? 'Suppression annulée.' : 'Deletion undone.');
  };

  const handleBulkDelete = (ids: string[]) => {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    const previous = transactions;
    const next = transactions.filter((tx) => !idSet.has(tx.id));
    persistTransactions(next, true);
    notify(
      lang === 'fr'
        ? `${ids.length} opération${ids.length > 1 ? 's' : ''} supprimée${ids.length > 1 ? 's' : ''}.`
        : `${ids.length} transaction${ids.length > 1 ? 's' : ''} deleted.`,
      previous
    );
  };

  const handleBulkUpdateCategory = (ids: string[], category: CategoryId) => {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    const next = transactions.map((tx) => (idSet.has(tx.id) ? { ...tx, category } : tx));
    persistTransactions(next, true);
    notify(
      lang === 'fr'
        ? `${ids.length} opération${ids.length > 1 ? 's' : ''} recatégorisée${ids.length > 1 ? 's' : ''}.`
        : `${ids.length} transaction${ids.length > 1 ? 's' : ''} updated.`
    );
  };

  const handleSmartImportTransactions = (items: Omit<Transaction, 'id' | 'createdAt'>[]) => {
    if (items.length === 0) return;
    const now = Date.now();
    const created: Transaction[] = items.map((item, idx) => ({
      ...item,
      id: makeId(`imp-${idx}`),
      createdAt: now + idx,
    }));
    persistTransactions([...created, ...transactions], true);
    setSmartImportOpen(false);
    notify(
      lang === 'fr'
        ? `${created.length} opération${created.length > 1 ? 's' : ''} importée${created.length > 1 ? 's' : ''}.`
        : `${created.length} transaction${created.length > 1 ? 's' : ''} imported.`
    );
  };

  // Per-Month Category Budgets & Copy Previous Month
  const handleUpdateMonthlyCategoryBudget = (
    ym: string,
    categoryId: CategoryId,
    limit: number
  ) => {
    const cleanLimit = Math.max(0, Math.round(limit));
    setMonthlyBudgets((prev) => {
      const existing = prev[ym] ?? {
        monthlyLimit: ym === currentYM ? settings.monthlyExpenseLimit : 0,
        categories: {},
      };
      const nextCats = { ...existing.categories };
      if (cleanLimit <= 0) {
        delete nextCats[categoryId];
      } else {
        nextCats[categoryId] = cleanLimit;
      }
      const next: MonthlyBudgetsMap = {
        ...prev,
        [ym]: { ...existing, categories: nextCats },
      };
      saveMonthlyBudgets(next);
      return next;
    });

    if (ym === currentYM) {
      const next = { ...effectiveCurrentCategoryBudgets };
      if (cleanLimit <= 0) {
        delete next[categoryId];
      } else {
        next[categoryId] = cleanLimit;
      }
      setCategoryBudgets(next);
      saveCategoryBudgets(next);
    }
    notify(t.limitSaved);
  };

  const handleCopyPreviousMonthBudget = (targetYM: string) => {
    const directPrevYM = shiftYearMonth(targetYM, -1);
    let sourceYM: string | null = null;
    const direct = monthlyBudgets[directPrevYM];
    if (direct && (direct.monthlyLimit > 0 || Object.keys(direct.categories).length > 0)) {
      sourceYM = directPrevYM;
    } else {
      const earlier = Object.keys(monthlyBudgets)
        .filter(
          (ym) =>
            ym < targetYM &&
            (monthlyBudgets[ym].monthlyLimit > 0 ||
              Object.keys(monthlyBudgets[ym].categories).length > 0)
        )
        .sort((a, b) => b.localeCompare(a));
      sourceYM = earlier[0] ?? null;
    }

    if (!sourceYM) {
      notify(
        lang === 'fr'
          ? 'Aucun budget précédent à reconduire.'
          : 'No previous budget found to copy.'
      );
      return;
    }

    const source = monthlyBudgets[sourceYM];
    const copiedCategories = { ...source.categories };
    const nextMap: MonthlyBudgetsMap = {
      ...monthlyBudgets,
      [targetYM]: {
        monthlyLimit: source.monthlyLimit,
        categories: copiedCategories,
      },
    };
    setMonthlyBudgets(nextMap);
    saveMonthlyBudgets(nextMap);

    if (targetYM === currentYM) {
      setCategoryBudgets(copiedCategories);
      saveCategoryBudgets(copiedCategories);
      updateSettings({ monthlyExpenseLimit: source.monthlyLimit });
    }

    notify(
      lang === 'fr'
        ? `Budget de ${formatMonthLabel(sourceYM, lang)} reconduit sur ${formatMonthLabel(targetYM, lang)}.`
        : `Copied ${formatMonthLabel(sourceYM, lang)} budget into ${formatMonthLabel(targetYM, lang)}.`
    );
  };

  // Savings Goals
  const handleSaveGoal = (payload: Omit<SavingsGoal, 'id' | 'createdAt'>, existingId?: string) => {
    if (existingId) {
      const next = savingsGoals.map((g) => (g.id === existingId ? { ...g, ...payload } : g));
      setSavingsGoals(next);
      saveSavingsGoals(next);
    } else {
      const created: SavingsGoal = {
        ...payload,
        id: makeId('goal'),
        createdAt: Date.now(),
      };
      const next = [created, ...savingsGoals];
      setSavingsGoals(next);
      saveSavingsGoals(next);
    }
    notify(lang === 'fr' ? "Objectif d'épargne enregistré." : 'Savings goal saved.');
  };

  const handleAdjustGoalAmount = (goalId: string, delta: number) => {
    const next = savingsGoals.map((g) =>
      g.id === goalId ? { ...g, currentAmount: Math.max(0, g.currentAmount + delta) } : g
    );
    setSavingsGoals(next);
    saveSavingsGoals(next);
    notify(
      delta > 0
        ? lang === 'fr'
          ? 'Épargne alimentée.'
          : 'Savings updated.'
        : lang === 'fr'
          ? 'Retrait enregistré sur l’objectif.'
          : 'Withdrawal recorded on goal.'
    );
  };

  const handleDeleteGoal = (goalId: string) => {
    const next = savingsGoals.filter((g) => g.id !== goalId);
    setSavingsGoals(next);
    saveSavingsGoals(next);
    notify(lang === 'fr' ? 'Objectif supprimé.' : 'Goal deleted.');
  };

  // Recurring Rules
  const handleSaveRecurring = (
    payload: Omit<RecurringRule, 'id' | 'createdAt'>,
    existingId?: string
  ) => {
    if (existingId) {
      const next = recurringRules.map((r) => (r.id === existingId ? { ...r, ...payload } : r));
      setRecurringRules(next);
      saveRecurringRules(next);
      notify(lang === 'fr' ? 'Règle récurrente mise à jour.' : 'Recurring rule updated.');
    } else {
      const created: RecurringRule = {
        ...payload,
        id: makeId('rec'),
        createdAt: Date.now(),
      };
      const next = [created, ...recurringRules];
      setRecurringRules(next);
      saveRecurringRules(next);
      notify(lang === 'fr' ? 'Règle récurrente créée.' : 'Recurring rule created.');
    }
  };

  const handleToggleRecurring = (ruleId: string) => {
    const next = recurringRules.map((r) => (r.id === ruleId ? { ...r, active: !r.active } : r));
    setRecurringRules(next);
    saveRecurringRules(next);
  };

  const handleDeleteRecurring = (ruleId: string) => {
    const next = recurringRules.filter((r) => r.id !== ruleId);
    setRecurringRules(next);
    saveRecurringRules(next);
    notify(lang === 'fr' ? 'Règle supprimée.' : 'Rule deleted.');
  };

  const handleApplyRecurringRule = (ruleId: string) => {
    const target = recurringRules.find((r) => r.id === ruleId);
    if (!target) return;
    const todayStr = toISODate(new Date());
    const created: Transaction = {
      id: makeId('tx'),
      type: target.type,
      amount: target.amount,
      title: target.title,
      category: target.category,
      date: todayStr,
      paymentMethod: target.paymentMethod,
      note: target.note,
      recurringId: target.id,
      createdAt: Date.now(),
    };
    persistTransactions([created, ...transactions], true);
    const nextRules = recurringRules.map((r) =>
      r.id === ruleId
        ? {
            ...r,
            nextDueDate: advanceRecurringDate(
              r.nextDueDate <= todayStr ? r.nextDueDate : todayStr,
              r.frequency
            ),
            lastAppliedDate: todayStr,
          }
        : r
    );
    setRecurringRules(nextRules);
    saveRecurringRules(nextRules);
    notify(t.toastRecurringApplied);
  };

  const handleApplyAllDueRecurring = () => {
    const todayStr = toISODate(new Date());
    const createdList: Transaction[] = [];
    const nextRules = recurringRules.map((r) => {
      if (!r.active || r.nextDueDate > todayStr) return r;
      createdList.push({
        id: makeId('tx'),
        type: r.type,
        amount: r.amount,
        title: r.title,
        category: r.category,
        date: r.nextDueDate,
        paymentMethod: r.paymentMethod,
        note: r.note,
        recurringId: r.id,
        createdAt: Date.now(),
      });
      return {
        ...r,
        nextDueDate: advanceRecurringDate(r.nextDueDate, r.frequency),
        lastAppliedDate: todayStr,
      };
    });

    if (createdList.length > 0) {
      persistTransactions([...createdList, ...transactions], true);
      setRecurringRules(nextRules);
      saveRecurringRules(nextRules);
      notify(t.toastRecurringApplied);
    }
  };

  // Wallets & Transfers
  const handleAddTransfer = (payload: Omit<WalletTransfer, 'id' | 'createdAt'>) => {
    const created: WalletTransfer = {
      ...payload,
      id: makeId('tr'),
      createdAt: Date.now(),
    };
    const next = [created, ...walletTransfers];
    setWalletTransfers(next);
    saveWalletTransfers(next);
    notify(t.toastTransferSaved);
  };

  const handleDeleteTransfer = (transferId: string) => {
    const next = walletTransfers.filter((tr) => tr.id !== transferId);
    setWalletTransfers(next);
    saveWalletTransfers(next);
    notify(lang === 'fr' ? 'Transfert supprimé.' : 'Transfer deleted.');
  };

  const handleUpdateOpeningBalance = (wallet: PaymentMethod, amount: number) => {
    updateSettings({
      walletOpeningBalances: {
        ...settings.walletOpeningBalances,
        [wallet]: amount,
      },
    });
    notify(lang === 'fr' ? 'Solde initial mis à jour.' : 'Opening balance updated.');
  };

  // Custom Categories
  const handleAddCustomCategory = (payload: Omit<CategoryConfig, 'id' | 'isCustom'>) => {
    const created: CategoryConfig = {
      ...payload,
      id: `custom_${Date.now().toString(36)}`,
      isCustom: true,
    };
    const next = [...customCategories, created];
    setCustomCategories(next);
    saveCustomCategories(next);
    notify(lang === 'fr' ? 'Catégorie ajoutée.' : 'Category created.');
  };

  const handleDeleteCustomCategory = (id: string) => {
    const next = customCategories.filter((c) => c.id !== id);
    setCustomCategories(next);
    saveCustomCategories(next);
    notify(lang === 'fr' ? 'Catégorie supprimée.' : 'Category removed.');
  };

  // Quick Presets
  const handleAddQuickPreset = (payload: Omit<QuickPreset, 'id'>) => {
    const created: QuickPreset = {
      ...payload,
      id: makeId('preset'),
    };
    const next = [...quickPresets, created];
    setQuickPresets(next);
    saveQuickPresets(next);
    notify(lang === 'fr' ? 'Raccourci ajouté.' : 'Shortcut added.');
  };

  const handleDeleteQuickPreset = (id: string) => {
    const next = quickPresets.filter((p) => p.id !== id);
    setQuickPresets(next);
    saveQuickPresets(next);
  };

  // Debts, Loans & Tontines
  const handleSaveDebt = (payload: Omit<DebtRecord, 'id' | 'createdAt'>, existingId?: string) => {
    if (existingId) {
      const next = debts.map((d) => (d.id === existingId ? { ...d, ...payload } : d));
      setDebts(next);
      saveDebts(next);
      notify(lang === 'fr' ? 'Suivi mis à jour.' : 'Record updated.');
    } else {
      const created: DebtRecord = {
        ...payload,
        id: makeId('debt'),
        createdAt: Date.now(),
      };
      const next = [created, ...debts];
      setDebts(next);
      saveDebts(next);
      notify(lang === 'fr' ? 'Suivi ajouté.' : 'Record added.');
    }
  };

  const handleRecordDebtPayment = (
    debtId: string,
    amount: number,
    createTransaction: boolean
  ) => {
    const target = debts.find((d) => d.id === debtId);
    if (!target || amount <= 0) return;

    const nextDebts = debts.map((d) =>
      d.id === debtId
        ? { ...d, paidAmount: Math.min(d.totalAmount, d.paidAmount + amount) }
        : d
    );
    setDebts(nextDebts);
    saveDebts(nextDebts);

    if (createTransaction) {
      const isIncome = target.kind === 'lent';
      const prefix =
        target.kind === 'tontine'
          ? lang === 'fr'
            ? 'Tontine'
            : 'Tontine'
          : lang === 'fr'
            ? 'Remboursement'
            : 'Repayment';
      const createdTx: Transaction = {
        id: makeId('debt-tx'),
        type: isIncome ? 'income' : 'expense',
        amount,
        title: `${prefix} — ${target.personName}`,
        category: isIncome ? 'gift' : 'other_expense',
        date: toISODate(new Date()),
        paymentMethod: target.paymentMethod,
        note: target.note,
        createdAt: Date.now(),
      };
      persistTransactions([createdTx, ...transactions], true);
    }

    notify(
      createTransaction
        ? lang === 'fr'
          ? 'Versement et opération enregistrés.'
          : 'Payment and transaction recorded.'
        : lang === 'fr'
          ? 'Versement enregistré.'
          : 'Payment recorded.'
    );
  };

  const handleDeleteDebt = (debtId: string) => {
    const next = debts.filter((d) => d.id !== debtId);
    setDebts(next);
    saveDebts(next);
    notify(lang === 'fr' ? 'Entrée supprimée.' : 'Entry deleted.');
  };

  // Event & Project Budgets
  const handleSaveProject = (
    payload: Omit<BudgetProject, 'id' | 'createdAt'>,
    existingId?: string
  ) => {
    if (existingId) {
      const next = projects.map((p) => (p.id === existingId ? { ...p, ...payload } : p));
      setProjects(next);
      saveProjects(next);
      notify(lang === 'fr' ? 'Projet mis à jour.' : 'Project updated.');
    } else {
      const created: BudgetProject = {
        ...payload,
        id: makeId('proj'),
        createdAt: Date.now(),
      };
      const next = [created, ...projects];
      setProjects(next);
      saveProjects(next);
      notify(lang === 'fr' ? 'Projet créé.' : 'Project created.');
    }
  };

  const handleDeleteProject = (projectId: string) => {
    const next = projects.filter((p) => p.id !== projectId);
    setProjects(next);
    saveProjects(next);
    notify(lang === 'fr' ? 'Projet supprimé.' : 'Project deleted.');
  };

  // Group Split -> Debts & Optional Expense Transaction
  const handleCreateDebtsFromSplit = (
    newDebts: Omit<DebtRecord, 'id' | 'createdAt'>[],
    expenseTx?: Omit<Transaction, 'id' | 'createdAt'>
  ) => {
    const now = Date.now();
    if (newDebts.length > 0) {
      const createdDebts: DebtRecord[] = newDebts.map((d, idx) => ({
        ...d,
        id: makeId(`split-debt-${idx}`),
        createdAt: now + idx,
      }));
      const nextDebts = [...createdDebts, ...debts];
      setDebts(nextDebts);
      saveDebts(nextDebts);
    }
    if (expenseTx) {
      const createdTx: Transaction = {
        ...expenseTx,
        id: makeId('split-tx'),
        createdAt: now,
      };
      persistTransactions([createdTx, ...transactions], true);
    }
    notify(
      lang === 'fr'
        ? `Partage enregistré (${newDebts.length} créance${newDebts.length > 1 ? 's' : ''} ajoutée${newDebts.length > 1 ? 's' : ''}).`
        : `Split recorded (${newDebts.length} debt record${newDebts.length !== 1 ? 's' : ''} added).`
    );
  };

  // Reset / Sample / Backup Import / PDF Export
  const handleConfirmResetAll = () => {
    persistTransactions([], true);
    setCategoryBudgets({});
    saveCategoryBudgets({});
    setMonthlyBudgets({});
    saveMonthlyBudgets({});
    setSavingsGoals([]);
    saveSavingsGoals([]);
    setRecurringRules([]);
    saveRecurringRules([]);
    setWalletTransfers([]);
    saveWalletTransfers([]);
    setDebts([]);
    saveDebts([]);
    setProjects([]);
    saveProjects([]);
    setResetConfirmOpen(false);
    notify(t.toastCleared);
  };

  const handleClearDemo = () => {
    persistTransactions([], true);
    setWalletTransfers([]);
    saveWalletTransfers([]);
    notify(t.toastCleared);
  };

  const handleLoadSampleData = () => {
    const sampleTx = buildSampleTransactions();
    const sampleBudgets = buildSampleCategoryBudgets();
    const sampleMonthlyBudgets = buildSampleMonthlyBudgets();
    const sampleGoals = buildSampleSavingsGoals();
    const sampleRec = buildSampleRecurringRules();
    const sampleTransfers = buildSampleTransfers();
    const sampleDebts = buildSampleDebts();
    const sampleProjects = buildSampleProjects();
    const samplePresets = buildDefaultQuickPresets();

    setTransactions(sampleTx);
    saveTransactions(sampleTx, false);
    setCategoryBudgets(sampleBudgets);
    saveCategoryBudgets(sampleBudgets);
    setMonthlyBudgets(sampleMonthlyBudgets);
    saveMonthlyBudgets(sampleMonthlyBudgets);
    setSavingsGoals(sampleGoals);
    saveSavingsGoals(sampleGoals);
    setRecurringRules(sampleRec);
    saveRecurringRules(sampleRec);
    setWalletTransfers(sampleTransfers);
    saveWalletTransfers(sampleTransfers);
    setDebts(sampleDebts);
    saveDebts(sampleDebts);
    setProjects(sampleProjects);
    saveProjects(sampleProjects);
    setQuickPresets(samplePresets);
    saveQuickPresets(samplePresets);
    setDemoFlag(true);
    setIsDemo(true);
    notify(t.toastSampleLoaded);
  };

  const handleImportBackup = (payload: ImportedBackupPayload) => {
    persistTransactions(payload.transactions, true);
    if (payload.categoryBudgets) {
      setCategoryBudgets(payload.categoryBudgets);
      saveCategoryBudgets(payload.categoryBudgets);
    }
    if (payload.monthlyBudgets) {
      setMonthlyBudgets(payload.monthlyBudgets);
      saveMonthlyBudgets(payload.monthlyBudgets);
    }
    if (payload.savingsGoals) {
      setSavingsGoals(payload.savingsGoals);
      saveSavingsGoals(payload.savingsGoals);
    }
    if (payload.recurringRules) {
      setRecurringRules(payload.recurringRules);
      saveRecurringRules(payload.recurringRules);
    }
    if (payload.walletTransfers) {
      setWalletTransfers(payload.walletTransfers);
      saveWalletTransfers(payload.walletTransfers);
    }
    if (payload.debts) {
      setDebts(payload.debts);
      saveDebts(payload.debts);
    }
    if (payload.projects) {
      setProjects(payload.projects);
      saveProjects(payload.projects);
    }
    if (payload.customCategories) {
      setCustomCategories(payload.customCategories);
      saveCustomCategories(payload.customCategories);
    }
    if (payload.quickPresets) {
      setQuickPresets(payload.quickPresets);
      saveQuickPresets(payload.quickPresets);
    }
  };

  const handleExportPdf = () => {
    window.print();
  };

  const navItems: { id: TabView; label: string }[] = [
    { id: 'dashboard', label: t.navDashboard },
    { id: 'planning', label: t.navPlanning },
    { id: 'history', label: t.navHistory },
    { id: 'analytics', label: t.navAnalytics },
    { id: 'settings', label: t.navSettings },
  ];

  // Show PIN Lock Screen if locked
  if (isLocked && settings.pinHash) {
    return (
      <PinLockScreen
        pinHash={settings.pinHash}
        lang={lang}
        onUnlock={() => setIsLocked(false)}
      />
    );
  }

  return (
    <>
      <div className="min-h-screen bg-[#F5F7FB] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col transition-colors no-print">
        <OfflineIndicator lang={lang} />

        {/* Desktop Top Bar (Strict 3-Zone Contract: Brand — 5 Single-Line Links — 1 Primary CTA) */}
        <header className="hidden md:block bg-white dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800 sticky top-0 z-30">
          <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className="text-xl font-extrabold tracking-tight text-[#0F3D91] dark:text-blue-400 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] rounded-lg"
            >
              My<span className="text-orange-600 dark:text-orange-500">Budget</span>
            </button>

            <nav className="flex items-center gap-7" aria-label="Primary">
              {navItems.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`relative py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'text-[#0F3D91] dark:text-blue-400'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {item.label}
                    {active && (
                      <span className="absolute left-0 right-0 bottom-0 h-0.5 bg-orange-600 rounded-full" />
                    )}
                  </button>
                );
              })}
            </nav>

            <button
              type="button"
              onClick={() => openAddModal('expense')}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 active:scale-[0.98]"
            >
              <Plus className="w-4 h-4" />
              <span>{t.addTransactionBtn}</span>
            </button>
          </div>
        </header>

        {/* Mobile Compact Header (non-sticky so sticky height stays strictly under 15% cap) */}
        <header className="md:hidden bg-white dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800 px-4 h-14 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
            className="text-lg font-extrabold tracking-tight text-[#0F3D91] dark:text-blue-400 whitespace-nowrap shrink-0"
          >
            My<span className="text-orange-600 dark:text-orange-500">Budget</span>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setRemindersOpen(true)}
              aria-label={lang === 'fr' ? 'Rappels et échéances' : 'Reminders and due dates'}
              className="relative min-h-[40px] min-w-[40px] rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
            >
              <Bell className="w-4 h-4" />
              {upcomingReminders.length > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-orange-600 text-white text-[10px] font-extrabold tabular-nums flex items-center justify-center">
                  {upcomingReminders.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={handleTogglePrivacy}
              aria-label={settings.privacyMode ? t.privacyShow : t.privacyHide}
              className="min-h-[40px] min-w-[40px] rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
            >
              {settings.privacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={settings.theme === 'dark' ? t.themeLight : t.themeDark}
              className="min-h-[40px] min-w-[40px] rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
            >
              {settings.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {settings.pinHash && (
              <button
                type="button"
                onClick={() => setIsLocked(true)}
                aria-label={t.lockNow}
                className="min-h-[40px] min-w-[40px] rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
              >
                <Lock className="w-4 h-4" />
              </button>
            )}

            <div
              className="inline-flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg"
              role="group"
              aria-label="Language"
            >
              <button
                type="button"
                onClick={() => handleChangeLanguage('fr')}
                className={`min-h-[34px] min-w-[34px] px-2 text-xs font-bold rounded-md transition-colors ${
                  lang === 'fr' ? 'bg-[#0F3D91] text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                FR
              </button>
              <button
                type="button"
                onClick={() => handleChangeLanguage('en')}
                className={`min-h-[34px] min-w-[34px] px-2 text-xs font-bold rounded-md transition-colors ${
                  lang === 'en' ? 'bg-[#0F3D91] text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                EN
              </button>
            </div>
          </div>
        </header>

        {/* Main Content Container */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-32 md:pb-12">
          {/* Desktop Inline Workspace Utility Bar */}
          <div className="hidden md:flex items-center justify-between gap-4 mb-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {lang === 'fr'
                ? 'Devise : FCFA · Sauvegarde locale automatique · Mode hors connexion actif'
                : 'Currency: FCFA · Automatic local storage · Offline mode ready'}
            </p>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setRemindersOpen(true)}
                aria-label={lang === 'fr' ? 'Rappels et échéances' : 'Reminders and due dates'}
                className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1.5 text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Bell className="w-3.5 h-3.5" />
                <span>{lang === 'fr' ? 'Rappels' : 'Reminders'}</span>
                {upcomingReminders.length > 0 && (
                  <span className="font-mono tabular-nums font-extrabold text-orange-600 dark:text-orange-400">
                    ({upcomingReminders.length})
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={handleTogglePrivacy}
                aria-label={settings.privacyMode ? t.privacyShow : t.privacyHide}
                title={settings.privacyMode ? t.privacyShow : t.privacyHide}
                className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1.5 text-xs font-semibold transition-colors whitespace-nowrap"
              >
                {settings.privacyMode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{settings.privacyMode ? t.privacyShow : t.privacyHide}</span>
              </button>

              <button
                type="button"
                onClick={handleToggleTheme}
                aria-label={settings.theme === 'dark' ? t.themeLight : t.themeDark}
                title={settings.theme === 'dark' ? t.themeLight : t.themeDark}
                className="min-h-[36px] min-w-[36px] rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center transition-colors"
              >
                {settings.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              {settings.pinHash && (
                <button
                  type="button"
                  onClick={() => setIsLocked(true)}
                  aria-label={t.lockNow}
                  title={t.lockNow}
                  className="min-h-[36px] min-w-[36px] rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center transition-colors"
                >
                  <Lock className="w-4 h-4" />
                </button>
              )}

              <PWAInstallButton
                lang={lang}
                variant="compact"
                onInstalled={() =>
                  notify(
                    lang === 'fr'
                      ? 'MyBudget installé sur votre appareil.'
                      : 'MyBudget installed on your device.'
                  )
                }
              />

              <div
                className="inline-flex items-center p-0.5 bg-slate-200/70 dark:bg-slate-800 rounded-lg"
                role="group"
                aria-label="Language"
              >
                <button
                  type="button"
                  onClick={() => handleChangeLanguage('fr')}
                  className={`px-2.5 py-1 text-xs font-bold rounded-md transition-colors ${
                    lang === 'fr'
                      ? 'bg-white dark:bg-slate-700 text-[#0F3D91] dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Français
                </button>
                <button
                  type="button"
                  onClick={() => handleChangeLanguage('en')}
                  className={`px-2.5 py-1 text-xs font-bold rounded-md transition-colors ${
                    lang === 'en'
                      ? 'bg-white dark:bg-slate-700 text-[#0F3D91] dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  English
                </button>
              </div>
            </div>
          </div>

          {activeTab === 'dashboard' && (
            <DashboardView
              transactions={transactions}
              walletTransfers={walletTransfers}
              recurringRules={recurringRules}
              categoryBudgets={effectiveCurrentCategoryBudgets}
              savingsGoals={savingsGoals}
              quickPresets={quickPresets}
              customCategories={customCategories}
              localAIModel={localAIModel}
              settings={effectiveCurrentSettings}
              isDemo={isDemo}
              onQuickAdd={(type) => openAddModal(type, false)}
              onQuickScanReceipt={() => openAddModal('expense', true)}
              onOpenSmartImport={() => setSmartImportOpen(true)}
              onApplyQuickPreset={handleApplyQuickPreset}
              onSaveNaturalEntry={handleSaveNaturalEntry}
              onEditNaturalEntry={handleEditNaturalEntry}
              onApplyAllDueRecurring={handleApplyAllDueRecurring}
              onTogglePrivacy={handleTogglePrivacy}
              onEditTransaction={openEditModal}
              onRequestDelete={(tx) => setDeleteTarget(tx)}
              onViewHistory={() => {
                setHistoryInitialType('all');
                setActiveTab('history');
              }}
              onViewExpenses={() => {
                setHistoryInitialType('expense');
                setActiveTab('history');
              }}
              onOpenWallets={() => {
                setPlanningSubTab('wallets');
                setActiveTab('planning');
              }}
              onOpenBudgets={() => {
                setPlanningSubTab('budgets');
                setActiveTab('planning');
              }}
              onOpenGoals={() => {
                setPlanningSubTab('goals');
                setActiveTab('planning');
              }}
              onOpenSettings={() => setActiveTab('settings')}
              onClearDemo={handleClearDemo}
            />
          )}

          {activeTab === 'planning' && (
            <PlanningView
              transactions={transactions}
              settings={effectiveCurrentSettings}
              categoryBudgets={effectiveCurrentCategoryBudgets}
              monthlyBudgets={monthlyBudgets}
              savingsGoals={savingsGoals}
              recurringRules={recurringRules}
              walletTransfers={walletTransfers}
              debts={debts}
              projects={projects}
              customCategories={customCategories}
              initialSubTab={planningSubTab}
              onUpdateMonthlyCategoryBudget={handleUpdateMonthlyCategoryBudget}
              onUpdateMonthlyGlobalLimit={handleUpdateMonthlyGlobalLimit}
              onCopyPreviousMonthBudget={handleCopyPreviousMonthBudget}
              onSaveGoal={handleSaveGoal}
              onAdjustGoalAmount={handleAdjustGoalAmount}
              onDeleteGoal={handleDeleteGoal}
              onSaveRecurring={handleSaveRecurring}
              onToggleRecurring={handleToggleRecurring}
              onDeleteRecurring={handleDeleteRecurring}
              onApplyRecurringRule={handleApplyRecurringRule}
              onApplyAllDueRecurring={handleApplyAllDueRecurring}
              onToggleAutoApplyRecurring={(enabled) =>
                updateSettings({ autoApplyRecurring: enabled })
              }
              onAddTransfer={handleAddTransfer}
              onDeleteTransfer={handleDeleteTransfer}
              onUpdateOpeningBalance={handleUpdateOpeningBalance}
              onSaveDebt={handleSaveDebt}
              onRecordDebtPayment={handleRecordDebtPayment}
              onDeleteDebt={handleDeleteDebt}
              onSaveProject={handleSaveProject}
              onDeleteProject={handleDeleteProject}
              onAddTransactionForProject={(projectId) => openAddModal('expense', false, projectId)}
              onEditTransaction={openEditModal}
              onCreateDebtsFromSplit={handleCreateDebtsFromSplit}
              onNotify={notify}
            />
          )}

          {activeTab === 'history' && (
            <HistoryView
              transactions={transactions}
              recurringRules={recurringRules}
              projects={projects}
              customCategories={customCategories}
              lang={lang}
              masked={settings.privacyMode}
              initialTypeFilter={historyInitialType}
              onAddNew={(type) => openAddModal(type, false)}
              onEdit={openEditModal}
              onRequestDelete={(tx) => setDeleteTarget(tx)}
              onBulkDelete={handleBulkDelete}
              onBulkUpdateCategory={handleBulkUpdateCategory}
            />
          )}

          {activeTab === 'analytics' && (
            <AnalyticsView
              transactions={transactions}
              walletTransfers={walletTransfers}
              recurringRules={recurringRules}
              debts={debts}
              customCategories={customCategories}
              monthlyBudgets={monthlyBudgets}
              localAIModel={localAIModel}
              settings={effectiveCurrentSettings}
              reportMonth={reportMonth}
              onChangeReportMonth={setReportMonth}
              onExportPdf={handleExportPdf}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              snapshot={{
                transactions,
                settings: effectiveCurrentSettings,
                categoryBudgets: effectiveCurrentCategoryBudgets,
                monthlyBudgets,
                savingsGoals,
                recurringRules,
                walletTransfers,
                debts,
                projects,
                customCategories,
                quickPresets,
              }}
              localAIModel={localAIModel}
              onRetrainLocalAI={handleRetrainLocalAI}
              onImportLocalAI={handleImportLocalAI}
              onChangeLanguage={handleChangeLanguage}
              onChangeTheme={handleChangeTheme}
              onTogglePrivacy={handleTogglePrivacy}
              onOpenPinSetup={() => setPinSetupOpen(true)}
              onDisablePin={handleDisablePin}
              onLockNow={() => setIsLocked(true)}
              onChangeAutoLockMinutes={(minutes) => updateSettings({ autoLockMinutes: minutes })}
              onOpenSmartImport={() => setSmartImportOpen(true)}
              onUpdateMonthlyLimit={handleUpdateMonthlyLimit}
              onAddCustomCategory={handleAddCustomCategory}
              onDeleteCustomCategory={handleDeleteCustomCategory}
              onAddQuickPreset={handleAddQuickPreset}
              onDeleteQuickPreset={handleDeleteQuickPreset}
              onImportBackup={handleImportBackup}
              onExportPdf={handleExportPdf}
              onRequestResetAll={() => setResetConfirmOpen(true)}
              onLoadSampleData={handleLoadSampleData}
              onNotify={notify}
            />
          )}
        </main>

        {/* Mobile Thumb-Zone Floating Add Button */}
        <button
          type="button"
          onClick={() => openAddModal('expense')}
          aria-label={t.newTransactionTitle}
          className="md:hidden fixed bottom-20 right-4 z-40 w-13 h-13 rounded-2xl bg-orange-600 hover:bg-orange-700 text-white flex items-center justify-center shadow-lg shadow-orange-600/30 active:scale-95 transition-transform"
        >
          <Plus className="w-6 h-6" strokeWidth={2.6} />
        </button>

        {/* Mobile Fixed Thumb-Zone Bottom Navigation Bar (5 clean tabs) */}
        <nav
          aria-label="Mobile navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe"
        >
          <div className="grid grid-cols-5 items-center h-16 px-1">
            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                activeTab === 'dashboard'
                  ? 'text-[#0F3D91] dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Home className="w-5 h-5" strokeWidth={activeTab === 'dashboard' ? 2.4 : 1.9} />
              <span className="text-[10px] font-semibold tracking-tight">{t.navDashboard}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('planning')}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                activeTab === 'planning'
                  ? 'text-[#0F3D91] dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Layers className="w-5 h-5" strokeWidth={activeTab === 'planning' ? 2.4 : 1.9} />
              <span className="text-[10px] font-semibold tracking-tight">{t.navPlanning}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                activeTab === 'history'
                  ? 'text-[#0F3D91] dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Clock className="w-5 h-5" strokeWidth={activeTab === 'history' ? 2.4 : 1.9} />
              <span className="text-[10px] font-semibold tracking-tight">{t.navHistory}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('analytics')}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                activeTab === 'analytics'
                  ? 'text-[#0F3D91] dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <BarChart3 className="w-5 h-5" strokeWidth={activeTab === 'analytics' ? 2.4 : 1.9} />
              <span className="text-[10px] font-semibold tracking-tight">{t.navAnalytics}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                activeTab === 'settings'
                  ? 'text-[#0F3D91] dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <SlidersHorizontal
                className="w-5 h-5"
                strokeWidth={activeTab === 'settings' ? 2.4 : 1.9}
              />
              <span className="text-[10px] font-semibold tracking-tight">{t.navSettings}</span>
            </button>
          </div>
        </nav>

        {/* Add / Edit Transaction Modal & Bottom Sheet */}
        <TransactionModal
          open={modalOpen}
          lang={lang}
          initialType={modalInitialType}
          editingTransaction={editingTx}
          initialDraft={modalDraft}
          initialProjectId={modalInitialProjectId}
          projects={projects}
          customCategories={customCategories}
          localAIModel={localAIModel}
          autoTriggerScan={modalAutoScan}
          onClose={() => {
            setModalOpen(false);
            setEditingTx(null);
            setModalDraft(null);
            setModalInitialProjectId('');
            setModalAutoScan(false);
          }}
          onSave={handleSaveTransaction}
          onRequestDelete={(tx) => setDeleteTarget(tx)}
          onNotify={notify}
        />

        {/* Reminders & J-3 Local Notifications Drawer */}
        <RemindersDrawer
          open={remindersOpen}
          reminders={upcomingReminders}
          lang={lang}
          masked={settings.privacyMode}
          onClose={() => setRemindersOpen(false)}
          onApplyRecurring={handleApplyRecurringRule}
          onOpenDebts={() => {
            setPlanningSubTab('debts');
            setActiveTab('planning');
          }}
          onNotify={notify}
        />

        {/* Smart Import SMS Mobile Money & Bank CSV Modal */}
        <SmartImportModal
          open={smartImportOpen}
          lang={lang}
          customCategories={customCategories}
          localAIModel={localAIModel}
          onClose={() => setSmartImportOpen(false)}
          onImportTransactions={handleSmartImportTransactions}
        />

        {/* PIN Setup Modal */}
        <PinSetupModal
          open={pinSetupOpen}
          lang={lang}
          onClose={() => setPinSetupOpen(false)}
          onSaved={handlePinSaved}
        />

        {/* Delete Single Transaction Confirmation */}
        <ConfirmDialog
          open={deleteTarget !== null}
          title={t.confirmDeleteTitle}
          description={t.confirmDeleteDesc}
          confirmLabel={t.deleteBtn}
          cancelLabel={t.cancelBtn}
          onConfirm={handleConfirmDelete}
          onCancel={() => setDeleteTarget(null)}
        />

        {/* Reset All Data Confirmation */}
        <ConfirmDialog
          open={resetConfirmOpen}
          title={t.confirmResetTitle}
          description={t.confirmResetDesc}
          confirmLabel={t.confirmBtn}
          cancelLabel={t.cancelBtn}
          onConfirm={handleConfirmResetAll}
          onCancel={() => setResetConfirmOpen(false)}
        />

        {/* Toast Feedback (with 5-second Undo Delete action) */}
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-24 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#0F3D91] dark:bg-blue-600 text-white text-xs font-semibold shadow-lg animate-fade-in whitespace-nowrap inline-flex items-center gap-3"
          >
            <span>{toast}</span>
            {undoSnapshot && (
              <button
                type="button"
                onClick={handleUndoDelete}
                className="px-2.5 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-white text-xs font-bold inline-flex items-center gap-1 transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{lang === 'fr' ? 'Annuler' : 'Undo'}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Print-only A4 Monthly PDF Statement */}
      <MonthlyPrintReport
        transactions={transactions}
        walletTransfers={walletTransfers}
        settings={settings}
        customCategories={customCategories}
        reportMonth={reportMonth}
      />
    </>
  );
}
