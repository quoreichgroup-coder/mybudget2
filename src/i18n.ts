import { CategoryConfig, CategoryId, Language, PaymentMethod, RecurringFrequency } from './types';

export const CATEGORIES: CategoryConfig[] = [
  // Income
  { id: 'salary', type: 'income', labelFr: 'Salaire', labelEn: 'Salary', color: '#0F3D91', icon: 'briefcase' },
  { id: 'freelance', type: 'income', labelFr: 'Freelance', labelEn: 'Freelance', color: '#1D4ED8', icon: 'laptop' },
  { id: 'business', type: 'income', labelFr: 'Commerce', labelEn: 'Business', color: '#0284C7', icon: 'store' },
  { id: 'gift', type: 'income', labelFr: 'Cadeau & Aide', labelEn: 'Gift & Bonus', color: '#0EA5E9', icon: 'gift' },
  { id: 'other_income', type: 'income', labelFr: 'Autre revenu', labelEn: 'Other Income', color: '#3B82F6', icon: 'wallet' },

  // Expenses (7 core categories)
  { id: 'food', type: 'expense', labelFr: 'Alimentation', labelEn: 'Food', color: '#F97316', icon: 'utensils' },
  { id: 'transport', type: 'expense', labelFr: 'Transport', labelEn: 'Transport', color: '#FB923C', icon: 'car' },
  { id: 'housing', type: 'expense', labelFr: 'Logement', labelEn: 'Housing', color: '#0F3D91', icon: 'home' },
  { id: 'health', type: 'expense', labelFr: 'Santé', labelEn: 'Health', color: '#EA580C', icon: 'heart' },
  { id: 'education', type: 'expense', labelFr: 'Éducation', labelEn: 'Education', color: '#2563EB', icon: 'graduation' },
  { id: 'leisure', type: 'expense', labelFr: 'Loisirs', labelEn: 'Leisure', color: '#0284C7', icon: 'sparkles' },
  { id: 'other_expense', type: 'expense', labelFr: 'Autres', labelEn: 'Other', color: '#64748B', icon: 'more' },
];

export function getAllCategories(customCategories: CategoryConfig[] = []): CategoryConfig[] {
  return [...CATEGORIES, ...customCategories];
}

export function getCategoryById(
  id: CategoryId,
  customCategories: CategoryConfig[] = []
): CategoryConfig {
  const all = getAllCategories(customCategories);
  return all.find((c) => c.id === id) ?? CATEGORIES[CATEGORIES.length - 1];
}

export function getCategoryLabel(
  id: CategoryId,
  lang: Language,
  customCategories: CategoryConfig[] = []
): string {
  const cat = getCategoryById(id, customCategories);
  return lang === 'fr' ? cat.labelFr : cat.labelEn;
}

export const PAYMENT_METHODS: {
  id: PaymentMethod;
  labelFr: string;
  labelEn: string;
  hintFr: string;
  hintEn: string;
  color: string;
}[] = [
  {
    id: 'mobile_money',
    labelFr: 'Mobile Money',
    labelEn: 'Mobile Money',
    hintFr: 'Wave, Orange, MTN, Moov',
    hintEn: 'Wave, Orange, MTN, Moov',
    color: '#EA580C',
  },
  {
    id: 'cash',
    labelFr: 'Espèces',
    labelEn: 'Cash',
    hintFr: 'Portefeuille physique',
    hintEn: 'Physical wallet',
    color: '#059669',
  },
  {
    id: 'transfer',
    labelFr: 'Banque / Virement',
    labelEn: 'Bank / Transfer',
    hintFr: 'Compte courant',
    hintEn: 'Checking account',
    color: '#0F3D91',
  },
  {
    id: 'card',
    labelFr: 'Carte bancaire',
    labelEn: 'Bank Card',
    hintFr: 'Visa, Mastercard, prépayée',
    hintEn: 'Visa, Mastercard, prepaid',
    color: '#0284C7',
  },
];

export function getPaymentMethodLabel(method: PaymentMethod, lang: Language): string {
  const found = PAYMENT_METHODS.find((m) => m.id === method);
  if (!found) return method;
  return lang === 'fr' ? found.labelFr : found.labelEn;
}

export function getFrequencyLabel(freq: RecurringFrequency, lang: Language): string {
  if (lang === 'fr') {
    if (freq === 'weekly') return 'Hebdomadaire';
    if (freq === 'yearly') return 'Annuelle';
    return 'Mensuelle';
  }
  if (freq === 'weekly') return 'Weekly';
  if (freq === 'yearly') return 'Yearly';
  return 'Monthly';
}

export function formatFCFA(
  amount: number,
  lang: Language,
  showSign?: '+' | '-',
  masked = false
): string {
  if (masked) {
    return '•••••• FCFA';
  }
  const absVal = Math.round(Math.abs(amount));
  const locale = lang === 'fr' ? 'fr-FR' : 'en-US';
  const formatted = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 0,
  }).format(absVal);

  const prefix = showSign ? `${showSign} ` : amount < 0 ? '- ' : '';
  return `${prefix}${formatted} FCFA`;
}

export function formatShortFCFA(amount: number, lang: Language, masked = false): string {
  if (masked) return '••••';
  const absVal = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (absVal >= 1_000_000) {
    const val = (absVal / 1_000_000).toFixed(1).replace(/\.0$/, '');
    return `${sign}${lang === 'fr' ? val.replace('.', ',') : val}M`;
  }
  if (absVal >= 1_000) {
    const val = Math.round(absVal / 1_000);
    return `${sign}${val}k`;
  }
  return `${sign}${Math.round(absVal)}`;
}

export function formatDateLocalized(dateStr: string, lang: Language): string {
  const [year, month, day] = dateStr.split('-').map(Number);
  if (!year || !month || !day) return dateStr;
  const date = new Date(year, month - 1, day);
  const locale = lang === 'fr' ? 'fr-FR' : 'en-US';
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatDateGroupHeader(dateStr: string, lang: Language): string {
  const today = new Date();
  const todayStr = toISODate(today);
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = toISODate(yesterday);

  if (dateStr === todayStr) {
    return lang === 'fr' ? "Aujourd'hui" : 'Today';
  }
  if (dateStr === yesterdayStr) {
    return lang === 'fr' ? 'Hier' : 'Yesterday';
  }

  const [year, month, day] = dateStr.split('-').map(Number);
  if (!year || !month || !day) return dateStr;
  const date = new Date(year, month - 1, day);
  const locale = lang === 'fr' ? 'fr-FR' : 'en-US';
  const formatted = new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function formatMonthLabel(yearMonth: string, lang: Language): string {
  const [year, month] = yearMonth.split('-').map(Number);
  if (!year || !month) return yearMonth;
  const date = new Date(year, month - 1, 1);
  const locale = lang === 'fr' ? 'fr-FR' : 'en-US';
  const str = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(date);
  return str.charAt(0).toUpperCase() + str.slice(1);
}

export function formatShortMonth(yearMonth: string, lang: Language): string {
  const [year, month] = yearMonth.split('-').map(Number);
  if (!year || !month) return yearMonth;
  const date = new Date(year, month - 1, 1);
  const locale = lang === 'fr' ? 'fr-FR' : 'en-US';
  const str = new Intl.DateTimeFormat(locale, { month: 'short' }).format(date);
  return str.replace('.', '').charAt(0).toUpperCase() + str.replace('.', '').slice(1);
}

export function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const TRANSLATIONS = {
  fr: {
    appName: 'MyBudget',
    navDashboard: 'Accueil',
    navPlanning: 'Plan',
    navHistory: 'Historique',
    navAnalytics: 'Analyses',
    navSettings: 'Réglages',
    addTransactionBtn: 'Ajouter',
    newTransactionTitle: 'Nouvelle transaction',
    editTransactionTitle: 'Modifier la transaction',
    availableBalance: 'Solde disponible',
    allTimeBalance: 'Tous portefeuilles confondus',
    totalIncome: 'Revenus',
    totalExpenses: 'Dépenses',
    thisMonth: 'Ce mois',
    allPeriods: 'Toutes périodes',
    addIncome: 'Ajouter un revenu',
    addExpense: 'Ajouter une dépense',
    quickIncome: '+ Revenu',
    quickExpense: '+ Dépense',
    monthlyBudget: 'Objectif mensuel de dépenses',
    budgetRemaining: 'restant sur votre budget mensuel',
    budgetExceeded: 'au-dessus de votre budget mensuel',
    budgetUsed: 'utilisé',
    budgetAlertTitle: 'Alerte : plafond mensuel de dépenses dépassé',
    budgetAlertNearTitle: 'Attention : plafond mensuel bientôt atteint',
    budgetAlertViewExpenses: 'Voir les dépenses',
    budgetAlertAdjustLimit: 'Ajuster le plafond',
    recentTransactions: 'Transactions récentes',
    seeAll: 'Tout voir',
    topSpendingCategories: 'Principales dépenses',
    savingsRate: "Taux d'épargne",
    netThisMonth: 'Solde net du mois',
    transactionsCount: 'opérations',
    transactionSingular: 'opération',

    // Quick Presets & Receipt Scan
    quickPresetsTitle: 'Saisie express',
    quickPresetsHint: 'Appuyez pour enregistrer en 1 clic',
    scanReceiptBtn: 'Scanner un reçu',
    scanningReceipt: 'Analyse du reçu...',
    scanSuccess: 'Reçu analysé — vérifiez et enregistrez.',
    managePresets: 'Raccourcis rapides',

    // Wallets & Transfers
    walletsTitle: 'Mes portefeuilles',
    transferBtn: 'Transférer',
    transferModalTitle: 'Transfert entre comptes',
    fromWalletLabel: 'Depuis le compte',
    toWalletLabel: 'Vers le compte',
    transferSameError: 'Choisissez deux comptes différents.',
    transferHistoryTitle: 'Derniers transferts internes',
    openingBalanceLabel: 'Solde initial',
    noTransfersYet: 'Aucun transfert interne enregistré.',

    // Planning (Category Budgets, Savings Goals, Recurring)
    planningTitle: 'Planification & Comptes',
    planningSubtitle: 'Portefeuilles, plafonds par catégorie, épargne et opérations automatiques',
    tabWallets: 'Portefeuilles',
    tabCategoryBudgets: 'Budgets',
    tabSavingsGoals: 'Épargne',
    tabRecurring: 'Récurrentes',

    categoryBudgetsTitle: 'Plafonds par catégorie (ce mois)',
    categoryBudgetsDesc: 'Fixez un budget mensuel par poste de dépense pour éviter les dépassements.',
    noLimitSet: 'Aucun plafond',
    editLimit: 'Définir',
    overLimitLabel: 'Dépassé',
    nearLimitLabel: 'Bientôt atteint',
    withinLimitLabel: 'Maîtrisé',

    savingsGoalsTitle: "Objectifs d'épargne",
    savingsGoalsDesc: 'Suivez vos cagnottes et alimentez vos projets étape par étape.',
    addGoalBtn: 'Nouvel objectif',
    goalNameLabel: "Nom de l'objectif",
    goalNamePlaceholder: 'Ex: Fonds d’urgence, Voyage, Moto...',
    goalTargetLabel: 'Montant cible (FCFA)',
    goalCurrentLabel: 'Déjà épargné (FCFA)',
    goalDeadlineLabel: 'Échéance (optionnel)',
    depositBtn: 'Alimenter',
    withdrawBtn: 'Retirer',
    goalCompleted: 'Objectif atteint',
    noGoalsTitle: "Aucun objectif d'épargne",
    noGoalsDesc: 'Créez votre première cagnotte en FCFA pour visualiser votre progression.',

    recurringTitle: 'Transactions récurrentes',
    recurringDesc: 'Automatisez vos salaires, loyers, forfaits et tontines.',
    addRecurringBtn: 'Nouvelle règle',
    dueNowBanner: 'opérations récurrentes échues à enregistrer',
    dueNowBannerSingular: 'opération récurrente échue à enregistrer',
    applyDueBtn: 'Enregistrer maintenant',
    applySingleBtn: 'Exécuter',
    frequencyLabel: 'Fréquence',
    nextDueLabel: 'Prochaine échéance',
    autoApplyLabel: 'Appliquer automatiquement à l’ouverture',
    noRecurringTitle: 'Aucune règle récurrente',
    noRecurringDesc: 'Programmez vos dépenses et revenus fixes pour gagner du temps chaque mois.',
    activeLabel: 'Active',
    pausedLabel: 'En pause',

    // Privacy, PIN, Dark Mode & PDF
    privacyShow: 'Afficher les montants',
    privacyHide: 'Masquer les montants',
    themeDark: 'Mode sombre',
    themeLight: 'Mode clair',
    lockNow: 'Verrouiller',
    pinSectionTitle: 'Sécurité & Confidentialité',
    pinSectionDesc: 'Protégez votre budget par un code PIN local à 4 chiffres et masquez les montants en public.',
    pinEnabledLabel: 'Code PIN actif sur cet appareil',
    pinDisabledLabel: 'Aucun code PIN configuré',
    setPinBtn: 'Activer le PIN',
    changePinBtn: 'Modifier le PIN',
    removePinBtn: 'Désactiver',
    pinEnterTitle: 'Déverrouiller MyBudget',
    pinEnterSubtitle: 'Saisissez votre code PIN à 4 chiffres',
    pinWrongError: 'Code PIN incorrect. Réessayez.',
    exportPdfBtn: 'Bilan mensuel (PDF)',
    exportPdfHint: 'Relevé A4 prêt à imprimer ou enregistrer en PDF',

    // Custom Categories
    customCategoriesTitle: 'Catégories personnalisées',
    customCategoriesDesc: 'Créez vos propres catégories avec icône et couleur (ex : Tontine, Internet, Famille).',
    addCategoryBtn: 'Ajouter la catégorie',
    categoryNamePlaceholder: 'Ex: Tontine, Forfait Internet...',
    noCustomCategories: 'Aucune catégorie personnalisée pour le moment.',

    // Form
    typeExpense: 'Dépense',
    typeIncome: 'Revenu',
    amountLabel: 'Montant (FCFA)',
    amountPlaceholder: 'Ex: 15 000',
    quickAmounts: 'Montants rapides',
    titleLabel: 'Libellé',
    titlePlaceholderExpense: 'Ex: Courses au marché, Carburant...',
    titlePlaceholderIncome: 'Ex: Salaire mensuel, Prestation...',
    categoryLabel: 'Catégorie',
    dateLabel: 'Date',
    paymentMethodLabel: 'Portefeuille / Moyen de paiement',
    noteLabel: 'Note (optionnel)',
    notePlaceholder: 'Détail supplémentaire...',
    saveBtn: 'Enregistrer',
    updateBtn: 'Mettre à jour',
    cancelBtn: 'Annuler',
    deleteBtn: 'Supprimer',
    amountError: 'Veuillez saisir un montant supérieur à 0 FCFA.',
    titleError: 'Veuillez saisir un libellé.',

    // History
    historyTitle: 'Historique des transactions',
    historySubtitle: 'Recherchez, filtrez et gérez vos revenus et dépenses',
    searchPlaceholder: 'Rechercher par description, catégorie ou note...',
    searchLabel: 'Rechercher une transaction',
    categoryFilterLabel: 'Filtrer par catégorie',
    walletFilterLabel: 'Filtrer par portefeuille',
    allWallets: 'Tous les portefeuilles',
    resultsFound: 'transactions trouvées',
    resultFoundSingular: 'transaction trouvée',
    filterAll: 'Tout',
    filterIncome: 'Revenus',
    filterExpense: 'Dépenses',
    allCategories: 'Toutes les catégories',
    allMonths: 'Tous les mois',
    filteredTotal: 'Solde filtré',
    noTransactionsTitle: 'Aucune transaction enregistrée',
    noTransactionsDesc: 'Commencez par ajouter un revenu ou une dépense pour suivre votre solde en FCFA.',
    noResultsTitle: 'Aucun résultat trouvé',
    noResultsDesc: 'Essayez de modifier vos filtres ou votre recherche.',
    resetFilters: 'Réinitialiser les filtres',
    addFirstTransaction: 'Ajouter une transaction',

    // Analytics
    analyticsTitle: 'Analyses financières',
    analyticsSubtitle: 'Visualisez vos flux en FCFA mois par mois, par catégorie et par portefeuille',
    cashflow6Months: 'Évolution sur 6 mois',
    categoryBreakdown: 'Répartition par catégorie',
    walletBreakdown: 'Répartition par portefeuille',
    monthlySummary: 'Bilan du mois',
    averageExpense: 'Dépense moyenne',
    largestExpense: 'Plus grosse dépense',
    noDataForChart: 'Ajoutez des transactions pour afficher vos graphiques.',

    // Settings
    settingsTitle: 'Préférences & Données locales',
    settingsSubtitle: 'Sauvegarde 100 % locale sur cet appareil, mode hors connexion complet',
    appearanceSection: 'Apparence',
    appearanceDesc: 'Choisissez le thème clair ou sombre adapté à votre confort visuel.',
    languageSection: 'Langue de l’interface',
    languageDesc: 'Basculez instantanément entre le français et l’anglais.',
    budgetLimitSection: 'Plafond mensuel global',
    budgetLimitDesc: 'Définissez une limite mensuelle globale en FCFA affichée sur l’accueil.',
    budgetLimitPlaceholder: 'Ex: 250 000',
    saveLimitBtn: 'Appliquer',
    limitSaved: 'Plafond mensuel mis à jour.',
    storageSection: 'Sauvegarde locale & Exports',
    storageInfo: 'Toutes vos données (transactions, budgets, objectifs, portefeuilles, catégories) sont enregistrées uniquement sur votre appareil.',
    storedRecords: 'Opérations enregistrées',
    exportCsvBtn: 'Exporter CSV',
    exportJsonBtn: 'Sauvegarder JSON',
    importJsonBtn: 'Importer JSON',
    clearDemoHint: 'Réinitialisation complète',
    resetAllBtn: 'Tout effacer',
    loadSampleBtn: 'Charger exemples',
    importSuccess: 'Sauvegarde complète importée.',
    importError: 'Fichier JSON invalide.',
    exportCsvSuccess: 'Fichier CSV téléchargé.',
    exportJsonSuccess: 'Sauvegarde JSON téléchargée.',

    // Dialogs & Toasts
    confirmDeleteTitle: 'Supprimer cette transaction ?',
    confirmDeleteDesc: 'Cette action retirera définitivement cette opération de votre historique et recalculera vos soldes.',
    confirmResetTitle: 'Effacer toutes les données ?',
    confirmResetDesc: 'Toutes vos transactions, budgets par catégorie, objectifs, transferts et règles récurrentes seront supprimés.',
    confirmBtn: 'Confirmer',
    toastAdded: 'Transaction enregistrée.',
    toastUpdated: 'Transaction mise à jour.',
    toastDeleted: 'Transaction supprimée.',
    toastCleared: 'Toutes les données ont été effacées.',
    toastSampleLoaded: 'Exemples chargés avec succès.',
    toastTransferSaved: 'Transfert entre comptes enregistré.',
    toastRecurringApplied: 'Opération récurrente enregistrée.',
    demoBannerText: 'Données d’exemple chargées pour découvrir toutes les fonctions.',
    clearDemoAction: 'Partir de zéro',
  },
  en: {
    appName: 'MyBudget',
    navDashboard: 'Home',
    navPlanning: 'Plan',
    navHistory: 'History',
    navAnalytics: 'Insights',
    navSettings: 'Settings',
    addTransactionBtn: 'Add',
    newTransactionTitle: 'New Transaction',
    editTransactionTitle: 'Edit Transaction',
    availableBalance: 'Available Balance',
    allTimeBalance: 'Combined across all wallets',
    totalIncome: 'Income',
    totalExpenses: 'Expenses',
    thisMonth: 'This month',
    allPeriods: 'All time',
    addIncome: 'Add Income',
    addExpense: 'Add Expense',
    quickIncome: '+ Income',
    quickExpense: '+ Expense',
    monthlyBudget: 'Monthly Expense Budget',
    budgetRemaining: 'left in your monthly budget',
    budgetExceeded: 'over your monthly budget',
    budgetUsed: 'used',
    budgetAlertTitle: 'Alert: Monthly expense limit exceeded',
    budgetAlertNearTitle: 'Heads up: Approaching monthly expense limit',
    budgetAlertViewExpenses: 'View Expenses',
    budgetAlertAdjustLimit: 'Adjust Limit',
    recentTransactions: 'Recent Transactions',
    seeAll: 'View all',
    topSpendingCategories: 'Top Spending',
    savingsRate: 'Savings Rate',
    netThisMonth: 'Monthly Net',
    transactionsCount: 'entries',
    transactionSingular: 'entry',

    // Quick Presets & Receipt Scan
    quickPresetsTitle: 'Quick Log',
    quickPresetsHint: 'Tap to log in 1 click',
    scanReceiptBtn: 'Scan Receipt',
    scanningReceipt: 'Reading receipt...',
    scanSuccess: 'Receipt scanned — review and save.',
    managePresets: 'Quick Shortcuts',

    // Wallets & Transfers
    walletsTitle: 'My Wallets',
    transferBtn: 'Transfer',
    transferModalTitle: 'Transfer Between Accounts',
    fromWalletLabel: 'From account',
    toWalletLabel: 'To account',
    transferSameError: 'Please select two different accounts.',
    transferHistoryTitle: 'Recent Internal Transfers',
    openingBalanceLabel: 'Opening balance',
    noTransfersYet: 'No internal transfers recorded yet.',

    // Planning
    planningTitle: 'Planning & Accounts',
    planningSubtitle: 'Wallets, category limits, savings goals, and recurring rules',
    tabWallets: 'Wallets',
    tabCategoryBudgets: 'Budgets',
    tabSavingsGoals: 'Savings',
    tabRecurring: 'Recurring',

    categoryBudgetsTitle: 'Category Budgets (this month)',
    categoryBudgetsDesc: 'Set monthly spending ceilings per category to stay on track.',
    noLimitSet: 'No limit',
    editLimit: 'Set limit',
    overLimitLabel: 'Exceeded',
    nearLimitLabel: 'Almost full',
    withinLimitLabel: 'On track',

    savingsGoalsTitle: 'Savings Goals',
    savingsGoalsDesc: 'Track your dedicated pots and contribute step by step.',
    addGoalBtn: 'New Goal',
    goalNameLabel: 'Goal name',
    goalNamePlaceholder: 'e.g. Emergency Fund, Travel, Bike...',
    goalTargetLabel: 'Target amount (FCFA)',
    goalCurrentLabel: 'Already saved (FCFA)',
    goalDeadlineLabel: 'Target date (optional)',
    depositBtn: 'Add funds',
    withdrawBtn: 'Withdraw',
    goalCompleted: 'Goal reached',
    noGoalsTitle: 'No savings goals yet',
    noGoalsDesc: 'Create your first FCFA savings goal to track progress over time.',

    recurringTitle: 'Recurring Transactions',
    recurringDesc: 'Automate salaries, rent, subscriptions, and regular contributions.',
    addRecurringBtn: 'New Rule',
    dueNowBanner: 'recurring entries are due now',
    dueNowBannerSingular: 'recurring entry is due now',
    applyDueBtn: 'Log due entries',
    applySingleBtn: 'Run now',
    frequencyLabel: 'Frequency',
    nextDueLabel: 'Next due date',
    autoApplyLabel: 'Auto-apply due entries on launch',
    noRecurringTitle: 'No recurring rules yet',
    noRecurringDesc: 'Schedule fixed income and bills to save time every month.',
    activeLabel: 'Active',
    pausedLabel: 'Paused',

    // Privacy, PIN, Dark Mode & PDF
    privacyShow: 'Show amounts',
    privacyHide: 'Hide amounts',
    themeDark: 'Dark mode',
    themeLight: 'Light mode',
    lockNow: 'Lock app',
    pinSectionTitle: 'Security & Privacy',
    pinSectionDesc: 'Protect your budget with a local 4-digit PIN and hide balances in public.',
    pinEnabledLabel: '4-digit PIN lock active on this device',
    pinDisabledLabel: 'No PIN configured',
    setPinBtn: 'Enable PIN',
    changePinBtn: 'Change PIN',
    removePinBtn: 'Disable',
    pinEnterTitle: 'Unlock MyBudget',
    pinEnterSubtitle: 'Enter your 4-digit PIN code',
    pinWrongError: 'Incorrect PIN. Please try again.',
    exportPdfBtn: 'Monthly Report (PDF)',
    exportPdfHint: 'A4 statement ready to print or save as PDF',

    // Custom Categories
    customCategoriesTitle: 'Custom Categories',
    customCategoriesDesc: 'Create your own categories with custom icons and colors.',
    addCategoryBtn: 'Add category',
    categoryNamePlaceholder: 'e.g. Internet Plan, Family Support...',
    noCustomCategories: 'No custom categories created yet.',

    // Form
    typeExpense: 'Expense',
    typeIncome: 'Income',
    amountLabel: 'Amount (FCFA)',
    amountPlaceholder: 'e.g. 15,000',
    quickAmounts: 'Quick amounts',
    titleLabel: 'Description',
    titlePlaceholderExpense: 'e.g. Market groceries, Fuel...',
    titlePlaceholderIncome: 'e.g. Monthly salary, Client project...',
    categoryLabel: 'Category',
    dateLabel: 'Date',
    paymentMethodLabel: 'Wallet / Payment Method',
    noteLabel: 'Note (optional)',
    notePlaceholder: 'Additional detail...',
    saveBtn: 'Save',
    updateBtn: 'Update',
    cancelBtn: 'Cancel',
    deleteBtn: 'Delete',
    amountError: 'Please enter an amount greater than 0 FCFA.',
    titleError: 'Please enter a description.',

    // History
    historyTitle: 'Transaction History',
    historySubtitle: 'Search, filter, and manage your income and expenses',
    searchPlaceholder: 'Search by description, category, or note...',
    searchLabel: 'Search transactions',
    categoryFilterLabel: 'Filter by category',
    walletFilterLabel: 'Filter by wallet',
    allWallets: 'All wallets',
    resultsFound: 'matching transactions',
    resultFoundSingular: 'matching transaction',
    filterAll: 'All',
    filterIncome: 'Income',
    filterExpense: 'Expenses',
    allCategories: 'All categories',
    allMonths: 'All months',
    filteredTotal: 'Filtered Net',
    noTransactionsTitle: 'No transactions yet',
    noTransactionsDesc: 'Start by adding an income or expense to track your balance in FCFA.',
    noResultsTitle: 'No matching transactions',
    noResultsDesc: 'Try adjusting your filters or search query.',
    resetFilters: 'Reset filters',
    addFirstTransaction: 'Add Transaction',

    // Analytics
    analyticsTitle: 'Financial Insights',
    analyticsSubtitle: 'Track your FCFA cashflow by month, category, and wallet',
    cashflow6Months: '6-Month Cashflow',
    categoryBreakdown: 'Category Breakdown',
    walletBreakdown: 'Wallet Distribution',
    monthlySummary: 'Monthly Summary',
    averageExpense: 'Average Expense',
    largestExpense: 'Largest Expense',
    noDataForChart: 'Add transactions to view your charts.',

    // Settings
    settingsTitle: 'Preferences & Local Data',
    settingsSubtitle: '100% local storage on this device, full offline support',
    appearanceSection: 'Appearance',
    appearanceDesc: 'Choose light or dark mode for comfortable day and night reading.',
    languageSection: 'Interface Language',
    languageDesc: 'Switch instantly between French and English.',
    budgetLimitSection: 'Overall Monthly Target',
    budgetLimitDesc: 'Set an overall monthly FCFA expense cap displayed on the dashboard.',
    budgetLimitPlaceholder: 'e.g. 250,000',
    saveLimitBtn: 'Apply',
    limitSaved: 'Monthly target updated.',
    storageSection: 'Local Backup & Exports',
    storageInfo: 'All your data (transactions, budgets, goals, wallets, custom categories) stays strictly on your device.',
    storedRecords: 'Saved records',
    exportCsvBtn: 'Export CSV',
    exportJsonBtn: 'Backup JSON',
    importJsonBtn: 'Import JSON',
    clearDemoHint: 'Full Reset',
    resetAllBtn: 'Clear All',
    loadSampleBtn: 'Load Samples',
    importSuccess: 'Full backup imported successfully.',
    importError: 'Invalid JSON backup file.',
    exportCsvSuccess: 'CSV file downloaded.',
    exportJsonSuccess: 'JSON backup downloaded.',

    // Dialogs & Toasts
    confirmDeleteTitle: 'Delete this transaction?',
    confirmDeleteDesc: 'This will permanently remove the entry from your history and recalculate your wallet balances.',
    confirmResetTitle: 'Erase all local data?',
    confirmResetDesc: 'All transactions, category budgets, goals, transfers, and recurring rules will be permanently removed.',
    confirmBtn: 'Confirm',
    toastAdded: 'Transaction saved.',
    toastUpdated: 'Transaction updated.',
    toastDeleted: 'Transaction deleted.',
    toastCleared: 'All data cleared.',
    toastSampleLoaded: 'Sample data loaded.',
    toastTransferSaved: 'Account transfer recorded.',
    toastRecurringApplied: 'Recurring transaction recorded.',
    demoBannerText: 'Sample data loaded so you can explore every feature right away.',
    clearDemoAction: 'Start from zero',
  },
} as const;
