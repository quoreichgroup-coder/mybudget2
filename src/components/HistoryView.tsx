import { type ReactNode, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Calendar,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Filter,
  List,
  Pencil,
  Plus,
  Search,
  Square,
  Table2,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  BudgetProject,
  CategoryConfig,
  CategoryId,
  Language,
  PaymentMethod,
  RecurringRule,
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
  formatShortFCFA,
  getAllCategories,
  getCategoryLabel,
  getPaymentMethodLabel,
} from '../i18n';
import { CategoryIcon } from './CategoryIcon';

interface HistoryViewProps {
  transactions: Transaction[];
  recurringRules: RecurringRule[];
  projects: BudgetProject[];
  customCategories: CategoryConfig[];
  lang: Language;
  masked: boolean;
  initialTypeFilter?: 'all' | TransactionType;
  onAddNew: (type: TransactionType) => void;
  onEdit: (tx: Transaction) => void;
  onRequestDelete: (tx: Transaction) => void;
  onBulkDelete: (ids: string[]) => void;
  onBulkUpdateCategory: (ids: string[], category: CategoryId) => void;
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
  recurringRules,
  projects,
  customCategories,
  lang,
  masked,
  initialTypeFilter = 'all',
  onAddNew,
  onEdit,
  onRequestDelete,
  onBulkDelete,
  onBulkUpdateCategory,
}: HistoryViewProps) {
  const t = TRANSLATIONS[lang];
  const projectNameById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const p of projects) map[p.id] = p.name;
    return map;
  }, [projects]);

  const [viewMode, setViewMode] = useState<'list' | 'table' | 'calendar'>('list');
  const [tableSortKey, setTableSortKey] = useState<'date' | 'title' | 'category' | 'amount'>('date');
  const [tableSortDir, setTableSortDir] = useState<'asc' | 'desc'>('desc');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>(initialTypeFilter);
  const [categoryFilter, setCategoryFilter] = useState<'all' | CategoryId>('all');
  const [walletFilter, setWalletFilter] = useState<'all' | PaymentMethod>('all');
  const [monthFilter, setMonthFilter] = useState<string>('all');

  const toggleTableSort = (key: 'date' | 'title' | 'category' | 'amount') => {
    if (tableSortKey === key) {
      setTableSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setTableSortKey(key);
      setTableSortDir(key === 'title' || key === 'category' ? 'asc' : 'desc');
    }
  };

  // Bulk selection state
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkCategory, setBulkCategory] = useState<CategoryId>('food');

  // Calendar view state
  const [calMonth, setCalMonth] = useState<string>(() => {
    const n = new Date();
    return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}`;
  });
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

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

  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.length === 0) return prev;
      const visibleIds = new Set(filtered.map((tx) => tx.id));
      const pruned = prev.filter((id) => visibleIds.has(id));
      return pruned.length === prev.length ? prev : pruned;
    });
  }, [filtered]);

  const sortedForTable = useMemo(() => {
    const copy = [...filtered];
    copy.sort((a, b) => {
      let cmp = 0;
      if (tableSortKey === 'date') {
        cmp = a.date !== b.date ? a.date.localeCompare(b.date) : a.createdAt - b.createdAt;
      } else if (tableSortKey === 'title') {
        cmp = a.title.localeCompare(b.title);
      } else if (tableSortKey === 'category') {
        cmp = getCategoryLabel(a.category, lang, customCategories).localeCompare(
          getCategoryLabel(b.category, lang, customCategories)
        );
      } else {
        const signedA = a.type === 'income' ? a.amount : -a.amount;
        const signedB = b.type === 'income' ? b.amount : -b.amount;
        cmp = signedA - signedB;
      }
      return tableSortDir === 'desc' ? -cmp : cmp;
    });
    return copy;
  }, [filtered, tableSortKey, tableSortDir, lang, customCategories]);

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

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const shiftCalendarMonth = (delta: number) => {
    const [y, m] = calMonth.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    const nextYm = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    setCalMonth(nextYm);
    setSelectedDay(null);
  };

  const calendarGrid = useMemo(() => {
    const [y, m] = calMonth.split('-').map(Number);
    const firstOfMonth = new Date(y, m - 1, 1);
    const daysInMonth = new Date(y, m, 0).getDate();
    // Monday-first grid (0 = Mon .. 6 = Sun)
    const startOffset = (firstOfMonth.getDay() + 6) % 7;

    const txByDay = new Map<string, { income: number; expense: number; count: number }>();
    for (const tx of filtered) {
      if (!tx.date.startsWith(calMonth)) continue;
      const cur = txByDay.get(tx.date) ?? { income: 0, expense: 0, count: 0 };
      if (tx.type === 'income') cur.income += tx.amount;
      else cur.expense += tx.amount;
      cur.count += 1;
      txByDay.set(tx.date, cur);
    }

    const recurringByDay = new Map<string, RecurringRule[]>();
    for (const r of recurringRules) {
      if (r.active && r.nextDueDate.startsWith(calMonth)) {
        const arr = recurringByDay.get(r.nextDueDate) ?? [];
        arr.push(r);
        recurringByDay.set(r.nextDueDate, arr);
      }
    }

    const cells: (null | {
      iso: string;
      day: number;
      income: number;
      expense: number;
      count: number;
      dueRules: RecurringRule[];
    })[] = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${calMonth}-${String(d).padStart(2, '0')}`;
      const stats = txByDay.get(iso);
      cells.push({
        iso,
        day: d,
        income: stats?.income ?? 0,
        expense: stats?.expense ?? 0,
        count: stats?.count ?? 0,
        dueRules: recurringByDay.get(iso) ?? [],
      });
    }
    return cells;
  }, [calMonth, filtered, recurringRules]);

  const calendarSelectedItems = useMemo(() => {
    if (!selectedDay) return [];
    return filtered.filter((tx) => tx.date === selectedDay);
  }, [filtered, selectedDay]);

  const calendarSelectedRecurring = useMemo(() => {
    if (!selectedDay) return [];
    return recurringRules.filter((r) => r.active && r.nextDueDate === selectedDay);
  }, [recurringRules, selectedDay]);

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

        <div className="flex flex-wrap items-center gap-2.5">
          {/* View Switcher: List vs Table vs Calendar */}
          <div className="inline-grid grid-cols-3 gap-1 p-1 bg-slate-200/75 dark:bg-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`min-h-[40px] px-3 text-xs font-bold rounded-lg inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
                viewMode === 'list'
                  ? 'bg-[#0F3D91] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>{lang === 'fr' ? 'Liste' : 'List'}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`min-h-[40px] px-3 text-xs font-bold rounded-lg inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
                viewMode === 'table'
                  ? 'bg-[#0F3D91] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              <span>{lang === 'fr' ? 'Tableau' : 'Table'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode('calendar');
                setSelectMode(false);
                setSelectedIds([]);
              }}
              className={`min-h-[40px] px-3 text-xs font-bold rounded-lg inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
                viewMode === 'calendar'
                  ? 'bg-[#0F3D91] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>{lang === 'fr' ? 'Calendrier' : 'Calendar'}</span>
            </button>
          </div>

          {(viewMode === 'list' || viewMode === 'table') && filtered.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setSelectMode((v) => !v);
                setSelectedIds([]);
              }}
              className={`min-h-[42px] px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                selectMode
                  ? 'bg-orange-50 dark:bg-orange-950/50 border-orange-400 text-orange-700 dark:text-orange-300'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#1D4ED8]'
              }`}
            >
              <CheckSquare className="w-3.5 h-3.5" />
              <span>
                {selectMode
                  ? lang === 'fr'
                    ? 'Terminer'
                    : 'Done'
                  : lang === 'fr'
                    ? 'Sélectionner'
                    : 'Select'}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Filtered summary strip */}
      <div className="flex flex-wrap items-center gap-4 text-sm px-1">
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

      {/* Bulk Action Bar */}
      {selectMode && selectedIds.length > 0 && (
        <div className="bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold text-[#0F3D91] dark:text-blue-200">
            <span>
              {selectedIds.length}{' '}
              {lang === 'fr' ? 'sélectionnée(s)' : 'selected'}
            </span>
            <button
              type="button"
              onClick={() =>
                setSelectedIds(
                  selectedIds.length === filtered.length ? [] : filtered.map((tx) => tx.id)
                )
              }
              className="underline font-semibold"
            >
              {selectedIds.length === filtered.length
                ? lang === 'fr'
                  ? 'Tout désélectionner'
                  : 'Deselect all'
                : lang === 'fr'
                  ? 'Tout sélectionner'
                  : 'Select all'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label={t.categoryLabel}
              value={bulkCategory}
              onChange={(e) => setBulkCategory(e.target.value)}
              className="h-9 px-2.5 text-xs font-semibold bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              {allCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {lang === 'fr' ? c.labelFr : c.labelEn}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                onBulkUpdateCategory(selectedIds, bulkCategory);
                setSelectedIds([]);
                setSelectMode(false);
              }}
              className="min-h-[36px] px-3 rounded-lg bg-[#0F3D91] hover:bg-[#1D4ED8] text-white text-xs font-bold whitespace-nowrap"
            >
              {lang === 'fr' ? 'Appliquer catégorie' : 'Apply category'}
            </button>
            <button
              type="button"
              onClick={() => {
                onBulkDelete(selectedIds);
                setSelectedIds([]);
                setSelectMode(false);
              }}
              className="min-h-[36px] px-3 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t.deleteBtn}</span>
            </button>
          </div>
        </div>
      )}

      {/* CALENDAR VIEW MODE */}
      {viewMode === 'calendar' ? (
        <div className="space-y-4">
          <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => shiftCalendarMonth(-1)}
                aria-label={lang === 'fr' ? 'Mois précédent' : 'Previous month'}
                className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {formatMonthLabel(calMonth, lang)}
              </h2>
              <button
                type="button"
                onClick={() => shiftCalendarMonth(1)}
                aria-label={lang === 'fr' ? 'Mois suivant' : 'Next month'}
                className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Weekday Headers */}
            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-slate-500 dark:text-slate-400">
              {(lang === 'fr'
                ? ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']
                : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
              ).map((wd) => (
                <div key={wd} className="py-1">
                  {wd}
                </div>
              ))}
            </div>

            {/* Day Grid */}
            <div className="grid grid-cols-7 gap-1.5">
              {calendarGrid.map((cell, idx) => {
                if (!cell) return <div key={`empty-${idx}`} className="h-14 sm:h-16" />;
                const isSelected = selectedDay === cell.iso;
                const hasActivity = cell.count > 0 || cell.dueRules.length > 0;
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => setSelectedDay(isSelected ? null : cell.iso)}
                    className={`min-h-[56px] sm:min-h-[68px] p-1.5 rounded-xl border text-left flex flex-col justify-between transition-all ${
                      isSelected
                        ? 'bg-blue-50 dark:bg-blue-950/60 border-[#1D4ED8]'
                        : hasActivity
                          ? 'bg-slate-50/70 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 hover:border-[#1D4ED8]'
                          : 'bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800/70 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        {cell.day}
                      </span>
                      {cell.dueRules.length > 0 && (
                        <span
                          className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0"
                          title={lang === 'fr' ? 'Échéance récurrente' : 'Recurring due'}
                        />
                      )}
                    </div>

                    <div className="space-y-0.5 overflow-hidden">
                      {cell.income > 0 && (
                        <span className="block text-[9px] sm:text-[10px] font-mono font-bold text-[#0F3D91] dark:text-blue-400 truncate">
                          +{formatShortFCFA(cell.income, lang, masked)}
                        </span>
                      )}
                      {cell.expense > 0 && (
                        <span className="block text-[9px] sm:text-[10px] font-mono font-bold text-orange-600 dark:text-orange-400 truncate">
                          -{formatShortFCFA(cell.expense, lang, masked)}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#1D4ED8]" />
                {t.totalIncome}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-orange-500" />
                {t.totalExpenses}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                {lang === 'fr' ? 'Échéance récurrente prévue' : 'Scheduled recurring'}
              </span>
            </div>
          </section>

          {selectedDay && (
            <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
              <div className="px-5 py-3 bg-slate-50/80 dark:bg-slate-800/60 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  {formatDateGroupHeader(selectedDay, lang)}
                </h3>
                <button
                  type="button"
                  onClick={() => setSelectedDay(null)}
                  className="text-xs font-semibold text-[#1D4ED8] dark:text-blue-400 hover:underline"
                >
                  {lang === 'fr' ? 'Fermer' : 'Close'}
                </button>
              </div>
              {calendarSelectedItems.length === 0 && calendarSelectedRecurring.length === 0 ? (
                <p className="px-5 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'fr'
                    ? 'Aucune opération enregistrée ce jour-là.'
                    : 'No transactions on this day.'}
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {calendarSelectedRecurring.map((r) => (
                    <li
                      key={r.id}
                      className="px-5 py-3 bg-amber-50/40 dark:bg-amber-950/20 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-amber-800 dark:text-amber-300">
                          {lang === 'fr' ? 'Échéance récurrente prévue' : 'Scheduled recurring'}
                        </p>
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {r.title}
                        </p>
                      </div>
                      <span className="text-sm font-bold font-mono tabular-nums text-slate-800 dark:text-slate-200 shrink-0">
                        {formatFCFA(r.amount, lang, r.type === 'income' ? '+' : '-', masked)}
                      </span>
                    </li>
                  ))}
                  {calendarSelectedItems.map((tx) => {
                    const isIncome = tx.type === 'income';
                    return (
                      <li
                        key={tx.id}
                        className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/60 dark:hover:bg-slate-800/40"
                      >
                        <button
                          type="button"
                          onClick={() => onEdit(tx)}
                          className="flex-1 min-w-0 text-left"
                        >
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {renderHighlightedText(tx.title, trimmedSearch)}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {getCategoryLabel(tx.category, lang, customCategories)} ·{' '}
                            {getPaymentMethodLabel(tx.paymentMethod, lang)}
                          </p>
                        </button>
                        <span
                          className={`text-sm font-bold font-mono tabular-nums shrink-0 ${
                            isIncome
                              ? 'text-[#0F3D91] dark:text-blue-400'
                              : 'text-orange-600 dark:text-orange-400'
                          }`}
                        >
                          {formatFCFA(tx.amount, lang, isIncome ? '+' : '-', masked)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}
        </div>
      ) : transactions.length === 0 ? (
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
      ) : viewMode === 'table' ? (
        /* RESPONSIVE SORTABLE TABLE VIEW */
        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/90 dark:bg-slate-800/70 border-b border-slate-200/80 dark:border-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  {selectMode && (
                    <th className="py-3 pl-4 pr-2 w-11">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedIds(
                            selectedIds.length === filtered.length
                              ? []
                              : filtered.map((tx) => tx.id)
                          )
                        }
                        aria-label={lang === 'fr' ? 'Tout sélectionner' : 'Select all'}
                        className="w-8 h-8 flex items-center justify-center rounded-lg text-[#0F3D91] dark:text-blue-400"
                      >
                        {selectedIds.length === filtered.length && filtered.length > 0 ? (
                          <CheckSquare className="w-4 h-4" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-400" />
                        )}
                      </button>
                    </th>
                  )}
                  <th className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => toggleTableSort('date')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white transition-colors"
                    >
                      <span>{t.dateLabel}</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => toggleTableSort('title')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white transition-colors"
                    >
                      <span>{t.titleLabel}</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => toggleTableSort('category')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white transition-colors"
                    >
                      <span>{t.categoryLabel}</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4 hidden md:table-cell">{t.paymentMethodLabel}</th>
                  <th className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => toggleTableSort('amount')}
                      className="inline-flex items-center gap-1 ml-auto hover:text-slate-900 dark:hover:text-white transition-colors"
                    >
                      <span>{t.amountLabel}</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  {!selectMode && (
                    <th className="py-3 pl-2 pr-4 text-right w-24">
                      {lang === 'fr' ? 'Actions' : 'Actions'}
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs sm:text-sm">
                {sortedForTable.map((tx) => {
                  const isIncome = tx.type === 'income';
                  const isChecked = selectedIds.includes(tx.id);
                  return (
                    <tr
                      key={tx.id}
                      onClick={() => (selectMode ? toggleSelectId(tx.id) : onEdit(tx))}
                      className={`cursor-pointer transition-colors ${
                        isChecked
                          ? 'bg-blue-50/70 dark:bg-blue-950/35'
                          : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/45'
                      }`}
                    >
                      {selectMode && (
                        <td
                          className="py-3 pl-4 pr-2"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleSelectId(tx.id);
                          }}
                        >
                          <span className="w-8 h-8 flex items-center justify-center text-[#0F3D91] dark:text-blue-400">
                            {isChecked ? (
                              <CheckSquare className="w-4 h-4" />
                            ) : (
                              <Square className="w-4 h-4 text-slate-400" />
                            )}
                          </span>
                        </td>
                      )}
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {formatDateLocalized(tx.date, lang)}
                      </td>
                      <td className="py-3 px-4 max-w-[240px]">
                        <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {renderHighlightedText(tx.title, trimmedSearch)}
                        </p>
                        {(tx.note || (tx.projectId && projectNameById[tx.projectId])) && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {tx.projectId && projectNameById[tx.projectId] && (
                              <span className="font-semibold text-[#0F3D91] dark:text-blue-400 mr-1.5">
                                {projectNameById[tx.projectId]}
                              </span>
                            )}
                            {tx.note ? renderHighlightedText(tx.note, trimmedSearch) : null}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
                          <span
                            className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                              isIncome
                                ? 'bg-blue-50 dark:bg-blue-950/60 text-[#0F3D91] dark:text-blue-300'
                                : 'bg-orange-50 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400'
                            }`}
                          >
                            <CategoryIcon
                              category={tx.category}
                              customCategories={customCategories}
                              className="w-3.5 h-3.5"
                            />
                          </span>
                          <span>{getCategoryLabel(tx.category, lang, customCategories)}</span>
                        </span>
                      </td>
                      <td className="py-3 px-4 hidden md:table-cell text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {getPaymentMethodLabel(tx.paymentMethod, lang)}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-bold font-mono tabular-nums whitespace-nowrap ${
                          isIncome
                            ? 'text-[#0F3D91] dark:text-blue-400'
                            : 'text-orange-600 dark:text-orange-400'
                        }`}
                      >
                        {formatFCFA(tx.amount, lang, isIncome ? '+' : '-', masked)}
                      </td>
                      {!selectMode && (
                        <td
                          className="py-2 pl-2 pr-4 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => onEdit(tx)}
                              aria-label={t.editTransactionTitle}
                              className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-[#0F3D91] dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onRequestDelete(tx)}
                              aria-label={t.deleteBtn}
                              className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-orange-600 hover:bg-orange-50 dark:hover:bg-orange-950/40 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50/90 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-700 text-xs font-bold">
                  <td
                    colSpan={selectMode ? 4 : 3}
                    className="py-3 px-4 text-slate-700 dark:text-slate-200"
                  >
                    {filtered.length}{' '}
                    {filtered.length === 1 ? t.transactionSingular : t.transactionsCount}
                  </td>
                  <td className="py-3 px-4 hidden md:table-cell" />
                  <td
                    colSpan={selectMode ? 1 : 2}
                    className={`py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap ${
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
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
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
                    const isChecked = selectedIds.includes(tx.id);
                    return (
                      <li
                        key={tx.id}
                        className={`px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 transition-colors ${
                          isChecked
                            ? 'bg-blue-50/60 dark:bg-blue-950/35'
                            : trimmedSearch
                              ? 'bg-amber-50/45 dark:bg-amber-950/15 hover:bg-amber-50/80 dark:hover:bg-amber-950/25'
                              : 'hover:bg-slate-50/60 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        {selectMode && (
                          <button
                            type="button"
                            onClick={() => toggleSelectId(tx.id)}
                            aria-label={tx.title}
                            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#0F3D91] dark:text-blue-400 shrink-0"
                          >
                            {isChecked ? (
                              <CheckSquare className="w-5 h-5" />
                            ) : (
                              <Square className="w-5 h-5 text-slate-400" />
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => (selectMode ? toggleSelectId(tx.id) : onEdit(tx))}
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
                              {tx.projectId && projectNameById[tx.projectId] && (
                                <>
                                  <span aria-hidden="true" className="mx-1.5">
                                    ·
                                  </span>
                                  <span className="font-semibold text-[#0F3D91] dark:text-blue-400">
                                    {projectNameById[tx.projectId]}
                                  </span>
                                </>
                              )}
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

                          {!selectMode && (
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
                          )}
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
