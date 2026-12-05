import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { Filter, Pencil, Plus, Search, Trash2, Wallet, X } from 'lucide-react';
import {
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
  formatDateGroupHeader,
  formatDateLocalized,
  formatFCFA,
  formatMonthLabel,
  getAllCategories,
  getCategoryLabel,
  getPaymentMethodLabel,
} from '../i18n';
import { CategoryIcon } from './CategoryIcon';

interface HistoryViewProps {
  transactions: Transaction[];
  customCategories: CategoryConfig[];
  lang: Language;
  masked: boolean;
  initialTypeFilter?: 'all' | TransactionType;
  onAddNew: (type: TransactionType) => void;
  onEdit: (tx: Transaction) => void;
  onRequestDelete: (tx: Transaction) => void;
}

function stripDiacritics(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/**
 * Safely highlights all case-insensitive & accent-insensitive occurrences of `query`
 * inside `text` using native React nodes (no raw HTML injection).
 */
function renderHighlightedText(text: string, query: string) {
  const cleanQuery = stripDiacritics(query.trim());
  if (!cleanQuery) return text;

  // Build normalized string with an index map back to original UTF-16 code units
  const normChars: string[] = [];
  const origIndices: number[] = [];

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const base = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    for (let j = 0; j < base.length; j++) {
      normChars.push(base[j]);
      origIndices.push(i);
    }
  }

  const normalized = normChars.join('');
  const ranges: [number, number][] = [];
  let cursor = 0;

  while (cursor < normalized.length) {
    const idx = normalized.indexOf(cleanQuery, cursor);
    if (idx === -1) break;
    const startOrig = origIndices[idx];
    const endNorm = idx + cleanQuery.length - 1;
    const endOrig = origIndices[endNorm] + 1;
    ranges.push([startOrig, endOrig]);
    cursor = idx + cleanQuery.length;
  }

  if (ranges.length === 0) return text;

  const parts: ReactNode[] = [];
  let lastIndex = 0;

  ranges.forEach(([start, end], i) => {
    if (start > lastIndex) {
      parts.push(text.slice(lastIndex, start));
    }
    parts.push(
      <mark
        key={`hl-${i}-${start}`}
        className="bg-amber-200/90 dark:bg-amber-500/35 text-slate-900 dark:text-amber-100 rounded-xs px-0.5 font-semibold"
      >
        {text.slice(start, end)}
      </mark>
    );
    lastIndex = end;
  });

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts;
}

export function HistoryView({
  transactions,
  customCategories,
  lang,
  masked,
  initialTypeFilter = 'all',
  onAddNew,
  onEdit,
  onRequestDelete,
}: HistoryViewProps) {
  const t = TRANSLATIONS[lang];

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>(initialTypeFilter);
  const [categoryFilter, setCategoryFilter] = useState<'all' | CategoryId>('all');
  const [walletFilter, setWalletFilter] = useState<'all' | PaymentMethod>('all');
  const [monthFilter, setMonthFilter] = useState<string>('all');

  useEffect(() => {
    setTypeFilter(initialTypeFilter);
  }, [initialTypeFilter]);

  const allCategories = useMemo(() => getAllCategories(customCategories), [customCategories]);
  const expenseCategories = useMemo(
    () => allCategories.filter((c) => c.type === 'expense'),
    [allCategories]
  );
  const incomeCategories = useMemo(
    () => allCategories.filter((c) => c.type === 'income'),
    [allCategories]
  );

  const availableMonths = useMemo(() => {
    const months = new Set<string>();
    for (const tx of transactions) {
      if (tx.date.length >= 7) {
        months.add(tx.date.slice(0, 7));
      }
    }
    return Array.from(months).sort((a, b) => b.localeCompare(a));
  }, [transactions]);

  const trimmedSearch = search.trim();

  const filtered = useMemo(() => {
    const normalizedQuery = stripDiacritics(trimmedSearch);
    return transactions
      .filter((tx) => {
        if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
        if (categoryFilter !== 'all' && tx.category !== categoryFilter) return false;
        if (walletFilter !== 'all' && tx.paymentMethod !== walletFilter) return false;
        if (monthFilter !== 'all' && !tx.date.startsWith(monthFilter)) return false;
        if (normalizedQuery) {
          const titleMatch = stripDiacritics(tx.title).includes(normalizedQuery);
          const noteMatch = tx.note ? stripDiacritics(tx.note).includes(normalizedQuery) : false;
          if (!titleMatch && !noteMatch) return false;
        }
        return true;
      })
      .sort((a, b) => (b.date !== a.date ? b.date.localeCompare(a.date) : b.createdAt - a.createdAt));
  }, [transactions, typeFilter, categoryFilter, walletFilter, monthFilter, trimmedSearch]);

  const groupedByDate = useMemo(() => {
    const groups: { date: string; items: Transaction[] }[] = [];
    for (const tx of filtered) {
      const last = groups[groups.length - 1];
      if (last && last.date === tx.date) {
        last.items.push(tx);
      } else {
        groups.push({ date: tx.date, items: [tx] });
      }
    }
    return groups;
  }, [filtered]);

  const filteredIncome = filtered
    .filter((tx) => tx.type === 'income')
    .reduce((sum, tx) => sum + tx.amount, 0);
  const filteredExpense = filtered
    .filter((tx) => tx.type === 'expense')
    .reduce((sum, tx) => sum + tx.amount, 0);
  const filteredNet = filteredIncome - filteredExpense;

  const hasActiveFilters =
    search.trim() !== '' ||
    typeFilter !== 'all' ||
    categoryFilter !== 'all' ||
    walletFilter !== 'all' ||
    monthFilter !== 'all';

  const resetAllFilters = () => {
    setSearch('');
    setTypeFilter('all');
    setCategoryFilter('all');
    setWalletFilter('all');
    setMonthFilter('all');
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
            {t.historyTitle}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.historySubtitle}</p>
        </div>

        {/* Filtered summary strip */}
        <div className="flex items-center gap-4 text-sm">
          <div>
            <span className="text-xs text-slate-500 dark:text-slate-400 block">
              {t.filteredTotal}
            </span>
            <span
              className={`font-bold font-mono tabular-nums ${
                filteredNet >= 0
                  ? 'text-[#0F3D91] dark:text-blue-400'
                  : 'text-orange-600 dark:text-orange-400'
              }`}
            >
              {formatFCFA(
                filteredNet,
                lang,
                filteredNet > 0 ? '+' : filteredNet < 0 ? '-' : undefined,
                masked
              )}
            </span>
          </div>
          <span className="h-8 w-px bg-slate-200 dark:bg-slate-800" aria-hidden="true" />
          <div className="text-xs font-mono tabular-nums">
            <span className="block text-[#0F3D91] dark:text-blue-400 font-semibold">
              {formatFCFA(filteredIncome, lang, '+', masked)}
            </span>
            <span className="block text-orange-600 dark:text-orange-400 font-semibold">
              {formatFCFA(filteredExpense, lang, '-', masked)}
            </span>
          </div>
        </div>
      </div>

      {/* Prominent Search Bar + Filter Toolbar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
        {/* Top Instant Search Bar (Title & Note) */}
        <div className="relative">
          <label htmlFor="history-search" className="sr-only">
            {t.searchLabel}
          </label>
          <Search className="w-4.5 h-4.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="history-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              lang === 'fr'
                ? 'Rechercher une transaction par titre ou par note...'
                : 'Search transactions by title or note...'
            }
            className="w-full h-12 pl-11 pr-24 text-sm font-medium text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:bg-white dark:focus:bg-slate-800 focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-500/15 transition-all"
          />
          {trimmedSearch && (
            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
              <span className="text-[11px] font-mono tabular-nums font-bold text-[#0F3D91] dark:text-blue-300 px-1.5">
                {filtered.length}
              </span>
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label={t.resetFilters}
                className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-700 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Secondary Filters Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          {/* Category Filter */}
          <div className="lg:col-span-3 relative">
            <Filter className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              id="history-category-filter"
              aria-label={t.categoryFilterLabel}
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'all' | CategoryId)}
              className="w-full h-11 pl-9 pr-3 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
            >
              <option value="all">{t.allCategories}</option>
              <optgroup label={t.totalExpenses}>
                {expenseCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {lang === 'fr' ? c.labelFr : c.labelEn}
                  </option>
                ))}
              </optgroup>
              <optgroup label={t.totalIncome}>
                {incomeCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {lang === 'fr' ? c.labelFr : c.labelEn}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          {/* Wallet Filter */}
          <div className="lg:col-span-3">
            <select
              aria-label={t.walletFilterLabel}
              value={walletFilter}
              onChange={(e) => setWalletFilter(e.target.value as 'all' | PaymentMethod)}
              className="w-full h-11 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
            >
              <option value="all">{t.allWallets}</option>
              {PAYMENT_METHODS.map((pm) => (
                <option key={pm.id} value={pm.id}>
                  {lang === 'fr' ? pm.labelFr : pm.labelEn}
                </option>
              ))}
            </select>
          </div>

          {/* Segmented Type Filter */}
          <div className="lg:col-span-3 grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl h-11">
            {(['all', 'income', 'expense'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setTypeFilter(mode)}
                className={`rounded-lg text-[11px] font-semibold transition-all whitespace-nowrap px-1.5 ${
                  typeFilter === mode
                    ? mode === 'expense'
                      ? 'bg-orange-600 text-white shadow-xs'
                      : 'bg-[#0F3D91] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {mode === 'all'
                  ? t.filterAll
                  : mode === 'income'
                    ? t.filterIncome
                    : t.filterExpense}
              </button>
            ))}
          </div>

          {/* Month Filter */}
          <div className="lg:col-span-3">
            <select
              aria-label={t.allMonths}
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="w-full h-11 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
            >
              <option value="all">{t.allMonths}</option>
              {availableMonths.map((ym) => (
                <option key={ym} value={ym}>
                  {formatMonthLabel(ym, lang)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Active Filter Feedback Bar */}
        {hasActiveFilters && (
          <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 text-xs">
            <span className="font-medium text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {filtered.length}{' '}
              {filtered.length === 1 ? t.resultFoundSingular : t.resultsFound}
            </span>
            <button
              type="button"
              onClick={resetAllFilters}
              className="font-semibold text-[#1D4ED8] dark:text-blue-400 hover:underline transition-colors whitespace-nowrap"
            >
              {t.resetFilters}
            </button>
          </div>
        )}
      </div>

      {/* Results List */}
      {transactions.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 px-6 py-16 text-center">
          <div className="w-14 h-14 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-[#1D4ED8] dark:text-blue-400 flex items-center justify-center mx-auto mb-4">
            <Wallet className="w-7 h-7" />
          </div>
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
            {t.noTransactionsTitle}
          </h3>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
            {t.noTransactionsDesc}
          </p>
          <button
            type="button"
            onClick={() => onAddNew('expense')}
            className="mt-6 min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-orange-600 hover:bg-orange-700 rounded-xl transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>{t.addFirstTransaction}</span>
          </button>
        </div>
      ) : groupedByDate.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 px-6 py-14 text-center">
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
            {t.noResultsTitle}
          </h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.noResultsDesc}</p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="mt-5 min-h-[44px] px-4 py-2 text-sm font-semibold text-[#0F3D91] dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 rounded-xl transition-colors"
            >
              {t.resetFilters}
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByDate.map((group) => {
            const dayNet = group.items.reduce(
              (acc, item) => (item.type === 'income' ? acc + item.amount : acc - item.amount),
              0
            );
            return (
              <section
                key={group.date}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden"
              >
                <div className="px-5 py-3 bg-slate-50/80 dark:bg-slate-800/60 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
                  <h2 className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    {formatDateGroupHeader(group.date, lang)}
                  </h2>
                  <span className="text-xs font-semibold font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {formatFCFA(
                      dayNet,
                      lang,
                      dayNet > 0 ? '+' : dayNet < 0 ? '-' : undefined,
                      masked
                    )}
                  </span>
                </div>

                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {group.items.map((tx) => {
                    const isIncome = tx.type === 'income';
                    return (
                      <li
                        key={tx.id}
                        className={`px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 transition-colors ${
                          trimmedSearch
                            ? 'bg-amber-50/45 dark:bg-amber-950/15 hover:bg-amber-50/80 dark:hover:bg-amber-950/25'
                            : 'hover:bg-slate-50/60 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onEdit(tx)}
                          className="flex-1 min-w-0 flex items-center gap-3.5 text-left"
                        >
                          <span
                            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                              isIncome
                                ? 'bg-blue-50 dark:bg-blue-950/60 text-[#0F3D91] dark:text-blue-300'
                                : 'bg-orange-50 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400'
                            }`}
                          >
                            <CategoryIcon
                              category={tx.category}
                              customCategories={customCategories}
                              className="w-5 h-5"
                            />
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {renderHighlightedText(tx.title, trimmedSearch)}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                              <span>{getCategoryLabel(tx.category, lang, customCategories)}</span>
                              <span aria-hidden="true" className="mx-1.5">
                                ·
                              </span>
                              <span>{formatDateLocalized(tx.date, lang)}</span>
                              <span aria-hidden="true" className="mx-1.5 hidden sm:inline">
                                ·
                              </span>
                              <span className="hidden sm:inline">
                                {getPaymentMethodLabel(tx.paymentMethod, lang)}
                              </span>
                            </p>
                            {tx.note && (
                              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                                {renderHighlightedText(tx.note, trimmedSearch)}
                              </p>
                            )}
                          </div>
                        </button>

                        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
                          <div className="text-right">
                            <span
                              className={`block text-sm font-bold font-mono tabular-nums ${
                                isIncome
                                  ? 'text-[#0F3D91] dark:text-blue-400'
                                  : 'text-orange-600 dark:text-orange-400'
                              }`}
                            >
                              {formatFCFA(tx.amount, lang, isIncome ? '+' : '-', masked)}
                            </span>
                            <span className="block text-[11px] text-slate-400 dark:text-slate-500">
                              {isIncome ? t.typeIncome : t.typeExpense}
                            </span>
                          </div>

                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => onEdit(tx)}
                              aria-label={t.editTransactionTitle}
                              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-[#0F3D91] dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onRequestDelete(tx)}
                              aria-label={t.deleteBtn}
                              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-orange-600 hover:bg-orange-50 dark:hover:bg-orange-950/40 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
