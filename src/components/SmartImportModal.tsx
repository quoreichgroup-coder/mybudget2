import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  FileSpreadsheet,
  MessageSquareText,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  CategoryConfig,
  Language,
  Transaction,
} from '../types';
import {
  formatDateLocalized,
  formatFCFA,
  getAllCategories,
  getPaymentMethodLabel,
} from '../i18n';
import {
  LocalAIModel,
  SmartImportDraft,
  parseImportedCSV,
  parseMobileMoneySms,
} from '../utils/localAI';

interface SmartImportModalProps {
  open: boolean;
  lang: Language;
  customCategories: CategoryConfig[];
  localAIModel: LocalAIModel;
  onClose: () => void;
  onImportTransactions: (items: Omit<Transaction, 'id' | 'createdAt'>[]) => void;
}

const SAMPLE_SMS_FR = `Wave : Vous avez payé 12 500 FCFA chez Auchan Plateau le 04/12/2026. Frais: 0 FCFA. Nouveau solde: 84 500 FCFA. Réf: WV94821

Orange Money : Vous avez reçu 45 000 FCFA de Client Design le 05/12/2026. Réf: OM20418`;

const SAMPLE_SMS_EN = `Wave: You paid 12,500 FCFA to Auchan Supermarket on 04/12/2026. Balance: 84,500 FCFA. Ref: WV94821

MTN MoMo: You received 45,000 FCFA from Freelance Client on 05/12/2026. Ref: MTN20418`;

export function SmartImportModal({
  open,
  lang,
  customCategories,
  localAIModel,
  onClose,
  onImportTransactions,
}: SmartImportModalProps) {
  const [mode, setMode] = useState<'sms' | 'csv'>('sms');
  const [smsText, setSmsText] = useState('');
  const [csvDrafts, setCsvDrafts] = useState<SmartImportDraft[]>([]);
  const [removedIds, setRemovedIds] = useState<Record<string, boolean>>({});
  const [categoryOverrides, setCategoryOverrides] = useState<Record<string, string>>({});
  const [csvFileName, setCsvFileName] = useState<string>('');
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  const allCategories = useMemo(() => getAllCategories(customCategories), [customCategories]);

  const smsDrafts = useMemo(() => {
    if (mode !== 'sms' || !smsText.trim()) return [];
    return parseMobileMoneySms(smsText, localAIModel);
  }, [mode, smsText, localAIModel]);

  const activeDrafts = useMemo(() => {
    const raw = mode === 'sms' ? smsDrafts : csvDrafts;
    return raw
      .filter((d) => !removedIds[d.id])
      .map((d) => ({
        ...d,
        category: categoryOverrides[d.id] || d.category,
      }));
  }, [mode, smsDrafts, csvDrafts, removedIds, categoryOverrides]);

  if (!open) return null;

  const handleCsvFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const parsed = parseImportedCSV(content, localAIModel);
      setCsvDrafts(parsed);
      setRemovedIds({});
      setCategoryOverrides({});
    };
    reader.readAsText(file);
    if (csvInputRef.current) csvInputRef.current.value = '';
  };

  const handleConfirmImport = () => {
    if (activeDrafts.length === 0) return;
    onImportTransactions(
      activeDrafts.map((d) => ({
        type: d.type,
        amount: d.amount,
        title: d.title,
        category: d.category,
        date: d.date,
        paymentMethod: d.paymentMethod,
        note: d.note,
      }))
    );
    setSmsText('');
    setCsvDrafts([]);
    setCsvFileName('');
    setRemovedIds({});
    setCategoryOverrides({});
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs sm:p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="smart-import-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[92vh] flex flex-col overflow-hidden animate-sheet-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 sm:px-6 pt-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2
              id="smart-import-title"
              className="text-lg font-bold text-slate-900 dark:text-slate-100"
            >
              {lang === 'fr' ? 'Import intelligent SMS & CSV' : 'Smart SMS & CSV Import'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'fr'
                ? 'Extraction 100 % hors ligne (Wave, Orange Money, MTN, Moov & relevés CSV)'
                : '100% offline parsing (Wave, Orange Money, MTN, Moov & CSV files)'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'fr' ? 'Fermer' : 'Close'}
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto px-5 sm:px-6 py-5 space-y-5">
          {/* Mode Switcher */}
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => setMode('sms')}
              className={`min-h-[42px] px-3 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-all whitespace-nowrap ${
                mode === 'sms'
                  ? 'bg-[#0F3D91] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <MessageSquareText className="w-4 h-4" />
              <span>{lang === 'fr' ? 'SMS Mobile Money' : 'Mobile Money SMS'}</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('csv')}
              className={`min-h-[42px] px-3 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-all whitespace-nowrap ${
                mode === 'csv'
                  ? 'bg-[#0F3D91] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>{lang === 'fr' ? 'Fichier CSV' : 'CSV File'}</span>
            </button>
          </div>

          {mode === 'sms' ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="sms-paste-input"
                  className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  {lang === 'fr'
                    ? 'Collez un ou plusieurs SMS de confirmation'
                    : 'Paste one or more confirmation SMS messages'}
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setSmsText(lang === 'fr' ? SAMPLE_SMS_FR : SAMPLE_SMS_EN);
                    setRemovedIds({});
                    setCategoryOverrides({});
                  }}
                  className="text-xs font-semibold text-[#1D4ED8] dark:text-blue-400 hover:underline whitespace-nowrap"
                >
                  {lang === 'fr' ? 'Essayer un exemple' : 'Try sample SMS'}
                </button>
              </div>
              <textarea
                id="sms-paste-input"
                rows={4}
                value={smsText}
                onChange={(e) => {
                  setSmsText(e.target.value);
                  setRemovedIds({});
                }}
                placeholder={
                  lang === 'fr'
                    ? 'Ex: Wave : Vous avez payé 12 500 FCFA chez Auchan Plateau...'
                    : 'e.g. Wave: You paid 12,500 FCFA to Auchan...'
                }
                className="w-full p-3.5 text-sm text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
          ) : (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => csvInputRef.current?.click()}
                className="w-full min-h-[96px] px-4 py-6 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-[#1D4ED8] bg-slate-50/70 dark:bg-slate-800/40 flex flex-col items-center justify-center gap-2 text-center transition-colors"
              >
                <Upload className="w-6 h-6 text-[#0F3D91] dark:text-blue-400" />
                <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {csvFileName
                    ? csvFileName
                    : lang === 'fr'
                      ? 'Sélectionner un fichier .CSV (relevé bancaire ou MyBudget)'
                      : 'Select a .CSV file (bank statement or MyBudget export)'}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'fr'
                    ? 'Séparateurs virgule (,) ou point-virgule (;) détectés automatiquement'
                    : 'Comma (,) or semicolon (;) delimiters detected automatically'}
                </span>
              </button>
              <input
                ref={csvInputRef}
                type="file"
                accept=".csv,text/csv,text/plain"
                onChange={handleCsvFileChange}
                className="hidden"
              />
            </div>
          )}

          {/* Extracted Preview List */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {lang === 'fr'
                  ? `Opérations détectées (${activeDrafts.length})`
                  : `Detected transactions (${activeDrafts.length})`}
              </h3>
            </div>

            {activeDrafts.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center rounded-2xl bg-slate-50 dark:bg-slate-800/50">
                {lang === 'fr'
                  ? 'Aucune opération détectée pour le moment.'
                  : 'No transactions detected yet.'}
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden max-h-64 overflow-y-auto">
                {activeDrafts.map((item) => {
                  const catOptions = allCategories.filter((c) => c.type === item.type);
                  return (
                    <li
                      key={item.id}
                      className="p-3.5 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                          {item.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {formatDateLocalized(item.date, lang)} ·{' '}
                          {getPaymentMethodLabel(item.paymentMethod, lang)}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <select
                          aria-label={lang === 'fr' ? 'Catégorie' : 'Category'}
                          value={item.category}
                          onChange={(e) =>
                            setCategoryOverrides((prev) => ({
                              ...prev,
                              [item.id]: e.target.value,
                            }))
                          }
                          className="h-9 px-2.5 text-xs font-semibold bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg"
                        >
                          {catOptions.map((c) => (
                            <option key={c.id} value={c.id}>
                              {lang === 'fr' ? c.labelFr : c.labelEn}
                            </option>
                          ))}
                        </select>

                        <span
                          className={`text-sm font-extrabold font-mono tabular-nums whitespace-nowrap ${
                            item.type === 'income'
                              ? 'text-[#0F3D91] dark:text-blue-400'
                              : 'text-orange-600 dark:text-orange-400'
                          }`}
                        >
                          {formatFCFA(item.amount, lang, item.type === 'income' ? '+' : '-')}
                        </span>

                        <button
                          type="button"
                          onClick={() =>
                            setRemovedIds((prev) => ({ ...prev, [item.id]: true }))
                          }
                          aria-label={lang === 'fr' ? 'Retirer' : 'Remove'}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-orange-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-4 border-t border-slate-100 dark:border-slate-800 pb-safe flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 text-sm font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-xl"
          >
            {lang === 'fr' ? 'Annuler' : 'Cancel'}
          </button>
          <button
            type="button"
            disabled={activeDrafts.length === 0}
            onClick={handleConfirmImport}
            className="min-h-[44px] px-5 text-sm font-bold text-white bg-orange-600 hover:bg-orange-700 disabled:opacity-45 rounded-xl inline-flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <Check className="w-4 h-4" />
            <span>
              {lang === 'fr'
                ? `Importer (${activeDrafts.length})`
                : `Import (${activeDrafts.length})`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
