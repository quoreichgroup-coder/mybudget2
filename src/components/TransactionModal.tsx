import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Camera, Cpu, Loader2, Trash2, X } from 'lucide-react';
import {
  BudgetProject,
  CategoryConfig,
  CategoryId,
  Language,
  PaymentMethod,
  Transaction,
  TransactionType,
} from '../types';
import {
  PAYMENT_METHODS,
  TRANSLATIONS,
  formatFCFA,
  getAllCategories,
  getCategoryLabel,
  getPaymentMethodLabel,
  toISODate,
} from '../i18n';
import { LocalAIModel, ParsedNaturalEntry, predictWithLocalModel } from '../utils/localAI';
import { CategoryIcon } from './CategoryIcon';

interface TransactionModalProps {
  open: boolean;
  lang: Language;
  initialType: TransactionType;
  editingTransaction: Transaction | null;
  initialDraft?: ParsedNaturalEntry | null;
  initialProjectId?: string;
  projects: BudgetProject[];
  customCategories: CategoryConfig[];
  localAIModel: LocalAIModel;
  autoTriggerScan?: boolean;
  onClose: () => void;
  onSave: (tx: Omit<Transaction, 'id' | 'createdAt'>, existingId?: string) => void;
  onRequestDelete?: (tx: Transaction) => void;
  onNotify?: (message: string) => void;
}

const QUICK_AMOUNTS = [1000, 5000, 10000, 25000, 50000];

async function compressImageToBase64(file: File): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('File read failed'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image'));
      img.onload = () => {
        const maxDim = 1280;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        resolve({
          base64: dataUrl.replace(/^data:image\/jpeg;base64,/, ''),
          mimeType: 'image/jpeg',
        });
      };
      img.src = typeof reader.result === 'string' ? reader.result : '';
    };
    reader.readAsDataURL(file);
  });
}

export function TransactionModal({
  open,
  lang,
  initialType,
  editingTransaction,
  initialDraft = null,
  initialProjectId = '',
  projects,
  customCategories,
  localAIModel,
  autoTriggerScan = false,
  onClose,
  onSave,
  onRequestDelete,
  onNotify,
}: TransactionModalProps) {
  const t = TRANSLATIONS[lang];
  const allCategories = useMemo(() => getAllCategories(customCategories), [customCategories]);

  const [type, setType] = useState<TransactionType>(initialType);
  const [amountInput, setAmountInput] = useState<string>('');
  const [title, setTitle] = useState<string>('');
  const [category, setCategory] = useState<CategoryId>(
    initialType === 'income' ? 'salary' : 'food'
  );
  const [date, setDate] = useState<string>(toISODate(new Date()));
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('mobile_money');
  const [projectId, setProjectId] = useState<string>('');
  const [note, setNote] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);

  // Offline Multi-Currency Converter (EUR fixed parity 655.957, USD customizable)
  const [inputCurrency, setInputCurrency] = useState<'FCFA' | 'EUR' | 'USD'>('FCFA');
  const [foreignAmount, setForeignAmount] = useState<string>('');
  const [usdRate, setUsdRate] = useState<number>(610);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setScanning(false);
    setInputCurrency('FCFA');
    setForeignAmount('');
    if (editingTransaction) {
      setType(editingTransaction.type);
      setAmountInput(String(editingTransaction.amount));
      setTitle(editingTransaction.title);
      setCategory(editingTransaction.category);
      setDate(editingTransaction.date);
      setPaymentMethod(editingTransaction.paymentMethod);
      setProjectId(editingTransaction.projectId ?? '');
      setNote(editingTransaction.note ?? '');
    } else if (initialDraft) {
      setType(initialDraft.type);
      setAmountInput(String(initialDraft.amount));
      setTitle(initialDraft.title);
      setCategory(initialDraft.category);
      setDate(initialDraft.date);
      setPaymentMethod(initialDraft.paymentMethod);
      setProjectId(initialProjectId || '');
      setNote('');
    } else {
      setType(initialType);
      setAmountInput('');
      setTitle('');
      setCategory(initialType === 'income' ? 'salary' : 'food');
      setDate(toISODate(new Date()));
      setPaymentMethod('mobile_money');
      setProjectId(initialProjectId || '');
      setNote('');
      if (autoTriggerScan) {
        window.setTimeout(() => fileInputRef.current?.click(), 180);
      }
    }
  }, [open, editingTransaction, initialDraft, initialProjectId, initialType, autoTriggerScan]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const aiSuggestion = useMemo(() => {
    if (title.trim().length < 2) return null;
    return predictWithLocalModel(localAIModel, title, type);
  }, [localAIModel, title, type]);

  if (!open) return null;

  const filteredCategories = allCategories.filter((c) => c.type === type);
  const parsedAmount = Number(amountInput.replace(/\D/g, '')) || 0;

  const handleTypeSwitch = (nextType: TransactionType) => {
    setType(nextType);
    const validForType = allCategories.some((c) => c.id === category && c.type === nextType);
    if (!validForType) {
      setCategory(nextType === 'income' ? 'salary' : 'food');
    }
  };

  const handleQuickAdd = (delta: number) => {
    const next = parsedAmount + delta;
    setAmountInput(String(next));
    setError(null);
  };

  const handleReceiptSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (fileInputRef.current) fileInputRef.current.value = '';

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setError(
        lang === 'fr'
          ? 'Connexion Internet requise pour scanner un reçu.'
          : 'Internet connection required to scan a receipt.'
      );
      return;
    }

    setScanning(true);
    setError(null);
    try {
      const { base64, mimeType } = await compressImageToBase64(file);
      const response = await fetch('/api/scan-receipt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: base64,
          mimeType,
          lang,
          categories: allCategories.map((c) => ({
            id: c.id,
            label: lang === 'fr' ? c.labelFr : c.labelEn,
            type: c.type,
          })),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || 'Scan failed');
      }

      if (data.type === 'income' || data.type === 'expense') setType(data.type);
      if (typeof data.amount === 'number' && data.amount > 0) setAmountInput(String(data.amount));
      if (typeof data.title === 'string' && data.title) setTitle(data.title);
      if (typeof data.category === 'string' && data.category) setCategory(data.category);
      if (typeof data.date === 'string' && data.date) setDate(data.date);
      if (
        data.paymentMethod === 'mobile_money' ||
        data.paymentMethod === 'cash' ||
        data.paymentMethod === 'card' ||
        data.paymentMethod === 'transfer'
      ) {
        setPaymentMethod(data.paymentMethod);
      }
      if (typeof data.note === 'string' && data.note) setNote(data.note);

      if (onNotify) onNotify(t.scanSuccess);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : lang === 'fr'
            ? 'Impossible de lire ce reçu.'
            : 'Unable to read this receipt.';
      setError(msg);
    } finally {
      setScanning(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedAmount <= 0) {
      setError(t.amountError);
      return;
    }
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError(t.titleError);
      return;
    }

    onSave(
      {
        type,
        amount: parsedAmount,
        title: cleanTitle,
        category,
        date: date || toISODate(new Date()),
        paymentMethod,
        projectId: projectId || undefined,
        note: note.trim() || undefined,
      },
      editingTransaction?.id
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs sm:p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xl max-h-[92vh] flex flex-col overflow-hidden animate-sheet-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-5 sm:px-6 pt-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <h2 id="tx-modal-title" className="text-lg font-bold text-slate-900 dark:text-slate-100">
            {editingTransaction ? t.editTransactionTitle : t.newTransactionTitle}
          </h2>
          <div className="flex items-center gap-1.5">
            {!editingTransaction && (
              <>
                <button
                  type="button"
                  disabled={scanning}
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-[#0F3D91] dark:text-blue-300 text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-60"
                >
                  {scanning ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Camera className="w-4 h-4" />
                  )}
                  <span>{scanning ? t.scanningReceipt : t.scanReceiptBtn}</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleReceiptSelected}
                  className="hidden"
                />
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={t.cancelBtn}
              className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto px-5 sm:px-6 py-5 space-y-5">
          {/* Segmented Type Selector */}
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => handleTypeSwitch('expense')}
              className={`min-h-[44px] flex items-center justify-center gap-2 rounded-lg text-sm font-semibold transition-all whitespace-nowrap ${
                type === 'expense'
                  ? 'bg-orange-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <ArrowUpRight className="w-4 h-4" />
              <span>{t.typeExpense}</span>
            </button>
            <button
              type="button"
              onClick={() => handleTypeSwitch('income')}
              className={`min-h-[44px] flex items-center justify-center gap-2 rounded-lg text-sm font-semibold transition-all whitespace-nowrap ${
                type === 'income'
                  ? 'bg-[#0F3D91] text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <ArrowDownLeft className="w-4 h-4" />
              <span>{t.typeIncome}</span>
            </button>
          </div>

          {/* Amount Input + Offline EUR/USD -> FCFA Converter */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="tx-amount"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                {t.amountLabel}
              </label>
              <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
                {(['FCFA', 'EUR', 'USD'] as const).map((cur) => (
                  <button
                    key={cur}
                    type="button"
                    onClick={() => {
                      setInputCurrency(cur);
                      if (cur === 'FCFA') {
                        setForeignAmount('');
                      } else if (parsedAmount > 0) {
                        const rate = cur === 'EUR' ? 655.957 : usdRate;
                        setForeignAmount((parsedAmount / rate).toFixed(2));
                      }
                    }}
                    className={`px-2 py-0.5 text-[11px] font-bold rounded-md transition-colors ${
                      inputCurrency === cur
                        ? 'bg-[#0F3D91] text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {cur}
                  </button>
                ))}
              </div>
            </div>

            {inputCurrency !== 'FCFA' && (
              <div className="mb-2.5 p-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/35 border border-blue-200/70 dark:border-blue-800/60 space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={foreignAmount}
                    onChange={(e) => {
                      const val = e.target.value.replace(/[^0-9.,]/g, '');
                      setForeignAmount(val);
                      const num = parseFloat(val.replace(',', '.')) || 0;
                      const rate = inputCurrency === 'EUR' ? 655.957 : usdRate;
                      setAmountInput(num > 0 ? String(Math.round(num * rate)) : '');
                      setError(null);
                    }}
                    placeholder={inputCurrency === 'EUR' ? 'Ex: 14.99 EUR' : 'Ex: 25.00 USD'}
                    className="flex-1 h-10 px-3 text-sm font-bold font-mono tabular-nums bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                  />
                  <span className="text-xs font-bold text-[#0F3D91] dark:text-blue-300 shrink-0">
                    {inputCurrency} → FCFA
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                  <span>
                    {inputCurrency === 'EUR'
                      ? '1 EUR = 655,957 FCFA (fixe)'
                      : `1 USD = ${usdRate} FCFA`}
                  </span>
                  {inputCurrency === 'USD' && (
                    <label className="inline-flex items-center gap-1.5">
                      <span>{lang === 'fr' ? 'Taux :' : 'Rate:'}</span>
                      <input
                        type="number"
                        min={100}
                        max={2000}
                        value={usdRate}
                        onChange={(e) => {
                          const r = Math.max(100, Number(e.target.value) || 610);
                          setUsdRate(r);
                          const num = parseFloat(foreignAmount.replace(',', '.')) || 0;
                          if (num > 0) setAmountInput(String(Math.round(num * r)));
                        }}
                        className="w-16 h-7 px-1.5 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md"
                      />
                    </label>
                  )}
                </div>
              </div>
            )}

            <div className="relative">
              <input
                id="tx-amount"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={
                  parsedAmount > 0
                    ? new Intl.NumberFormat(lang === 'fr' ? 'fr-FR' : 'en-US').format(parsedAmount)
                    : ''
                }
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, '').slice(0, 11);
                  setAmountInput(digits);
                  setInputCurrency('FCFA');
                  setError(null);
                }}
                placeholder={t.amountPlaceholder}
                className="w-full h-14 pl-4 pr-20 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:bg-white dark:focus:bg-slate-800 focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-500/20 transition-all"
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-500 dark:text-slate-400 pointer-events-none">
                FCFA
              </span>
            </div>

            {/* Quick FCFA amount buttons */}
            <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
              {QUICK_AMOUNTS.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => handleQuickAdd(val)}
                  className="min-h-[36px] px-2.5 py-1 text-xs font-semibold font-mono tabular-nums rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/60 text-slate-700 dark:text-slate-200 hover:text-[#0F3D91] dark:hover:text-blue-300 border border-transparent hover:border-blue-200 dark:hover:border-blue-800 transition-colors whitespace-nowrap shrink-0"
                >
                  +{new Intl.NumberFormat(lang === 'fr' ? 'fr-FR' : 'en-US').format(val)}
                </button>
              ))}
            </div>
          </div>

          {/* Description */}
          <div>
            <label
              htmlFor="tx-title"
              className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
            >
              {t.titleLabel}
            </label>
            <input
              id="tx-title"
              type="text"
              maxLength={80}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setError(null);
              }}
              placeholder={
                type === 'income' ? t.titlePlaceholderIncome : t.titlePlaceholderExpense
              }
              className="w-full h-12 px-4 text-sm font-medium text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:bg-white dark:focus:bg-slate-800 focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-500/20 transition-all"
            />
            {aiSuggestion &&
              (aiSuggestion.category !== category || aiSuggestion.paymentMethod !== paymentMethod) && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200/70 dark:border-blue-800/60">
                  <div className="flex items-center gap-2 min-w-0 text-xs text-slate-700 dark:text-slate-200">
                    <Cpu className="w-3.5 h-3.5 text-[#0F3D91] dark:text-blue-400 shrink-0" />
                    <span className="truncate">
                      {lang === 'fr' ? 'IA locale :' : 'Local AI:'}{' '}
                      <strong className="text-slate-900 dark:text-white">
                        {getCategoryLabel(aiSuggestion.category, lang, customCategories)}
                      </strong>{' '}
                      · {getPaymentMethodLabel(aiSuggestion.paymentMethod, lang)}{' '}
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        ({Math.round(aiSuggestion.confidence * 100)}%)
                      </span>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCategory(aiSuggestion.category);
                      setPaymentMethod(aiSuggestion.paymentMethod);
                    }}
                    className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#0F3D91] hover:bg-[#1D4ED8] text-white text-xs font-bold whitespace-nowrap"
                  >
                    {lang === 'fr' ? 'Appliquer' : 'Apply'}
                  </button>
                </div>
              )}
          </div>

          {/* Category Grid */}
          <div>
            <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">
              {t.categoryLabel}
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {filteredCategories.map((cat) => {
                const isSelected = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-left flex items-center gap-2.5 transition-all ${
                      isSelected
                        ? type === 'income'
                          ? 'bg-blue-50 dark:bg-blue-950/60 border-[#1D4ED8] text-[#0F3D91] dark:text-blue-200'
                          : 'bg-orange-50 dark:bg-orange-950/50 border-orange-500 text-orange-800 dark:text-orange-200'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span
                      className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 text-white"
                      style={{
                        backgroundColor: isSelected ? cat.color : undefined,
                      }}
                    >
                      <span
                        className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                          isSelected
                            ? 'text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <CategoryIcon
                          category={cat.id}
                          customCategories={customCategories}
                          className="w-3.5 h-3.5"
                        />
                      </span>
                    </span>
                    <span className="text-xs font-semibold truncate">
                      {lang === 'fr' ? cat.labelFr : cat.labelEn}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Date & Payment Method */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="tx-date"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
              >
                {t.dateLabel}
              </label>
              <input
                id="tx-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full h-12 px-3.5 text-sm font-medium text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div>
              <label
                htmlFor="tx-method"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
              >
                {t.paymentMethodLabel}
              </label>
              <select
                id="tx-method"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full h-12 px-3.5 text-sm font-medium text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
              >
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm.id} value={pm.id}>
                    {lang === 'fr' ? pm.labelFr : pm.labelEn}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Optional Event / Project Tag */}
          {projects.length > 0 && (
            <div>
              <label
                htmlFor="tx-project"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
              >
                {lang === 'fr' ? 'Projet / Événement (optionnel)' : 'Project / Event (optional)'}
              </label>
              <select
                id="tx-project"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full h-11 px-3.5 text-sm font-medium text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
              >
                <option value="">
                  {lang === 'fr' ? '— Aucun projet —' : '— No project —'}
                </option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Note */}
          <div>
            <label
              htmlFor="tx-note"
              className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
            >
              {t.noteLabel}
            </label>
            <input
              id="tx-note"
              type="text"
              maxLength={140}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t.notePlaceholder}
              className="w-full h-11 px-4 text-sm text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="text-xs font-semibold text-orange-700 dark:text-orange-300 bg-orange-50 dark:bg-orange-950/50 border border-orange-200 dark:border-orange-800 rounded-xl px-3.5 py-2.5"
            >
              {error}
            </p>
          )}

          {/* Actions */}
          <div className="pt-2 pb-safe flex items-center gap-3">
            {editingTransaction && onRequestDelete && (
              <button
                type="button"
                onClick={() => onRequestDelete(editingTransaction)}
                aria-label={t.deleteBtn}
                className="min-h-[48px] min-w-[48px] px-3.5 flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-orange-700 hover:border-orange-200 hover:bg-orange-50 dark:hover:bg-orange-950/40 transition-colors"
              >
                <Trash2 className="w-5 h-5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] px-4 text-sm font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors whitespace-nowrap"
            >
              {t.cancelBtn}
            </button>
            <button
              type="submit"
              className={`flex-1 min-h-[48px] px-5 text-sm font-bold text-white rounded-xl transition-all active:scale-[0.98] whitespace-nowrap truncate ${
                type === 'income'
                  ? 'bg-[#0F3D91] hover:bg-[#1D4ED8]'
                  : 'bg-orange-600 hover:bg-orange-700'
              }`}
            >
              {editingTransaction ? t.updateBtn : t.saveBtn}
              {parsedAmount > 0 ? ` · ${formatFCFA(parsedAmount, lang)}` : ''}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
