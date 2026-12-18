import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Receipt,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { DebtRecord, Language, PaymentMethod, Transaction } from '../types';
import { PAYMENT_METHODS, formatFCFA, toISODate } from '../i18n';

interface SplitParticipant {
  id: string;
  name: string;
  isMe: boolean;
  customAmount: string;
}

interface GroupSplitSectionProps {
  lang: Language;
  masked: boolean;
  onCreateDebtsFromSplit: (
    debts: Omit<DebtRecord, 'id' | 'createdAt'>[],
    expenseTx?: Omit<Transaction, 'id' | 'createdAt'>
  ) => void;
  onNotify: (message: string) => void;
}

export function GroupSplitSection({
  lang,
  masked,
  onCreateDebtsFromSplit,
  onNotify,
}: GroupSplitSectionProps) {
  const [title, setTitle] = useState('');
  const [totalInput, setTotalInput] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('mobile_money');
  const [splitMode, setSplitMode] = useState<'equal' | 'custom'>('equal');
  const [paidByMe, setPaidByMe] = useState(true);
  const [alsoLogExpense, setAlsoLogExpense] = useState(true);
  const [copied, setCopied] = useState(false);

  const [participants, setParticipants] = useState<SplitParticipant[]>([
    { id: 'p-me', name: lang === 'fr' ? 'Moi' : 'Me', isMe: true, customAmount: '' },
    { id: 'p-2', name: 'Aminata', isMe: false, customAmount: '' },
    { id: 'p-3', name: 'Kofi', isMe: false, customAmount: '' },
  ]);

  useEffect(() => {
    setParticipants((prev) =>
      prev.map((p) => (p.isMe ? { ...p, name: lang === 'fr' ? 'Moi' : 'Me' } : p))
    );
  }, [lang]);

  const totalAmount = Math.max(0, Math.round(Number(totalInput.replace(/\s+/g, '')) || 0));

  const shares = useMemo(() => {
    const count = Math.max(participants.length, 1);
    if (splitMode === 'equal') {
      const base = Math.floor(totalAmount / count);
      const remainder = totalAmount - base * count;
      return participants.map((p, idx) => ({
        ...p,
        share: base + (idx === 0 ? remainder : 0),
      }));
    }
    return participants.map((p) => ({
      ...p,
      share: Math.max(0, Math.round(Number(p.customAmount.replace(/\s+/g, '')) || 0)),
    }));
  }, [participants, splitMode, totalAmount]);

  const assignedTotal = shares.reduce((s, p) => s + p.share, 0);
  const customDiff = totalAmount - assignedTotal;
  const othersOwed = shares.filter((p) => !p.isMe && p.share > 0);
  const myShare = shares.find((p) => p.isMe)?.share ?? 0;

  const addParticipant = () => {
    setParticipants((prev) => [
      ...prev,
      {
        id: `p-${Date.now()}-${prev.length}`,
        name: `${lang === 'fr' ? 'Personne' : 'Person'} ${prev.length + 1}`,
        isMe: false,
        customAmount: '',
      },
    ]);
  };

  const removeParticipant = (id: string) => {
    if (participants.length <= 2) return;
    setParticipants((prev) => prev.filter((p) => p.id !== id));
  };

  const updateParticipant = (id: string, patch: Partial<SplitParticipant>) => {
    setParticipants((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const buildSummaryText = () => {
    const label = title.trim() || (lang === 'fr' ? 'Dépense partagée' : 'Shared expense');
    const lines: string[] = [
      `MyBudget — ${label}`,
      `${lang === 'fr' ? 'Total' : 'Total'} : ${formatFCFA(totalAmount, lang)}`,
      '',
    ];
    for (const p of shares) {
      const status = p.isMe
        ? paidByMe
          ? lang === 'fr'
            ? '(payé)'
            : '(paid)'
          : lang === 'fr'
            ? '(ma part)'
            : '(my share)'
        : paidByMe
          ? lang === 'fr'
            ? 'à rembourser'
            : 'owes'
          : '';
      lines.push(`• ${p.name || 'Participant'} : ${formatFCFA(p.share, lang)} ${status}`.trim());
    }
    return lines.join('\n');
  };

  const handleCopySummary = async () => {
    if (totalAmount <= 0) return;
    const text = buildSummaryText();
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      onNotify(
        lang === 'fr'
          ? 'Résumé copié — prêt à coller sur WhatsApp ou SMS.'
          : 'Summary copied — ready to paste in WhatsApp or SMS.'
      );
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify(lang === 'fr' ? 'Impossible de copier automatiquement.' : 'Could not copy automatically.');
    }
  };

  const handleSendToDebts = () => {
    if (totalAmount <= 0) return;
    if (splitMode === 'custom' && customDiff !== 0) {
      onNotify(
        lang === 'fr'
          ? 'La somme des parts personnalisées doit être égale au montant total.'
          : 'Custom shares must add up to the total amount.'
      );
      return;
    }

    const label = title.trim() || (lang === 'fr' ? 'Dépense partagée' : 'Shared expense');
    const due = new Date();
    due.setDate(due.getDate() + 7);
    const dueISO = toISODate(due);

    const newDebts: Omit<DebtRecord, 'id' | 'createdAt'>[] = paidByMe
      ? othersOwed.map((p) => ({
          kind: 'lent' as const,
          personName: p.name.trim() || (lang === 'fr' ? 'Participant' : 'Participant'),
          totalAmount: p.share,
          paidAmount: 0,
          dueDate: dueISO,
          paymentMethod,
          note: `${lang === 'fr' ? 'Partage' : 'Split'} : ${label}`,
        }))
      : myShare > 0
        ? [
            {
              kind: 'borrowed' as const,
              personName:
                participants.find((p) => !p.isMe)?.name.trim() ||
                (lang === 'fr' ? 'Organisateur' : 'Organizer'),
              totalAmount: myShare,
              paidAmount: 0,
              dueDate: dueISO,
              paymentMethod,
              note: `${lang === 'fr' ? 'Ma part' : 'My share'} : ${label}`,
            },
          ]
        : [];

    const expenseTx: Omit<Transaction, 'id' | 'createdAt'> | undefined =
      alsoLogExpense && paidByMe
        ? {
            type: 'expense',
            amount: totalAmount,
            title: label,
            category: 'leisure',
            date: toISODate(new Date()),
            paymentMethod,
            note: `${lang === 'fr' ? 'Partagé entre' : 'Split between'} ${shares.length} ${lang === 'fr' ? 'personnes' : 'people'}`,
          }
        : undefined;

    if (newDebts.length === 0 && !expenseTx) {
      onNotify(
        lang === 'fr'
          ? 'Aucune part à enregistrer : ajustez les montants des participants.'
          : 'No share to record: please adjust participant amounts.'
      );
      return;
    }

    onCreateDebtsFromSplit(newDebts, expenseTx);
  };

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 space-y-5">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-[#0F3D91] dark:text-blue-400" />
            <span>
              {lang === 'fr'
                ? 'Partage de dépenses (Sortie, Coloc, Cérémonie)'
                : 'Group Expense Split Calculator'}
            </span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {lang === 'fr'
              ? 'Divisez une facture en parts égales ou personnalisées, partagez le récapitulatif et envoyez les parts dues dans Dettes & Prêts.'
              : 'Split any bill equally or with custom shares, copy a summary for WhatsApp, and send unpaid shares straight to Debts & Loans.'}
          </p>
        </div>

        {/* Core Bill Inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              {lang === 'fr' ? 'Libellé de la dépense' : 'Expense title'}
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={lang === 'fr' ? 'Ex : Dîner maquis, Achat groupe…' : 'e.g. Group dinner, Shared taxi…'}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              {lang === 'fr' ? 'Montant total (FCFA)' : 'Total amount (FCFA)'}
            </label>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              value={totalInput}
              onChange={(e) => setTotalInput(e.target.value)}
              placeholder="30000"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-sm font-bold tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              {lang === 'fr' ? 'Portefeuille utilisé' : 'Payment wallet'}
            </label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-sm text-slate-900 dark:text-white"
            >
              {PAYMENT_METHODS.map((pm) => (
                <option key={pm.id} value={pm.id}>
                  {lang === 'fr' ? pm.labelFr : pm.labelEn}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Mode & Payer Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => setSplitMode('equal')}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                splitMode === 'equal'
                  ? 'bg-white dark:bg-slate-700 text-[#0F3D91] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {lang === 'fr' ? 'Parts égales' : 'Equal split'}
            </button>
            <button
              type="button"
              onClick={() => setSplitMode('custom')}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                splitMode === 'custom'
                  ? 'bg-white dark:bg-slate-700 text-[#0F3D91] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {lang === 'fr' ? 'Montants libres' : 'Custom amounts'}
            </button>
          </div>

          <div className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => setPaidByMe(true)}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                paidByMe
                  ? 'bg-white dark:bg-slate-700 text-[#0F3D91] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {lang === 'fr' ? 'J’ai payé la note' : 'I paid the bill'}
            </button>
            <button
              type="button"
              onClick={() => setPaidByMe(false)}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                !paidByMe
                  ? 'bg-white dark:bg-slate-700 text-[#0F3D91] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {lang === 'fr' ? 'Quelqu’un d’autre a payé' : 'Someone else paid'}
            </button>
          </div>
        </div>

        {/* Participants List */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
              {lang === 'fr'
                ? `Participants (${participants.length})`
                : `Participants (${participants.length})`}
            </span>
            <button
              type="button"
              onClick={addParticipant}
              className="min-h-[36px] px-3 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{lang === 'fr' ? 'Ajouter une personne' : 'Add person'}</span>
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden">
            {shares.map((p) => (
              <div
                key={p.id}
                className="p-3 bg-white dark:bg-slate-900 flex flex-wrap sm:flex-nowrap items-center gap-3"
              >
                <input
                  type="text"
                  value={p.name}
                  onChange={(e) => updateParticipant(p.id, { name: e.target.value })}
                  disabled={p.isMe}
                  className={`flex-1 min-w-[140px] min-h-[40px] px-3 rounded-lg border text-sm font-semibold ${
                    p.isMe
                      ? 'border-transparent bg-slate-50 dark:bg-slate-800/50 text-[#0F3D91] dark:text-blue-400'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-900 dark:text-white'
                  }`}
                />

                {splitMode === 'custom' ? (
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={p.customAmount}
                    onChange={(e) => updateParticipant(p.id, { customAmount: e.target.value })}
                    placeholder="0 FCFA"
                    className="w-36 min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-sm font-bold tabular-nums text-right text-slate-900 dark:text-white"
                  />
                ) : (
                  <span className="text-sm font-extrabold tabular-nums text-slate-900 dark:text-white whitespace-nowrap min-w-[110px] text-right">
                    {formatFCFA(p.share, lang, undefined, masked)}
                  </span>
                )}

                {!p.isMe && participants.length > 2 ? (
                  <button
                    type="button"
                    onClick={() => removeParticipant(p.id)}
                    aria-label={lang === 'fr' ? 'Retirer' : 'Remove'}
                    className="min-h-[38px] min-w-[38px] rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center justify-center shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                ) : (
                  <span className="w-[38px] shrink-0 text-[11px] font-semibold text-slate-400 text-center">
                    {p.isMe ? (lang === 'fr' ? 'Vous' : 'You') : ''}
                  </span>
                )}
              </div>
            ))}
          </div>

          {splitMode === 'custom' && totalAmount > 0 && customDiff !== 0 && (
            <p
              className={`text-xs font-semibold tabular-nums ${
                customDiff > 0
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-red-600 dark:text-red-400'
              }`}
            >
              {customDiff > 0
                ? lang === 'fr'
                  ? `Il reste ${formatFCFA(customDiff, lang)} à répartir.`
                  : `${formatFCFA(customDiff, lang)} remaining to assign.`
                : lang === 'fr'
                  ? `Dépassement de ${formatFCFA(Math.abs(customDiff), lang)} par rapport au total.`
                  : `Exceeds total by ${formatFCFA(Math.abs(customDiff), lang)}.`}
            </p>
          )}
        </div>

        {/* Summary & Actions */}
        {totalAmount > 0 && (
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="text-xs text-slate-600 dark:text-slate-300 space-y-0.5">
                <p>
                  {lang === 'fr' ? 'Votre part personnelle :' : 'Your personal share:'}{' '}
                  <strong className="text-slate-900 dark:text-white tabular-nums">
                    {formatFCFA(myShare, lang, undefined, masked)}
                  </strong>
                </p>
                {paidByMe && (
                  <p>
                    {lang === 'fr'
                      ? `À récupérer auprès de ${othersOwed.length} personne(s) :`
                      : `To collect from ${othersOwed.length} person(s):`}{' '}
                    <strong className="text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {formatFCFA(
                        othersOwed.reduce((s, o) => s + o.share, 0),
                        lang,
                        undefined,
                        masked
                      )}
                    </strong>
                  </p>
                )}
              </div>

              {paidByMe && (
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={alsoLogExpense}
                    onChange={(e) => setAlsoLogExpense(e.target.checked)}
                    className="w-4 h-4 rounded accent-[#0F3D91]"
                  />
                  <span>
                    {lang === 'fr'
                      ? 'Enregistrer aussi la dépense totale'
                      : 'Also log full expense transaction'}
                  </span>
                </label>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleSendToDebts}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap"
              >
                <Receipt className="w-4 h-4" />
                <span>
                  {paidByMe
                    ? lang === 'fr'
                      ? 'Envoyer dans Dettes & Prêts'
                      : 'Send to Debts & Loans'
                    : lang === 'fr'
                      ? 'Enregistrer ma part à rembourser'
                      : 'Record my owed share'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleCopySummary}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                <span>
                  {copied
                    ? lang === 'fr'
                      ? 'Copié !'
                      : 'Copied!'
                    : lang === 'fr'
                      ? 'Copier pour WhatsApp / SMS'
                      : 'Copy for WhatsApp / SMS'}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
