import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  FolderKanban,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  BudgetProject,
  CategoryConfig,
  CustomIconName,
  Language,
  Transaction,
} from '../types';
import { formatDateLocalized, formatFCFA, getCategoryLabel } from '../i18n';
import { CUSTOM_COLOR_OPTIONS, CUSTOM_ICON_OPTIONS, IconByName } from './CategoryIcon';

interface ProjectsSectionProps {
  projects: BudgetProject[];
  transactions: Transaction[];
  customCategories: CategoryConfig[];
  lang: Language;
  masked: boolean;
  onSaveProject: (project: Omit<BudgetProject, 'id' | 'createdAt'>, existingId?: string) => void;
  onDeleteProject: (projectId: string) => void;
  onAddTransactionForProject: (projectId: string) => void;
  onEditTransaction: (tx: Transaction) => void;
}

export function ProjectsSection({
  projects,
  transactions,
  customCategories,
  lang,
  masked,
  onSaveProject,
  onDeleteProject,
  onAddTransactionForProject,
  onEditTransaction,
}: ProjectsSectionProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [budget, setBudget] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [note, setNote] = useState('');
  const [color, setColor] = useState('#0F3D91');
  const [icon, setIcon] = useState<CustomIconName>('sparkles');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const projectStats = useMemo(() => {
    const map = new Map<string, { spent: number; income: number; items: Transaction[] }>();
    for (const p of projects) {
      map.set(p.id, { spent: 0, income: 0, items: [] });
    }
    for (const tx of transactions) {
      if (!tx.projectId) continue;
      const bucket = map.get(tx.projectId);
      if (!bucket) continue;
      bucket.items.push(tx);
      if (tx.type === 'expense') bucket.spent += tx.amount;
      else bucket.income += tx.amount;
    }
    return map;
  }, [projects, transactions]);

  const totals = useMemo(() => {
    let totalBudget = 0;
    let totalSpent = 0;
    for (const p of projects) {
      totalBudget += p.budget;
      totalSpent += projectStats.get(p.id)?.spent ?? 0;
    }
    return { totalBudget, totalSpent, remaining: totalBudget - totalSpent };
  }, [projects, projectStats]);

  const openCreate = () => {
    setEditingId(null);
    setName('');
    setBudget('');
    setStartDate('');
    setEndDate('');
    setNote('');
    setColor('#0F3D91');
    setIcon('sparkles');
    setFormOpen(true);
  };

  const openEdit = (p: BudgetProject) => {
    setEditingId(p.id);
    setName(p.name);
    setBudget(String(p.budget));
    setStartDate(p.startDate ?? '');
    setEndDate(p.endDate ?? '');
    setNote(p.note ?? '');
    setColor(p.color);
    setIcon(p.icon);
    setFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericBudget = Math.round(Number(budget) || 0);
    if (!name.trim() || numericBudget <= 0) return;
    onSaveProject(
      {
        name: name.trim(),
        budget: numericBudget,
        color,
        icon,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        note: note.trim() || undefined,
      },
      editingId ?? undefined
    );
    setFormOpen(false);
    setEditingId(null);
  };

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'fr' ? 'Projets / Événements actifs' : 'Active projects / events'}
          </p>
          <p className="text-xl font-extrabold tabular-nums text-slate-900 dark:text-white mt-1">
            {projects.length}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'fr' ? 'Budget total alloué' : 'Total allocated budget'}
          </p>
          <p className="text-xl font-extrabold tabular-nums text-[#0F3D91] dark:text-blue-400 mt-1">
            {formatFCFA(totals.totalBudget, lang, undefined, masked)}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'fr' ? 'Total dépensé sur projets' : 'Total spent on projects'}
          </p>
          <p className="text-xl font-extrabold tabular-nums text-orange-600 dark:text-orange-400 mt-1">
            {formatFCFA(totals.totalSpent, lang, undefined, masked)}
          </p>
        </div>
      </div>

      {/* Header + Add CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            {lang === 'fr' ? 'Enveloppes Projets & Événements' : 'Event & Project Budgets'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'fr'
              ? 'Suivez vos budgets hors cycle mensuel (Rentrée, Mariage, Voyage, Fête, Travaux) et associez vos opérations.'
              : 'Track standalone budgets (Back to School, Wedding, Travel, Renovation) independently of monthly cycles.'}
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{lang === 'fr' ? 'Nouveau projet' : 'New project'}</span>
        </button>
      </div>

      {/* Add / Edit Form */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
              {editingId
                ? lang === 'fr'
                  ? 'Modifier le projet'
                  : 'Edit project'
                : lang === 'fr'
                  ? 'Créer un budget d’événement / projet'
                  : 'Create an event / project budget'}
            </h4>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="min-h-[36px] min-w-[36px] rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                {lang === 'fr' ? 'Nom du projet / événement' : 'Project / event name'}
              </label>
              <input
                type="text"
                required
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={lang === 'fr' ? 'Ex : Rentrée scolaire, Tabaski, Voyage…' : 'e.g. Back to school, Holiday trip…'}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                {lang === 'fr' ? 'Budget plafond (FCFA)' : 'Budget cap (FCFA)'}
              </label>
              <input
                type="number"
                inputMode="numeric"
                required
                min={1}
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                placeholder="150000"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-sm font-bold tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                {lang === 'fr' ? 'Date de début (optionnel)' : 'Start date (optional)'}
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-sm tabular-nums text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                {lang === 'fr' ? 'Date de fin (optionnel)' : 'End date (optional)'}
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-sm tabular-nums text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              {lang === 'fr' ? 'Note (optionnel)' : 'Note (optional)'}
            </label>
            <input
              type="text"
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={lang === 'fr' ? 'Détails, participants, lieu…' : 'Details, location…'}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-sm text-slate-900 dark:text-white"
            />
          </div>

          {/* Color + Icon Picker */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                {lang === 'fr' ? 'Couleur' : 'Color'}
              </span>
              <div className="flex flex-wrap gap-2">
                {CUSTOM_COLOR_OPTIONS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    className={`w-8 h-8 rounded-lg transition-transform ${
                      color === c ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white scale-105' : ''
                    }`}
                    style={{ backgroundColor: c }}
                    aria-label={c}
                  />
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                {lang === 'fr' ? 'Icône' : 'Icon'}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {CUSTOM_ICON_OPTIONS.slice(0, 10).map((ic) => (
                  <button
                    key={ic.id}
                    type="button"
                    onClick={() => setIcon(ic.id)}
                    aria-label={lang === 'fr' ? ic.labelFr : ic.labelEn}
                    className={`w-9 h-9 rounded-lg flex items-center justify-center border transition-colors ${
                      icon === ic.id
                        ? 'border-[#0F3D91] bg-[#0F3D91]/10 text-[#0F3D91] dark:text-blue-400'
                        : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <IconByName name={ic.id} className="w-4 h-4" />
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-600 dark:text-slate-300"
            >
              {lang === 'fr' ? 'Annuler' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-xl bg-[#0F3D91] hover:bg-[#1D4ED8] text-white text-sm font-bold"
            >
              {lang === 'fr' ? 'Enregistrer' : 'Save'}
            </button>
          </div>
        </form>
      )}

      {/* Projects List */}
      {projects.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-8 text-center">
          <FolderKanban className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
          <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
            {lang === 'fr' ? 'Aucun projet créé' : 'No project created yet'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
            {lang === 'fr'
              ? 'Créez une enveloppe pour suivre séparément le coût d’un événement (fête, rentrée, voyage, chantier).'
              : 'Create a dedicated envelope to track the total cost of an event or project.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {projects.map((p) => {
            const stats = projectStats.get(p.id) ?? { spent: 0, income: 0, items: [] };
            const pct = p.budget > 0 ? Math.min(100, Math.round((stats.spent / p.budget) * 100)) : 0;
            const over = stats.spent > p.budget;
            const remaining = p.budget - stats.spent;
            const isExpanded = expandedId === p.id;

            return (
              <div
                key={p.id}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-11 h-11 rounded-xl flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: p.color }}
                      >
                        <IconByName name={p.icon} className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {p.name}
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          {stats.items.length}{' '}
                          {lang === 'fr'
                            ? `opération${stats.items.length > 1 ? 's' : ''}`
                            : `transaction${stats.items.length !== 1 ? 's' : ''}`}
                          {p.startDate && ` · ${formatDateLocalized(p.startDate, lang)}`}
                          {p.endDate && ` → ${formatDateLocalized(p.endDate, lang)}`}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(p)}
                        aria-label={lang === 'fr' ? 'Modifier' : 'Edit'}
                        className="min-h-[36px] min-w-[36px] rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteProject(p.id)}
                        aria-label={lang === 'fr' ? 'Supprimer' : 'Delete'}
                        className="min-h-[36px] min-w-[36px] rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center justify-center"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {p.note && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">{p.note}</p>
                  )}

                  {/* Progress Bar */}
                  <div className="mt-4">
                    <div className="flex items-baseline justify-between gap-2 text-xs mb-1.5">
                      <span className="font-bold tabular-nums text-slate-900 dark:text-white">
                        {formatFCFA(stats.spent, lang, undefined, masked)}{' '}
                        <span className="font-normal text-slate-500 dark:text-slate-400">
                          / {formatFCFA(p.budget, lang, undefined, masked)}
                        </span>
                      </span>
                      <span
                        className={`font-bold tabular-nums ${
                          over
                            ? 'text-red-600 dark:text-red-400'
                            : pct >= 80
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {over
                          ? `${lang === 'fr' ? 'Dépassé de' : 'Over by'} ${formatFCFA(Math.abs(remaining), lang, undefined, masked)}`
                          : `${lang === 'fr' ? 'Reste' : 'Left'} ${formatFCFA(remaining, lang, undefined, masked)}`}
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: over ? '#DC2626' : p.color,
                        }}
                      />
                    </div>
                    {stats.income > 0 && (
                      <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-1.5 tabular-nums">
                        {lang === 'fr' ? 'Contributions / entrées liées :' : 'Linked contributions / inflows:'}{' '}
                        {formatFCFA(stats.income, lang, '+', masked)}
                      </p>
                    )}
                  </div>
                </div>

                {/* Actions Row */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => onAddTransactionForProject(p.id)}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{lang === 'fr' ? 'Ajouter une dépense' : 'Add expense'}</span>
                  </button>

                  {stats.items.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : p.id)}
                      className="min-h-[38px] px-2.5 text-xs font-semibold text-[#0F3D91] dark:text-blue-400 inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      <span>
                        {isExpanded
                          ? lang === 'fr'
                            ? 'Masquer le détail'
                            : 'Hide details'
                          : lang === 'fr'
                            ? 'Voir les opérations'
                            : 'View transactions'}
                      </span>
                      {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                  )}
                </div>

                {/* Linked Transactions */}
                {isExpanded && stats.items.length > 0 && (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800 pt-2">
                    {stats.items.map((tx) => (
                      <button
                        key={tx.id}
                        type="button"
                        onClick={() => onEditTransaction(tx)}
                        className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 rounded-lg px-2 transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                            {tx.title}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {formatDateLocalized(tx.date, lang)} ·{' '}
                            {getCategoryLabel(tx.category, lang, customCategories)}
                          </p>
                        </div>
                        <span
                          className={`text-xs font-bold tabular-nums whitespace-nowrap ${
                            tx.type === 'income'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {formatFCFA(tx.amount, lang, tx.type === 'income' ? '+' : '-', masked)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
