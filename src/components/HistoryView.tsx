import { useEffect, useMemo, useState } from 'react';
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

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return transactions
      .filter((tx) => {
        if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
        if (categoryFilter !== 'all' && tx.category !== categoryFilter) return false;
        if (walletFilter !== 'all' && tx.paymentMethod !== walletFilter) return false;
        if (monthFilter !== 'all' && !tx.date.startsWith(monthFilter)) return false;
        if (query) {
          const catLabel = getCategoryLabel(tx.category, lang, customCategories).toLowerCase();
          const pmLabel = getPaymentMethodLabel(tx.paymentMethod, lang).toLowerCase();
          const match =
            tx.title.toLowerCase().includes(query) ||
            (tx.note && tx.note.toLowerCase().includes(query)) ||
            catLabel.includes(query) ||
            pmLabel.includes(query) ||
            String(tx.amount).includes(query);
          if (!match) return false;
        }
        return true;
      })
      .sort((a, b) => (b.date !== a.date ? b.date.localeCompare(a.date) : b.createdAt - a.createdAt));
  }, [transactions, typeFilter, categoryFilter, walletFilter, monthFilter, search, lang, customCategories]);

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

      {/* Search, Category, Wallet, Type & Month Filter Toolbar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          {/* Search Bar */}
          <div className="sm:col-span-2 lg:col-span-4 relative">
            <label htmlFor="history-search" className="sr-only">
              {t.searchLabel}
            </label>
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="history-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full h-11 pl-10 pr-9 text-sm text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:bg-white dark:focus:bg-slate-800 focus:border-[#1D4ED8]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label={t.resetFilters}
                className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Category Filter */}
          <div className="lg:col-span-2 relative">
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
          <div className="lg:col-span-2">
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
          <div className="lg:col-span-2 grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl h-11">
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
          <div className="lg:col-span-2">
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
                        className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors"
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
                              {tx.title}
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
                              {tx.note && (
                                <>
                                  <span aria-hidden="true" className="mx-1.5 hidden md:inline">
                                    ·
                                  </span>
                                  <span className="hidden md:inline text-slate-400 dark:text-slate-500">
                                    {tx.note}
                                  </span>
                                </>
                              )}
                            </p>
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
