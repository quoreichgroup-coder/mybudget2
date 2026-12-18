import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Cloud,
  Code2,
  Cpu,
  Database,
  Download,
  Eye,
  EyeOff,
  FileCode,
  FileSpreadsheet,
  Globe,
  Lock,
  LogIn,
  LogOut,
  Moon,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Share,
  Shield,
  Smartphone,
  Sun,
  Tag,
  Target,
  Trash2,
  Upload,
  User as UserIcon,
  Zap,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  AppDataSnapshot,
  BudgetSettings,
  CategoryConfig,
  CustomIconName,
  Language,
  PaymentMethod,
  QuickPreset,
  ThemeMode,
  TransactionType,
} from '../types';
import {
  PAYMENT_METHODS,
  TRANSLATIONS,
  formatFCFA,
  getAllCategories,
  getCategoryLabel,
  getPaymentMethodLabel,
} from '../i18n';
import {
  ImportedBackupPayload,
  exportFullBackupToJSON,
  exportTransactionsToCSV,
  parseImportedBackupJSON,
} from '../utils/storage';
import {
  decryptBackupWithPassword,
  downloadEncryptedBackupFile,
  encryptBackupWithPassword,
  isEncryptedBackupPayload,
} from '../utils/cryptoBackup';
import {
  LocalAIModel,
  exportModelAsJSON,
  exportModelAsStandaloneJS,
  exportModelAsStandalonePython,
  parseImportedModelJSON,
  predictWithLocalModel,
} from '../utils/localAI';
import {
  CUSTOM_COLOR_OPTIONS,
  CUSTOM_ICON_OPTIONS,
  CategoryIcon,
  IconByName,
} from './CategoryIcon';
import { PWAInstallButton } from './PWAInstallButton';
import { IosInstallGuideModal } from './IosInstallGuideModal';

interface SettingsViewProps {
  snapshot: AppDataSnapshot;
  authUser: User | null;
  cloudSyncing: boolean;
  canMigrateLocalToCloud: boolean;
  onSignInWithGoogle: () => Promise<unknown>;
  onSignOut: () => Promise<void>;
  onMigrateLocalToCloud: () => Promise<void>;
  localAIModel: LocalAIModel;
  onRetrainLocalAI: () => void;
  onImportLocalAI: (model: LocalAIModel) => void;
  onChangeLanguage: (lang: Language) => void;
  onChangeTheme: (theme: ThemeMode) => void;
  onTogglePrivacy: () => void;
  onOpenPinSetup: () => void;
  onDisablePin: () => void;
  onLockNow: () => void;
  onChangeAutoLockMinutes: (minutes: number) => void;
  onOpenSmartImport: () => void;
  onUpdateMonthlyLimit: (limit: number) => void;
  onAddCustomCategory: (cat: Omit<CategoryConfig, 'id' | 'isCustom'>) => void;
  onDeleteCustomCategory: (id: string) => void;
  onAddQuickPreset: (preset: Omit<QuickPreset, 'id'>) => void;
  onDeleteQuickPreset: (id: string) => void;
  onImportBackup: (payload: ImportedBackupPayload) => void;
  onExportPdf: () => void;
  onRequestResetAll: () => void;
  onLoadSampleData: () => void;
  onNotify: (message: string) => void;
}

export function SettingsView({
  snapshot,
  authUser,
  cloudSyncing,
  canMigrateLocalToCloud,
  onSignInWithGoogle,
  onSignOut,
  onMigrateLocalToCloud,
  localAIModel,
  onRetrainLocalAI,
  onImportLocalAI,
  onChangeLanguage,
  onChangeTheme,
  onTogglePrivacy,
  onOpenPinSetup,
  onDisablePin,
  onLockNow,
  onChangeAutoLockMinutes,
  onOpenSmartImport,
  onUpdateMonthlyLimit,
  onAddCustomCategory,
  onDeleteCustomCategory,
  onAddQuickPreset,
  onDeleteQuickPreset,
  onImportBackup,
  onExportPdf,
  onRequestResetAll,
  onLoadSampleData,
  onNotify,
}: SettingsViewProps) {
  const { transactions, settings, customCategories, quickPresets } = snapshot;
  const lang = settings.language;
  const t = TRANSLATIONS[lang];

  const [limitInput, setLimitInput] = useState<string>(
    settings.monthlyExpenseLimit > 0 ? String(settings.monthlyExpenseLimit) : ''
  );

  useEffect(() => {
    setLimitInput(settings.monthlyExpenseLimit > 0 ? String(settings.monthlyExpenseLimit) : '');
  }, [settings.monthlyExpenseLimit]);
  const [iosGuideOpen, setIosGuideOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const aiModelInputRef = useRef<HTMLInputElement | null>(null);
  const [aiTestInput, setAiTestInput] = useState('');

  const aiTestPrediction = useMemo(
    () => (aiTestInput.trim().length >= 2 ? predictWithLocalModel(localAIModel, aiTestInput) : null),
    [localAIModel, aiTestInput]
  );

  // Custom Category Creator State
  const [catName, setCatName] = useState('');
  const [catType, setCatType] = useState<TransactionType>('expense');
  const [catColor, setCatColor] = useState(CUSTOM_COLOR_OPTIONS[0]);
  const [catIcon, setCatIcon] = useState<CustomIconName>('shopping');

  // Quick Preset Creator State
  const [presetTitle, setPresetTitle] = useState('');
  const [presetAmount, setPresetAmount] = useState('');
  const [presetCategory, setPresetCategory] = useState('food');
  const [presetWallet, setPresetWallet] = useState<PaymentMethod>('mobile_money');

  const allCategories = useMemo(() => getAllCategories(customCategories), [customCategories]);
  const expenseCategories = useMemo(
    () => allCategories.filter((c) => c.type === 'expense'),
    [allCategories]
  );

  const parsedLimit = Number(limitInput.replace(/\D/g, '')) || 0;

  const handleSaveLimit = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateMonthlyLimit(parsedLimit);
    onNotify(t.limitSaved);
  };

  const handleCreateCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = catName.trim();
    if (!clean) return;
    onAddCustomCategory({
      type: catType,
      labelFr: clean,
      labelEn: clean,
      color: catColor,
      icon: catIcon,
    });
    setCatName('');
  };

  const handleCreatePreset = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(presetAmount.replace(/\D/g, '')) || 0;
    if (!presetTitle.trim() || amt <= 0) return;
    onAddQuickPreset({
      type: 'expense',
      title: presetTitle.trim(),
      amount: amt,
      category: presetCategory,
      paymentMethod: presetWallet,
    });
    setPresetTitle('');
    setPresetAmount('');
  };

  // Encrypted Backup (AES-256-GCM) state
  const [vaultPassword, setVaultPassword] = useState('');
  const [vaultConfirm, setVaultConfirm] = useState('');
  const [vaultBusy, setVaultBusy] = useState(false);
  const [pendingEncryptedText, setPendingEncryptedText] = useState<string | null>(null);
  const [unlockPassword, setUnlockPassword] = useState('');
  const [unlockError, setUnlockError] = useState<string | null>(null);

  const handleExportEncrypted = async (e: React.FormEvent) => {
    e.preventDefault();
    if (vaultPassword.trim().length < 4) {
      onNotify(
        lang === 'fr'
          ? 'Choisissez un mot de passe d’au moins 4 caractères.'
          : 'Choose a password of at least 4 characters.'
      );
      return;
    }
    if (vaultPassword !== vaultConfirm) {
      onNotify(
        lang === 'fr'
          ? 'Les deux mots de passe ne correspondent pas.'
          : 'The two passwords do not match.'
      );
      return;
    }
    setVaultBusy(true);
    try {
      const encrypted = await encryptBackupWithPassword(snapshot, vaultPassword);
      downloadEncryptedBackupFile(encrypted);
      setVaultPassword('');
      setVaultConfirm('');
      onNotify(
        lang === 'fr'
          ? 'Sauvegarde chiffrée AES-256 téléchargée (.mybudget.json).'
          : 'AES-256 encrypted backup downloaded (.mybudget.json).'
      );
    } catch {
      onNotify(
        lang === 'fr'
          ? 'Impossible de chiffrer la sauvegarde sur ce navigateur.'
          : 'Unable to encrypt backup in this browser.'
      );
    } finally {
      setVaultBusy(false);
    }
  };

  const handleUnlockEncryptedBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingEncryptedText || !unlockPassword.trim()) return;
    setVaultBusy(true);
    setUnlockError(null);
    try {
      const imported = await decryptBackupWithPassword(pendingEncryptedText, unlockPassword);
      onImportBackup(imported);
      setPendingEncryptedText(null);
      setUnlockPassword('');
      onNotify(
        lang === 'fr'
          ? 'Sauvegarde chiffrée déverrouillée et restaurée.'
          : 'Encrypted backup unlocked and restored.'
      );
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      setUnlockError(
        code === 'WRONG_PASSWORD'
          ? lang === 'fr'
            ? 'Mot de passe incorrect. Veuillez réessayer.'
            : 'Incorrect password. Please try again.'
          : t.importError
      );
    } finally {
      setVaultBusy(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      if (isEncryptedBackupPayload(content)) {
        setPendingEncryptedText(content);
        setUnlockPassword('');
        setUnlockError(null);
      } else {
        const imported = parseImportedBackupJSON(content);
        if (!imported) {
          onNotify(t.importError);
        } else {
          onImportBackup(imported);
          onNotify(t.importSuccess);
        }
      }
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  const handleModelFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const imported = parseImportedModelJSON(content);
      if (!imported) {
        onNotify(
          lang === 'fr'
            ? 'Fichier de modèle IA invalide.'
            : 'Invalid AI model JSON file.'
        );
      } else {
        onImportLocalAI(imported);
      }
      if (aiModelInputRef.current) aiModelInputRef.current.value = '';
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
          {t.settingsTitle}
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.settingsSubtitle}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Account & Cloud Backend Sync */}
        <section className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              {authUser?.photoURL ? (
                <img
                  src={authUser.photoURL}
                  alt={authUser.displayName || 'Account'}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                />
              ) : (
                <span className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-[#0F3D91] dark:text-blue-300 flex items-center justify-center shrink-0">
                  {authUser ? <UserIcon className="w-5 h-5" /> : <Cloud className="w-5 h-5" />}
                </span>
              )}

              <div className="min-w-0">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                  {authUser
                    ? authUser.displayName || authUser.email || (lang === 'fr' ? 'Mon compte' : 'My account')
                    : lang === 'fr'
                      ? 'Compte & Synchronisation Cloud'
                      : 'Account & Cloud Sync'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                  {authUser
                    ? `${authUser.email ?? ''} · ${
                        lang === 'fr'
                          ? 'Données synchronisées en temps réel'
                          : 'Data synced in real time'
                      }`
                    : lang === 'fr'
                      ? 'Mode local actif. Connectez-vous avec Google pour synchroniser vos données sur tous vos appareils.'
                      : 'Local mode active. Sign in with Google to sync your budget across all your devices.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {authUser ? (
                <>
                  {canMigrateLocalToCloud && (
                    <button
                      type="button"
                      disabled={cloudSyncing}
                      onClick={() => void onMigrateLocalToCloud()}
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/50 border border-blue-200 dark:border-blue-800/70 text-xs font-bold text-[#0F3D91] dark:text-blue-300 inline-flex items-center gap-2 transition-colors whitespace-nowrap disabled:opacity-60"
                    >
                      <Upload className="w-4 h-4" />
                      <span>
                        {lang === 'fr'
                          ? 'Importer données locales'
                          : 'Import local data'}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={cloudSyncing}
                    onClick={() => void onSignOut()}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-orange-50 dark:bg-orange-950/40 hover:bg-orange-100 dark:hover:bg-orange-900/40 border border-orange-200 dark:border-orange-800/70 text-xs font-bold text-orange-700 dark:text-orange-300 inline-flex items-center gap-2 transition-colors whitespace-nowrap disabled:opacity-60"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>{lang === 'fr' ? 'Se déconnecter' : 'Log out'}</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={cloudSyncing}
                  onClick={() => void onSignInWithGoogle()}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0F3D91] hover:bg-[#1D4ED8] text-white text-xs font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap disabled:opacity-60"
                >
                  <LogIn className="w-4 h-4" />
                  <span>
                    {lang === 'fr' ? 'Se connecter avec Google' : 'Sign in with Google'}
                  </span>
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Appearance: Dark / Light Theme */}
        <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#0F3D91] dark:text-blue-300 flex items-center justify-center shrink-0">
              {settings.theme === 'dark' ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {t.appearanceSection}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {t.appearanceDesc}
              </p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onChangeTheme('light')}
              className={`min-h-[52px] px-4 py-3 rounded-xl border text-left flex items-center justify-between transition-all ${
                settings.theme === 'light'
                  ? 'bg-blue-50 border-[#1D4ED8] text-[#0F3D91]'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <span className="inline-flex items-center gap-2 text-sm font-bold">
                <Sun className="w-4 h-4" />
                <span>{t.themeLight}</span>
              </span>
              {settings.theme === 'light' && <Check className="w-4 h-4 shrink-0" />}
            </button>

            <button
              type="button"
              onClick={() => onChangeTheme('dark')}
              className={`min-h-[52px] px-4 py-3 rounded-xl border text-left flex items-center justify-between transition-all ${
                settings.theme === 'dark'
                  ? 'bg-blue-950/60 border-blue-500 text-blue-200'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <span className="inline-flex items-center gap-2 text-sm font-bold">
                <Moon className="w-4 h-4" />
                <span>{t.themeDark}</span>
              </span>
              {settings.theme === 'dark' && <Check className="w-4 h-4 shrink-0" />}
            </button>
          </div>
        </section>

        {/* Language Selection */}
        <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#0F3D91] dark:text-blue-300 flex items-center justify-center shrink-0">
              <Globe className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {t.languageSection}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {t.languageDesc}
              </p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onChangeLanguage('fr')}
              className={`min-h-[52px] px-4 py-3 rounded-xl border text-left flex items-center justify-between transition-all ${
                lang === 'fr'
                  ? 'bg-blue-50 dark:bg-blue-950/60 border-[#1D4ED8] text-[#0F3D91] dark:text-blue-200'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <div>
                <span className="block text-sm font-bold">Français</span>
                <span className="block text-xs opacity-75">FCFA (XOF / XAF)</span>
              </div>
              {lang === 'fr' && <Check className="w-4 h-4 shrink-0" />}
            </button>

            <button
              type="button"
              onClick={() => onChangeLanguage('en')}
              className={`min-h-[52px] px-4 py-3 rounded-xl border text-left flex items-center justify-between transition-all ${
                lang === 'en'
                  ? 'bg-blue-50 dark:bg-blue-950/60 border-[#1D4ED8] text-[#0F3D91] dark:text-blue-200'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <div>
                <span className="block text-sm font-bold">English</span>
                <span className="block text-xs opacity-75">FCFA (XOF / XAF)</span>
              </div>
              {lang === 'en' && <Check className="w-4 h-4 shrink-0" />}
            </button>
          </div>
        </section>

        {/* Security & Privacy (PIN Lock + Hide Balances) */}
        <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 space-y-5">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#0F3D91] dark:text-blue-300 flex items-center justify-center shrink-0">
              <Shield className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {t.pinSectionTitle}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {t.pinSectionDesc}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {settings.pinHash ? t.pinEnabledLabel : t.pinDisabledLabel}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onOpenPinSetup}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#0F3D91] hover:bg-[#1D4ED8] text-white text-xs font-bold whitespace-nowrap"
              >
                {settings.pinHash ? t.changePinBtn : t.setPinBtn}
              </button>
              {settings.pinHash && (
                <>
                  <button
                    type="button"
                    onClick={onLockNow}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>{t.lockNow}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onDisablePin}
                    className="min-h-[40px] px-3 py-2 rounded-xl bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 text-xs font-semibold whitespace-nowrap"
                  >
                    {t.removePinBtn}
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {settings.privacyMode ? t.privacyHide : t.privacyShow}
            </span>
            <button
              type="button"
              onClick={onTogglePrivacy}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-2 whitespace-nowrap"
            >
              {settings.privacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              <span>{settings.privacyMode ? t.privacyShow : t.privacyHide}</span>
            </button>
          </div>

          {settings.pinHash && (
            <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <label
                htmlFor="autolock-select"
                className="text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                {lang === 'fr' ? 'Verrouillage auto (inactivité)' : 'Auto-lock after inactivity'}
              </label>
              <select
                id="autolock-select"
                value={settings.autoLockMinutes}
                onChange={(e) => onChangeAutoLockMinutes(Number(e.target.value) || 0)}
                className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100"
              >
                <option value={0}>{lang === 'fr' ? 'Désactivé' : 'Off'}</option>
                <option value={2}>2 min</option>
                <option value={5}>5 min</option>
                <option value={15}>15 min</option>
              </select>
            </div>
          )}
        </section>

        {/* Global Monthly Expense Limit */}
        <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-orange-50 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
              <Target className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {t.budgetLimitSection}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {t.budgetLimitDesc}
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveLimit} className="mt-5 flex items-center gap-2.5">
            <div className="relative flex-1">
              <input
                type="text"
                inputMode="numeric"
                value={
                  parsedLimit > 0
                    ? new Intl.NumberFormat(lang === 'fr' ? 'fr-FR' : 'en-US').format(parsedLimit)
                    : ''
                }
                onChange={(e) => setLimitInput(e.target.value.replace(/\D/g, '').slice(0, 10))}
                placeholder={t.budgetLimitPlaceholder}
                className="w-full h-12 pl-4 pr-16 text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
              />
              <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500 dark:text-slate-400">
                FCFA
              </span>
            </div>
            <button
              type="submit"
              className="min-h-[48px] px-5 text-sm font-bold text-white bg-[#0F3D91] hover:bg-[#1D4ED8] rounded-xl transition-colors whitespace-nowrap"
            >
              {t.saveLimitBtn}
            </button>
          </form>
          {settings.monthlyExpenseLimit > 0 && (
            <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {formatFCFA(settings.monthlyExpenseLimit, lang, undefined, settings.privacyMode)}
            </p>
          )}
        </section>

        {/* Custom Categories Manager */}
        <section className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 space-y-5">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#0F3D91] dark:text-blue-300 flex items-center justify-center shrink-0">
              <Tag className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {t.customCategoriesTitle}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {t.customCategoriesDesc}
              </p>
            </div>
          </div>

          <form onSubmit={handleCreateCategory} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-5">
                <input
                  type="text"
                  maxLength={32}
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder={t.categoryNamePlaceholder}
                  className="w-full h-11 px-3.5 text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl"
                />
              </div>
              <div className="sm:col-span-4 grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl h-11">
                <button
                  type="button"
                  onClick={() => setCatType('expense')}
                  className={`rounded-lg text-xs font-bold ${
                    catType === 'expense'
                      ? 'bg-orange-600 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t.typeExpense}
                </button>
                <button
                  type="button"
                  onClick={() => setCatType('income')}
                  className={`rounded-lg text-xs font-bold ${
                    catType === 'income'
                      ? 'bg-[#0F3D91] text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t.typeIncome}
                </button>
              </div>
              <div className="sm:col-span-3">
                <button
                  type="submit"
                  className="w-full min-h-[44px] px-4 rounded-xl bg-[#0F3D91] hover:bg-[#1D4ED8] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>{t.addCategoryBtn}</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {CUSTOM_COLOR_OPTIONS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setCatColor(hex)}
                  aria-label={hex}
                  className={`w-7 h-7 rounded-full transition-transform ${
                    catColor === hex
                      ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white scale-110'
                      : ''
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
              <span className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-1" />
              {CUSTOM_ICON_OPTIONS.slice(0, 10).map((ic) => (
                <button
                  key={ic.id}
                  type="button"
                  onClick={() => setCatIcon(ic.id)}
                  title={lang === 'fr' ? ic.labelFr : ic.labelEn}
                  className={`w-9 h-9 rounded-lg flex items-center justify-center border transition-colors ${
                    catIcon === ic.id
                      ? 'bg-blue-50 dark:bg-blue-950 border-[#1D4ED8] text-[#0F3D91] dark:text-blue-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <IconByName name={ic.id} className="w-4 h-4" />
                </button>
              ))}
            </div>
          </form>

          {customCategories.length === 0 ? (
            <p className="text-xs text-slate-400 dark:text-slate-500">{t.noCustomCategories}</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              {customCategories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0"
                      style={{ backgroundColor: cat.color }}
                    >
                      <CategoryIcon
                        category={cat.id}
                        customCategories={customCategories}
                        className="w-4 h-4"
                      />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                        {cat.labelFr}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {cat.type === 'income' ? t.typeIncome : t.typeExpense}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteCustomCategory(cat.id)}
                    aria-label={t.deleteBtn}
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-orange-600 hover:bg-orange-50 dark:hover:bg-orange-950/40"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Quick Presets Manager */}
        <section className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-orange-50 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
              <Zap className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {t.managePresets}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {t.quickPresetsHint}
              </p>
            </div>
          </div>

          <form onSubmit={handleCreatePreset} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <input
              type="text"
              maxLength={40}
              value={presetTitle}
              onChange={(e) => setPresetTitle(e.target.value)}
              placeholder={lang === 'fr' ? 'Ex: Petit-déjeuner, Essence...' : 'e.g. Coffee, Fuel...'}
              className="sm:col-span-4 h-11 px-3.5 text-sm bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl"
            />
            <input
              type="text"
              inputMode="numeric"
              value={presetAmount}
              onChange={(e) => setPresetAmount(e.target.value.replace(/\D/g, '').slice(0, 9))}
              placeholder="2000"
              className="sm:col-span-2 h-11 px-3 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl"
            />
            <select
              value={presetCategory}
              onChange={(e) => setPresetCategory(e.target.value)}
              className="sm:col-span-2 h-11 px-2.5 text-xs bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl"
            >
              {expenseCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {lang === 'fr' ? c.labelFr : c.labelEn}
                </option>
              ))}
            </select>
            <select
              value={presetWallet}
              onChange={(e) => setPresetWallet(e.target.value as PaymentMethod)}
              className="sm:col-span-2 h-11 px-2.5 text-xs bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl"
            >
              {PAYMENT_METHODS.map((pm) => (
                <option key={pm.id} value={pm.id}>
                  {lang === 'fr' ? pm.labelFr : pm.labelEn}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="sm:col-span-2 min-h-[44px] px-3 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold whitespace-nowrap"
            >
              + {t.addTransactionBtn}
            </button>
          </form>

          {quickPresets.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              {quickPresets.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                      {p.title}
                    </p>
                    <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
                      {formatFCFA(p.amount, lang, undefined, settings.privacyMode)} ·{' '}
                      {getCategoryLabel(p.category, lang, customCategories)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteQuickPreset(p.id)}
                    aria-label={t.deleteBtn}
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-orange-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Local Portable AI Engine & Multi-Format Export */}
        <section className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#0F3D91] dark:text-blue-300 flex items-center justify-center shrink-0">
                <Cpu className="w-5 h-5" />
              </span>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {lang === 'fr'
                    ? 'Modèle IA local & Export portable'
                    : 'Local AI Model & Portable Export'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 max-w-2xl leading-relaxed">
                  {lang === 'fr'
                    ? 'Modèle Naive Bayes + Détecteur d’anomalies Z-Score entraîné localement sur vos transactions (100 % hors ligne). Exportez-le en JSON, JavaScript (.js) ou Python (.py) pour le réutiliser dans vos autres projets.'
                    : 'Naive Bayes classifier + Z-Score anomaly detector trained locally on your transactions (100% offline). Export it as JSON, standalone JavaScript (.js), or Python (.py) to reuse anywhere.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onRetrainLocalAI}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0F3D91] hover:bg-[#1D4ED8] text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-4 h-4" />
              <span>{lang === 'fr' ? 'Ré-entraîner' : 'Retrain now'}</span>
            </button>
          </div>

          {/* Model Metrics Strip */}
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 p-3.5">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                {lang === 'fr' ? 'Transactions apprises' : 'Learned records'}
              </span>
              <span className="mt-1 block text-lg font-extrabold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {localAIModel.trainedSamples}
              </span>
            </div>
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 p-3.5">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                {lang === 'fr' ? 'Vocabulaire (tokens)' : 'Vocabulary tokens'}
              </span>
              <span className="mt-1 block text-lg font-extrabold font-mono tabular-nums text-[#0F3D91] dark:text-blue-400">
                {localAIModel.vocabularySize}
              </span>
            </div>
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 p-3.5">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                {lang === 'fr' ? 'Classes actives' : 'Active classes'}
              </span>
              <span className="mt-1 block text-lg font-extrabold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {Object.keys(localAIModel.categories).length}
              </span>
            </div>
          </div>

          {/* Live Test Playground */}
          <div className="space-y-2.5">
            <label
              htmlFor="ai-playground-input"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              {lang === 'fr'
                ? 'Tester votre modèle local en direct'
                : 'Test your local model live'}
            </label>
            <input
              id="ai-playground-input"
              type="text"
              value={aiTestInput}
              onChange={(e) => setAiTestInput(e.target.value)}
              placeholder={
                lang === 'fr'
                  ? 'Ex: « Yango Plateau », « Senelec facture », « Salaire mensuel »...'
                  : 'e.g. "Uber airport", "Electricity bill", "Monthly salary"...'
              }
              className="w-full h-11 px-4 text-sm text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
            />
            {aiTestPrediction && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-700 dark:text-slate-200 px-3.5 py-2.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200/70 dark:border-blue-800/60">
                <span>
                  {lang === 'fr' ? 'Catégorie :' : 'Category:'}{' '}
                  <strong className="text-[#0F3D91] dark:text-blue-300">
                    {getCategoryLabel(aiTestPrediction.category, lang, customCategories)}
                  </strong>
                </span>
                <span>
                  · {lang === 'fr' ? 'Type :' : 'Type:'}{' '}
                  <strong>
                    {aiTestPrediction.type === 'income' ? t.typeIncome : t.typeExpense}
                  </strong>
                </span>
                <span>
                  · {lang === 'fr' ? 'Portefeuille :' : 'Wallet:'}{' '}
                  <strong>{getPaymentMethodLabel(aiTestPrediction.paymentMethod, lang)}</strong>
                </span>
                <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  ({Math.round(aiTestPrediction.confidence * 100)}%)
                </span>
              </div>
            )}
          </div>

          {/* Portable Multi-Format Export & Import Actions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                exportModelAsJSON(localAIModel);
                onNotify(
                  lang === 'fr'
                    ? 'Modèle IA exporté (.json).'
                    : 'AI model weights exported (.json).'
                );
              }}
              className="min-h-[46px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#1D4ED8] text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4 text-[#0F3D91] dark:text-blue-400" />
              <span>{lang === 'fr' ? 'Exporter poids (.json)' : 'Export Weights (.json)'}</span>
            </button>

            <button
              type="button"
              onClick={() => aiModelInputRef.current?.click()}
              className="min-h-[46px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#1D4ED8] text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <Upload className="w-4 h-4 text-[#0F3D91] dark:text-blue-400" />
              <span>{lang === 'fr' ? 'Importer modèle (.json)' : 'Import Model (.json)'}</span>
            </button>
            <input
              ref={aiModelInputRef}
              type="file"
              accept="application/json"
              onChange={handleModelFileChange}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => {
                exportModelAsStandaloneJS(localAIModel);
                onNotify(
                  lang === 'fr'
                    ? 'Module JavaScript autonome exporté (.js).'
                    : 'Standalone JavaScript AI module exported (.js).'
                );
              }}
              className="min-h-[46px] px-3.5 py-2 rounded-xl bg-orange-50 dark:bg-orange-950/40 hover:bg-orange-100 dark:hover:bg-orange-900/40 border border-orange-200 dark:border-orange-800/70 text-xs sm:text-sm font-bold text-orange-800 dark:text-orange-300 flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <FileCode className="w-4 h-4" />
              <span>{lang === 'fr' ? 'Exporter Module JS (.js)' : 'Export JS Module (.js)'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                exportModelAsStandalonePython(localAIModel);
                onNotify(
                  lang === 'fr'
                    ? 'Script Python 3 autonome exporté (.py).'
                    : 'Standalone Python 3 AI module exported (.py).'
                );
              }}
              className="min-h-[46px] px-3.5 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-900/50 border border-blue-200 dark:border-blue-800/70 text-xs sm:text-sm font-bold text-[#0F3D91] dark:text-blue-300 flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <Code2 className="w-4 h-4" />
              <span>{lang === 'fr' ? 'Exporter Python (.py)' : 'Export Python (.py)'}</span>
            </button>
          </div>
        </section>

        {/* Installable PWA & Offline Support (Android + iPhone / iPad Guide) */}
        <section className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-xl bg-orange-50 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
                <Smartphone className="w-5 h-5" />
              </span>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {lang === 'fr'
                    ? 'Installation sur smartphone (Android & iOS)'
                    : 'Smartphone Installation (Android & iOS)'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 max-w-xl leading-relaxed">
                  {lang === 'fr'
                    ? 'Installez MyBudget sur votre écran d’accueil pour un affichage natif plein écran et un accès complet hors connexion sur Android, iPhone et iPad.'
                    : 'Install MyBudget on your home screen for a native full-screen app experience and full offline access on Android, iPhone, and iPad.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <PWAInstallButton
                lang={lang}
                variant="card"
                onInstalled={() =>
                  onNotify(
                    lang === 'fr'
                      ? 'MyBudget installé sur votre appareil.'
                      : 'MyBudget installed on your device.'
                  )
                }
              />
              <button
                type="button"
                onClick={() => setIosGuideOpen(true)}
                className="min-h-[48px] px-4 py-2.5 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/80 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-950/80 text-[#0F3D91] dark:text-blue-300 text-sm font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <Share className="w-4 h-4" />
                <span>
                  {lang === 'fr' ? 'Guide iPhone & iPad (Safari)' : 'iPhone & iPad Guide (Safari)'}
                </span>
              </button>
            </div>
          </div>

          {/* Quick 3-step visual summary for iOS Safari */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 p-3.5">
              <span className="text-[11px] font-extrabold font-mono text-[#0F3D91] dark:text-blue-400">
                {lang === 'fr' ? 'ÉTAPE 1 · SAFARI' : 'STEP 1 · SAFARI'}
              </span>
              <p className="mt-1 text-xs font-semibold text-slate-800 dark:text-slate-100">
                {lang === 'fr'
                  ? 'Ouvrez MyBudget dans le navigateur Safari.'
                  : 'Open MyBudget directly in Safari.'}
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 p-3.5">
              <span className="text-[11px] font-extrabold font-mono text-orange-600 dark:text-orange-400">
                {lang === 'fr' ? 'ÉTAPE 2 · PARTAGER' : 'STEP 2 · SHARE'}
              </span>
              <p className="mt-1 text-xs font-semibold text-slate-800 dark:text-slate-100">
                {lang === 'fr'
                  ? 'Touchez l’icône Partager (carré avec flèche).'
                  : 'Tap the Share button (square with upward arrow).'}
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 p-3.5">
              <span className="text-[11px] font-extrabold font-mono text-emerald-700 dark:text-emerald-400">
                {lang === 'fr' ? 'ÉTAPE 3 · ÉCRAN D’ACCUEIL' : 'STEP 3 · HOME SCREEN'}
              </span>
              <p className="mt-1 text-xs font-semibold text-slate-800 dark:text-slate-100">
                {lang === 'fr'
                  ? 'Choisissez « Sur l’écran d’accueil » puis « Ajouter ».'
                  : 'Tap "Add to Home Screen", then confirm "Add".'}
              </p>
            </div>
          </div>

          <IosInstallGuideModal
            open={iosGuideOpen}
            lang={lang}
            onClose={() => setIosGuideOpen(false)}
            onCopiedLink={() =>
              onNotify(
                lang === 'fr'
                  ? 'Lien copié ! Collez-le dans Safari sur iPhone ou iPad.'
                  : 'Link copied! Paste it into Safari on iPhone or iPad.'
              )
            }
          />
        </section>

        {/* Local Storage Backup & Exports (PDF, CSV, Full JSON) */}
        <section className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#0F3D91] dark:text-blue-300 flex items-center justify-center shrink-0">
                <Database className="w-5 h-5" />
              </span>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {t.storageSection}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 max-w-xl leading-relaxed">
                  {t.storageInfo}
                </p>
              </div>
            </div>

            <div className="text-left sm:text-right shrink-0">
              <span className="text-xs text-slate-500 dark:text-slate-400 block">
                {t.storedRecords}
              </span>
              <span className="text-xl font-extrabold font-mono tabular-nums text-[#0F3D91] dark:text-blue-400">
                {transactions.length}
              </span>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <button
              type="button"
              onClick={onExportPdf}
              className="min-h-[48px] px-4 py-2.5 rounded-xl bg-[#0F3D91] hover:bg-[#1D4ED8] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              <span>{t.exportPdfBtn}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                exportTransactionsToCSV(transactions, lang, customCategories);
                onNotify(t.exportCsvSuccess);
              }}
              className="min-h-[48px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#1D4ED8] text-sm font-semibold text-slate-800 dark:text-slate-100 flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#0F3D91] dark:text-blue-400" />
              <span>{t.exportCsvBtn}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                exportFullBackupToJSON(snapshot);
                onNotify(t.exportJsonSuccess);
              }}
              className="min-h-[48px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#1D4ED8] text-sm font-semibold text-slate-800 dark:text-slate-100 flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4 text-[#0F3D91] dark:text-blue-400" />
              <span>{t.exportJsonBtn}</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[48px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#1D4ED8] text-sm font-semibold text-slate-800 dark:text-slate-100 flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <Upload className="w-4 h-4 text-[#0F3D91] dark:text-blue-400" />
              <span>{t.importJsonBtn}</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleFileChange}
              className="hidden"
            />

            <button
              type="button"
              onClick={onOpenSmartImport}
              className="min-h-[48px] px-4 py-2.5 rounded-xl border border-orange-300 dark:border-orange-800 bg-orange-50/70 dark:bg-orange-950/40 hover:bg-orange-100 dark:hover:bg-orange-900/40 text-sm font-bold text-orange-800 dark:text-orange-300 flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <Upload className="w-4 h-4" />
              <span>{lang === 'fr' ? 'Import SMS / CSV' : 'SMS / CSV Import'}</span>
            </button>

            <button
              type="button"
              onClick={onLoadSampleData}
              className="min-h-[48px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4 text-slate-500" />
              <span>{t.loadSampleBtn}</span>
            </button>
          </div>

          {/* Encrypted AES-256 Vault Export & Unlock Panel */}
          <div className="mt-5 pt-5 border-t border-slate-100 dark:border-slate-800 space-y-4">
            <div className="flex items-start gap-2.5">
              <Shield className="w-4 h-4 text-[#0F3D91] dark:text-blue-400 mt-0.5 shrink-0" />
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {lang === 'fr'
                    ? 'Sauvegarde chiffrée par mot de passe (AES-256 local)'
                    : 'Password-Encrypted Backup (Local AES-256)'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {lang === 'fr'
                    ? 'Chiffrez vos finances avant de les envoyer sur WhatsApp, Drive ou par e-mail. Pour restaurer un fichier chiffré, utilisez le bouton Importer JSON ci-dessus.'
                    : 'Encrypt your backup before saving it to Drive, WhatsApp, or email. Use the Import JSON button above to unlock and restore an encrypted file.'}
                </p>
              </div>
            </div>

            {pendingEncryptedText && (
              <form
                onSubmit={handleUnlockEncryptedBackup}
                className="rounded-2xl border border-blue-200 dark:border-blue-800 bg-blue-50/60 dark:bg-blue-950/40 p-4 space-y-3"
              >
                <p className="text-xs font-bold text-[#0F3D91] dark:text-blue-300">
                  {lang === 'fr'
                    ? 'Fichier chiffré détecté — saisissez le mot de passe pour restaurer :'
                    : 'Encrypted vault detected — enter password to restore:'}
                </p>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="password"
                    required
                    value={unlockPassword}
                    onChange={(e) => setUnlockPassword(e.target.value)}
                    placeholder={lang === 'fr' ? 'Mot de passe du coffre…' : 'Vault password…'}
                    className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    disabled={vaultBusy}
                    className="min-h-[44px] px-4 rounded-xl bg-[#0F3D91] hover:bg-[#1D4ED8] text-white text-sm font-bold whitespace-nowrap disabled:opacity-60"
                  >
                    {lang === 'fr' ? 'Déverrouiller & Restaurer' : 'Unlock & Restore'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingEncryptedText(null);
                      setUnlockPassword('');
                      setUnlockError(null);
                    }}
                    className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap"
                  >
                    {t.cancelBtn}
                  </button>
                </div>
                {unlockError && (
                  <p className="text-xs font-semibold text-red-600 dark:text-red-400">
                    {unlockError}
                  </p>
                )}
              </form>
            )}

            <form
              onSubmit={handleExportEncrypted}
              className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  {lang === 'fr' ? 'Mot de passe (min. 4 car.)' : 'Password (min. 4 chars)'}
                </label>
                <input
                  type="password"
                  value={vaultPassword}
                  onChange={(e) => setVaultPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  {lang === 'fr' ? 'Confirmer le mot de passe' : 'Confirm password'}
                </label>
                <input
                  type="password"
                  value={vaultConfirm}
                  onChange={(e) => setVaultConfirm(e.target.value)}
                  placeholder="••••••••"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <button
                type="submit"
                disabled={vaultBusy || vaultPassword.length < 4}
                className="min-h-[44px] px-4 rounded-xl bg-[#0F3D91] hover:bg-[#1D4ED8] disabled:opacity-50 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Lock className="w-4 h-4" />
                <span>
                  {lang === 'fr' ? 'Exporter chiffré (AES-256)' : 'Export Encrypted (AES-256)'}
                </span>
              </button>
            </form>
          </div>

          <div className="mt-5 pt-5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t.clearDemoHint}
            </span>
            <button
              type="button"
              onClick={onRequestResetAll}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-orange-50 dark:bg-orange-950/50 hover:bg-orange-100 dark:hover:bg-orange-900/50 text-orange-700 dark:text-orange-300 text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-4 h-4" />
              <span>{t.resetAllBtn}</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
