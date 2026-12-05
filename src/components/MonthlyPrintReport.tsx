import {
  BudgetSettings,
  CategoryConfig,
  Transaction,
  WalletTransfer,
} from '../types';
import {
  PAYMENT_METHODS,
  formatDateLocalized,
  formatFCFA,
  formatMonthLabel,
  getCategoryLabel,
  getPaymentMethodLabel,
} from '../i18n';
import { computeWalletBalances } from '../utils/storage';

interface MonthlyPrintReportProps {
  transactions: Transaction[];
  walletTransfers: WalletTransfer[];
  settings: BudgetSettings;
  customCategories: CategoryConfig[];
  reportMonth?: string;
}

/**
 * Hidden on screen, visible exclusively during browser print / Save as PDF.
 * Produces a clean A4 FCFA monthly statement without using window.open().
 */
export function MonthlyPrintReport({
  transactions,
  walletTransfers,
  settings,
  customCategories,
  reportMonth,
}: MonthlyPrintReportProps) {
  const lang = settings.language;
  const now = new Date();
  const defaultYearMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const currentYearMonth = reportMonth || defaultYearMonth;
  const monthTx = transactions
    .filter((tx) => tx.date.startsWith(currentYearMonth))
    .sort((a, b) => b.date.localeCompare(a.date));

  const monthIncome = monthTx
    .filter((tx) => tx.type === 'income')
    .reduce((s, tx) => s + tx.amount, 0);
  const monthExpense = monthTx
    .filter((tx) => tx.type === 'expense')
    .reduce((s, tx) => s + tx.amount, 0);
  const monthNet = monthIncome - monthExpense;

  const walletBalances = computeWalletBalances(
    transactions,
    walletTransfers,
    settings.walletOpeningBalances
  );

  const catTotals = new Map<string, number>();
  for (const tx of monthTx) {
    if (tx.type === 'expense') {
      catTotals.set(tx.category, (catTotals.get(tx.category) ?? 0) + tx.amount);
    }
  }
  const sortedCats = Array.from(catTotals.entries()).sort((a, b) => b[1] - a[1]);

  return (
    <div className="hidden print-only text-slate-900 bg-white">
      <div className="flex items-start justify-between border-b-2 border-[#0F3D91] pb-4 mb-6">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0F3D91]">
            My<span className="text-orange-600">Budget</span>
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {lang === 'fr' ? 'Bilan mensuel en FCFA' : 'Monthly FCFA Financial Statement'} —{' '}
            <strong>{formatMonthLabel(currentYearMonth, lang)}</strong>
          </p>
        </div>
        <div className="text-right text-xs text-slate-500">
          <p>
            {lang === 'fr' ? 'Généré le' : 'Generated on'}:{' '}
            {formatDateLocalized(now.toISOString().slice(0, 10), lang)}
          </p>
          <p>
            {monthTx.length} {lang === 'fr' ? 'opérations ce mois' : 'entries this month'}
          </p>
        </div>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        <div className="border border-slate-200 rounded-xl p-3">
          <p className="text-xs text-slate-500">{lang === 'fr' ? 'Revenus du mois' : 'Monthly Income'}</p>
          <p className="text-lg font-extrabold font-mono text-[#0F3D91] mt-1">
            {formatFCFA(monthIncome, lang, '+')}
          </p>
        </div>
        <div className="border border-slate-200 rounded-xl p-3">
          <p className="text-xs text-slate-500">{lang === 'fr' ? 'Dépenses du mois' : 'Monthly Expenses'}</p>
          <p className="text-lg font-extrabold font-mono text-orange-600 mt-1">
            {formatFCFA(monthExpense, lang, '-')}
          </p>
        </div>
        <div className="border border-slate-200 rounded-xl p-3">
          <p className="text-xs text-slate-500">{lang === 'fr' ? 'Solde net du mois' : 'Monthly Net'}</p>
          <p className="text-lg font-extrabold font-mono text-slate-900 mt-1">
            {formatFCFA(monthNet, lang, monthNet > 0 ? '+' : monthNet < 0 ? '-' : undefined)}
          </p>
        </div>
      </div>

      {/* Wallet Balances */}
      <div className="mb-6">
        <h2 className="text-sm font-bold text-slate-900 mb-2">
          {lang === 'fr' ? 'Soldes actuels par portefeuille' : 'Current Wallet Balances'}
        </h2>
        <div className="grid grid-cols-4 gap-3">
          {PAYMENT_METHODS.map((pm) => (
            <div key={pm.id} className="border border-slate-200 rounded-lg p-2.5">
              <p className="text-[11px] text-slate-500">{lang === 'fr' ? pm.labelFr : pm.labelEn}</p>
              <p className="text-sm font-bold font-mono text-slate-900 mt-0.5">
                {formatFCFA(walletBalances[pm.id], lang)}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Category Breakdown */}
      {sortedCats.length > 0 && (
        <div className="mb-6">
          <h2 className="text-sm font-bold text-slate-900 mb-2">
            {lang === 'fr' ? 'Répartition des dépenses par catégorie' : 'Expenses by Category'}
          </h2>
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-300 text-left text-slate-600">
                <th className="py-1.5">{lang === 'fr' ? 'Catégorie' : 'Category'}</th>
                <th className="py-1.5 text-right">{lang === 'fr' ? 'Montant' : 'Amount'}</th>
                <th className="py-1.5 text-right">%</th>
              </tr>
            </thead>
            <tbody>
              {sortedCats.map(([catId, total]) => (
                <tr key={catId} className="border-b border-slate-100">
                  <td className="py-1.5 font-medium">
                    {getCategoryLabel(catId, lang, customCategories)}
                  </td>
                  <td className="py-1.5 text-right font-mono">{formatFCFA(total, lang)}</td>
                  <td className="py-1.5 text-right font-mono">
                    {monthExpense > 0 ? Math.round((total / monthExpense) * 100) : 0}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Monthly Transactions Ledger */}
      <div>
        <h2 className="text-sm font-bold text-slate-900 mb-2">
          {lang === 'fr' ? 'Détail des transactions du mois' : 'Monthly Transactions Ledger'}
        </h2>
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="border-b border-slate-300 text-left text-slate-600">
              <th className="py-1.5">{lang === 'fr' ? 'Date' : 'Date'}</th>
              <th className="py-1.5">{lang === 'fr' ? 'Libellé' : 'Description'}</th>
              <th className="py-1.5">{lang === 'fr' ? 'Catégorie' : 'Category'}</th>
              <th className="py-1.5">{lang === 'fr' ? 'Portefeuille' : 'Wallet'}</th>
              <th className="py-1.5 text-right">{lang === 'fr' ? 'Montant' : 'Amount'}</th>
            </tr>
          </thead>
          <tbody>
            {monthTx.map((tx) => (
              <tr key={tx.id} className="border-b border-slate-100">
                <td className="py-1.5 font-mono">{tx.date}</td>
                <td className="py-1.5 font-medium">{tx.title}</td>
                <td className="py-1.5">{getCategoryLabel(tx.category, lang, customCategories)}</td>
                <td className="py-1.5">{getPaymentMethodLabel(tx.paymentMethod, lang)}</td>
                <td
                  className={`py-1.5 text-right font-mono font-bold ${
                    tx.type === 'income' ? 'text-[#0F3D91]' : 'text-orange-600'
                  }`}
                >
                  {formatFCFA(tx.amount, lang, tx.type === 'income' ? '+' : '-')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
