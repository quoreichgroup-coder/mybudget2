import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Calculator,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Landmark,
  Repeat,
  RotateCcw,
} from 'lucide-react';
import {
  DebtRecord,
  Language,
  PaymentMethod,
  RecurringRule,
  Transaction,
} from '../types';
import {
  PAYMENT_METHODS,
  formatDateLocalized,
  formatFCFA,
  formatShortFCFA,
  toISODate,
} from '../i18n';
import {
  AmortizationMethod,
  computeLoanSchedule,
  exportAmortizationCSV,
} from '../utils/loanCalculator';

interface LoanCalculatorSectionProps {
  transactions: Transaction[];
  lang: Language;
  masked: boolean;
  onSaveDebt: (debt: Omit<DebtRecord, 'id' | 'createdAt'>) => void;
  onSaveRecurring: (rule: Omit<RecurringRule, 'id' | 'createdAt'>) => void;
  onNotify: (message: string) => void;
}

interface LoanPreset {
  id: string;
  labelFr: string;
  labelEn: string;
  amount: number;
  rate: number;
  durationValue: number;
  durationUnit: 'months' | 'years';
  insurance: number;
  fee: number;
}

const LOAN_PRESETS: LoanPreset[] = [
  {
    id: 'personal',
    labelFr: 'Prêt personnel',
    labelEn: 'Personal loan',
    amount: 1_500_000,
    rate: 10,
    durationValue: 24,
    durationUnit: 'months',
    insurance: 0.35,
    fee: 25_000,
  },
  {
    id: 'auto',
    labelFr: 'Crédit auto / moto',
    labelEn: 'Auto loan',
    amount: 5_000_000,
    rate: 9,
    durationValue: 4,
    durationUnit: 'years',
    insurance: 0.4,
    fee: 50_000,
  },
  {
    id: 'mortgage',
    labelFr: 'Prêt immobilier',
    labelEn: 'Mortgage',
    amount: 25_000_000,
    rate: 7.5,
    durationValue: 15,
    durationUnit: 'years',
    insurance: 0.35,
    fee: 250_000,
  },
  {
    id: 'sme',
    labelFr: 'Microcrédit / PME',
    labelEn: 'SME / Microcredit',
    amount: 500_000,
    rate: 14,
    durationValue: 12,
    durationUnit: 'months',
    insurance: 0,
    fee: 10_000,
  },
];

function getNextMonthFirstISO(): string {
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth() + 1, Math.min(now.getDate(), 28));
  return toISODate(next);
}

export function LoanCalculatorSection({
  transactions,
  lang,
  masked,
  onSaveDebt,
  onSaveRecurring,
  onNotify,
}: LoanCalculatorSectionProps) {
  const [loanLabel, setLoanLabel] = useState(
    lang === 'fr' ? 'Prêt bancaire' : 'Bank loan'
  );
  const [principalInput, setPrincipalInput] = useState('2000000');
  const [rateInput, setRateInput] = useState('9.5');
  const [durationInput, setDurationInput] = useState('36');
  const [durationUnit, setDurationUnit] = useState<'months' | 'years'>('months');
  const [insuranceInput, setInsuranceInput] = useState('0.35');
  const [feeInput, setFeeInput] = useState('25000');
  const [method, setMethod] = useState<AmortizationMethod>('constant_payment');
  const [startDate, setStartDate] = useState<string>(() => getNextMonthFirstISO());
  const [wallet, setWallet] = useState<PaymentMethod>('transfer');

  // Schedule display state
  const [tableView, setTableView] = useState<'monthly' | 'yearly'>('monthly');
  const [showAllRows, setShowAllRows] = useState(false);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  const principal = Math.min(
    500_000_000,
    Math.max(0, Number(principalInput.replace(/\D/g, '')) || 0)
  );
  const annualRatePct = Math.min(
    50,
    Math.max(0, Number(rateInput.replace(',', '.')) || 0)
  );
  const rawDuration = Math.max(1, Math.round(Number(durationInput.replace(/\D/g, '')) || 1));
  const totalMonths = Math.min(
    360,
    Math.max(1, durationUnit === 'years' ? rawDuration * 12 : rawDuration)
  );
  const annualInsurancePct = Math.min(
    10,
    Math.max(0, Number(insuranceInput.replace(',', '.')) || 0)
  );
  const originationFee = Math.min(
    50_000_000,
    Math.max(0, Number(feeInput.replace(/\D/g, '')) || 0)
  );

  const schedule = useMemo(
    () =>
      computeLoanSchedule({
        principal,
        annualRatePct,
        months: totalMonths,
        annualInsurancePct,
        originationFee,
        method,
        startDate,
      }),
    [principal, annualRatePct, totalMonths, annualInsurancePct, originationFee, method, startDate]
  );

  // Compute user's average monthly income over the last 3 active months for real debt-to-income ratio
  const avgMonthlyIncome = useMemo(() => {
    const byMonth = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.type !== 'income' || tx.date.length < 7) continue;
      const ym = tx.date.slice(0, 7);
      byMonth.set(ym, (byMonth.get(ym) ?? 0) + tx.amount);
    }
    const recent = Array.from(byMonth.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, 3);
    if (recent.length === 0) return 0;
    return Math.round(recent.reduce((sum, [, val]) => sum + val, 0) / recent.length);
  }, [transactions]);

  const debtToIncomePct =
    avgMonthlyIncome > 0 && schedule.firstMonthlyPayment > 0
      ? Math.round((schedule.firstMonthlyPayment / avgMonthlyIncome) * 100)
      : null;

  const applyPreset = (preset: LoanPreset) => {
    setLoanLabel(lang === 'fr' ? preset.labelFr : preset.labelEn);
    setPrincipalInput(String(preset.amount));
    setRateInput(String(preset.rate));
    setDurationInput(String(preset.durationValue));
    setDurationUnit(preset.durationUnit);
    setInsuranceInput(String(preset.insurance));
    setFeeInput(String(preset.fee));
    setHoveredIdx(null);
    setSelectedIdx(null);
    setShowAllRows(false);
  };

  const handleReset = () => {
    setLoanLabel(lang === 'fr' ? 'Prêt bancaire' : 'Bank loan');
    setPrincipalInput('2000000');
    setRateInput('9.5');
    setDurationInput('36');
    setDurationUnit('months');
    setInsuranceInput('0.35');
    setFeeInput('25000');
    setMethod('constant_payment');
    setStartDate(getNextMonthFirstISO());
    setShowAllRows(false);
    setHoveredIdx(null);
    setSelectedIdx(null);
  };

  // Sample chart points (at most 24 evenly spaced points including installment 1 and last)
  const chartPoints = useMemo(() => {
    const rows = schedule.rows;
    if (rows.length === 0) return [];
    const maxPts = 24;
    if (rows.length <= maxPts) return rows;
    const sampled = [];
    for (let i = 0; i < maxPts; i++) {
      const idx = Math.round((i * (rows.length - 1)) / (maxPts - 1));
      sampled.push(rows[idx]);
    }
    return sampled;
  }, [schedule.rows]);

  const chart = useMemo(() => {
    const width = 680;
    const height = 215;
    const padLeft = 56;
    const padRight = 18;
    const padTop = 18;
    const padBottom = 30;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const maxVal = Math.max(
      schedule.principal,
      schedule.totalInterest,
      10_000
    );

    const n = Math.max(1, chartPoints.length);
    const xAt = (i: number) =>
      n === 1 ? padLeft + plotW / 2 : padLeft + (i / (n - 1)) * plotW;
    const yAt = (val: number) => padTop + (1 - val / maxVal) * plotH;

    const balancePath = chartPoints
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(pt.remainingBalance).toFixed(1)}`)
      .join(' ');

    const balanceArea =
      chartPoints.length > 0
        ? `${balancePath} L ${xAt(chartPoints.length - 1).toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${xAt(0).toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
        : '';

    const interestPath = chartPoints
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(pt.cumulativeInterest).toFixed(1)}`)
      .join(' ');

    const yTicks = [0, 1, 2, 3].map((step) => {
      const value = (maxVal * (3 - step)) / 3;
      return { value, y: yAt(value) };
    });

    return {
      width,
      height,
      padLeft,
      padRight,
      padTop,
      padBottom,
      plotW,
      plotH,
      xAt,
      yAt,
      balancePath,
      balanceArea,
      interestPath,
      yTicks,
    };
  }, [chartPoints, schedule.principal, schedule.totalInterest]);

  const activePointIdx = hoveredIdx ?? selectedIdx;
  const activePoint =
    activePointIdx !== null && chartPoints[activePointIdx]
      ? chartPoints[activePointIdx]
      : null;

  // Composition bar percentages
  const totalBase = Math.max(1, schedule.totalRepaid);
  const principalSharePct = Math.round((schedule.principal / totalBase) * 100);
  const interestSharePct = Math.round((schedule.totalInterest / totalBase) * 100);
  const extrasSharePct = Math.max(0, 100 - principalSharePct - interestSharePct);

  const hasInsuranceColumn = schedule.totalInsurance > 0;
  const visibleMonthlyRows =
    showAllRows || schedule.rows.length <= 24
      ? schedule.rows
      : schedule.rows.slice(0, 24);

  const handleTrackInDebts = () => {
    if (schedule.principal <= 0) return;
    const cleanName = loanLabel.trim() || (lang === 'fr' ? 'Prêt bancaire' : 'Bank loan');
    onSaveDebt({
      kind: 'borrowed',
      personName: cleanName.slice(0, 100),
      totalAmount: schedule.totalRepaid,
      paidAmount: 0,
      dueDate: schedule.endDate,
      paymentMethod: wallet,
      note:
        lang === 'fr'
          ? `Crédit ${formatFCFA(schedule.principal, lang)} à ${annualRatePct}% sur ${schedule.months} mois · Mensualité : ${formatFCFA(schedule.firstMonthlyPayment, lang)}`
          : `Loan ${formatFCFA(schedule.principal, lang)} at ${annualRatePct}% over ${schedule.months} mo · Monthly: ${formatFCFA(schedule.firstMonthlyPayment, lang)}`,
    });
  };

  const handleCreateRecurringInstallment = () => {
    if (schedule.firstMonthlyPayment <= 0) return;
    const cleanName = loanLabel.trim() || (lang === 'fr' ? 'Prêt bancaire' : 'Bank loan');
    onSaveRecurring({
      type: 'expense',
      title: `${lang === 'fr' ? 'Mensualité' : 'Loan payment'} — ${cleanName}`.slice(0, 120),
      amount: schedule.firstMonthlyPayment,
      category: 'housing',
      paymentMethod: wallet,
      frequency: 'monthly',
      nextDueDate: startDate,
      active: true,
      note:
        lang === 'fr'
          ? `${schedule.months} échéances à ${annualRatePct}% (fin le ${formatDateLocalized(schedule.endDate, lang)})`
          : `${schedule.months} installments at ${annualRatePct}% (ends ${formatDateLocalized(schedule.endDate, lang)})`,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header + Quick Presets */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#0F3D91] dark:text-blue-300 flex items-center justify-center shrink-0">
              <Landmark className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                {lang === 'fr'
                  ? 'Simulateur de crédit & prêt bancaire (FCFA)'
                  : 'Bank Loan & Credit Calculator (FCFA)'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {lang === 'fr'
                  ? 'Calculez vos mensualités, le coût total du crédit et votre tableau d’amortissement complet mois par mois.'
                  : 'Estimate monthly installments, total interest cost, and a complete month-by-month amortization schedule.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleReset}
            className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-[#1D4ED8] hover:text-[#0F3D91] dark:hover:text-blue-400 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap self-start shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{lang === 'fr' ? 'Réinitialiser' : 'Reset'}</span>
          </button>
        </div>

        {/* Interactive Loan Scenario Presets */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mr-1">
            {lang === 'fr' ? 'Scénarios types :' : 'Quick scenarios:'}
          </span>
          {LOAN_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset)}
              className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:border-[#1D4ED8] hover:bg-blue-50/70 dark:hover:bg-blue-950/40 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
            >
              {lang === 'fr' ? preset.labelFr : preset.labelEn}
            </button>
          ))}
        </div>

        {/* 2-Column Balanced Split: Parameters (Left) + Live Summary Hero (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch pt-2 border-t border-slate-100 dark:border-slate-800">
          {/* Left: Loan Inputs */}
          <div className="lg:col-span-6 space-y-4">
            {/* Label + Principal */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="loan-label"
                  className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
                >
                  {lang === 'fr' ? 'Intitulé du prêt / Banque' : 'Loan label / Bank'}
                </label>
                <input
                  id="loan-label"
                  type="text"
                  maxLength={80}
                  value={loanLabel}
                  onChange={(e) => setLoanLabel(e.target.value)}
                  placeholder={lang === 'fr' ? 'Ex : Crédit immobilier' : 'e.g. Home mortgage'}
                  className="w-full h-11 px-3.5 text-sm font-medium bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div>
                <label
                  htmlFor="loan-wallet"
                  className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
                >
                  {lang === 'fr' ? 'Compte de prélèvement' : 'Payment account'}
                </label>
                <select
                  id="loan-wallet"
                  value={wallet}
                  onChange={(e) => setWallet(e.target.value as PaymentMethod)}
                  className="w-full h-11 px-3 text-sm font-medium bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
                >
                  {PAYMENT_METHODS.map((pm) => (
                    <option key={pm.id} value={pm.id}>
                      {lang === 'fr' ? pm.labelFr : pm.labelEn}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Principal Amount + Range Slider */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="loan-principal"
                  className="text-xs font-semibold text-slate-600 dark:text-slate-300"
                >
                  {lang === 'fr' ? 'Montant emprunté (FCFA)' : 'Loan principal (FCFA)'}
                </label>
                <span className="text-xs font-mono tabular-nums font-bold text-[#0F3D91] dark:text-blue-400">
                  {formatFCFA(principal, lang, undefined, masked)}
                </span>
              </div>
              <div className="relative">
                <input
                  id="loan-principal"
                  type="text"
                  inputMode="numeric"
                  value={
                    principal > 0
                      ? new Intl.NumberFormat(lang === 'fr' ? 'fr-FR' : 'en-US').format(principal)
                      : ''
                  }
                  onChange={(e) => setPrincipalInput(e.target.value.replace(/\D/g, '').slice(0, 9))}
                  placeholder="2 000 000"
                  className="w-full h-12 pl-4 pr-16 text-base font-extrabold font-mono tabular-nums bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
                />
                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                  FCFA
                </span>
              </div>
              <input
                type="range"
                aria-label={lang === 'fr' ? 'Curseur montant emprunté' : 'Loan amount slider'}
                min={100_000}
                max={50_000_000}
                step={100_000}
                value={Math.min(50_000_000, Math.max(100_000, principal))}
                onChange={(e) => setPrincipalInput(e.target.value)}
                className="w-full mt-2 accent-[#0F3D91] cursor-pointer"
              />
            </div>

            {/* Annual Rate + Duration */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="loan-rate"
                  className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
                >
                  {lang === 'fr' ? 'Taux annuel (%)' : 'Annual interest rate (%)'}
                </label>
                <div className="relative">
                  <input
                    id="loan-rate"
                    type="text"
                    inputMode="decimal"
                    value={rateInput}
                    onChange={(e) =>
                      setRateInput(e.target.value.replace(/[^0-9.,]/g, '').slice(0, 6))
                    }
                    placeholder="9.5"
                    className="w-full h-11 pl-3.5 pr-9 text-sm font-bold font-mono tabular-nums bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                    %
                  </span>
                </div>
                <input
                  type="range"
                  aria-label={lang === 'fr' ? 'Curseur taux annuel' : 'Annual rate slider'}
                  min={0}
                  max={25}
                  step={0.25}
                  value={Math.min(25, annualRatePct)}
                  onChange={(e) => setRateInput(e.target.value)}
                  className="w-full mt-2 accent-[#0F3D91] cursor-pointer"
                />
              </div>

              <div>
                <label
                  htmlFor="loan-duration"
                  className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
                >
                  {lang === 'fr' ? 'Durée de remboursement' : 'Repayment term'}
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    id="loan-duration"
                    type="text"
                    inputMode="numeric"
                    value={durationInput}
                    onChange={(e) =>
                      setDurationInput(e.target.value.replace(/\D/g, '').slice(0, 3))
                    }
                    placeholder="36"
                    className="flex-1 min-w-0 h-11 px-3.5 text-sm font-bold font-mono tabular-nums bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
                  />
                  <div className="inline-grid grid-cols-2 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-xl h-11 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (durationUnit === 'years') {
                          setDurationUnit('months');
                          setDurationInput(String(Math.min(360, rawDuration * 12)));
                        }
                      }}
                      className={`px-2.5 text-xs font-bold rounded-lg transition-colors whitespace-nowrap ${
                        durationUnit === 'months'
                          ? 'bg-[#0F3D91] text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {lang === 'fr' ? 'Mois' : 'Mo'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (durationUnit === 'months') {
                          setDurationUnit('years');
                          setDurationInput(String(Math.max(1, Math.min(30, Math.round(rawDuration / 12)))));
                        }
                      }}
                      className={`px-2.5 text-xs font-bold rounded-lg transition-colors whitespace-nowrap ${
                        durationUnit === 'years'
                          ? 'bg-[#0F3D91] text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {lang === 'fr' ? 'Ans' : 'Yr'}
                    </button>
                  </div>
                </div>
                <p className="mt-1.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {totalMonths} {lang === 'fr' ? 'échéances mensuelles' : 'monthly installments'} (
                  {(totalMonths / 12).toFixed(totalMonths % 12 === 0 ? 0 : 1)}{' '}
                  {lang === 'fr' ? 'an(s)' : 'yr'})
                </p>
              </div>
            </div>

            {/* Insurance + Origination Fee + First Installment Date */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="loan-insurance"
                  className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
                >
                  {lang === 'fr' ? 'Assurance (%/an)' : 'Insurance (%/yr)'}
                </label>
                <div className="relative">
                  <input
                    id="loan-insurance"
                    type="text"
                    inputMode="decimal"
                    value={insuranceInput}
                    onChange={(e) =>
                      setInsuranceInput(e.target.value.replace(/[^0-9.,]/g, '').slice(0, 5))
                    }
                    placeholder="0.35"
                    className="w-full h-11 pl-3 pr-8 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
                  />
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400 font-bold">
                    %
                  </span>
                </div>
              </div>

              <div>
                <label
                  htmlFor="loan-fee"
                  className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
                >
                  {lang === 'fr' ? 'Frais de dossier' : 'Origination fee'}
                </label>
                <input
                  id="loan-fee"
                  type="text"
                  inputMode="numeric"
                  value={
                    originationFee > 0
                      ? new Intl.NumberFormat(lang === 'fr' ? 'fr-FR' : 'en-US').format(originationFee)
                      : ''
                  }
                  onChange={(e) => setFeeInput(e.target.value.replace(/\D/g, '').slice(0, 8))}
                  placeholder="0 FCFA"
                  className="w-full h-11 px-3 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div>
                <label
                  htmlFor="loan-start-date"
                  className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
                >
                  {lang === 'fr' ? '1re échéance' : 'First payment'}
                </label>
                <input
                  id="loan-start-date"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full h-11 px-2.5 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
            </div>

            {/* Amortization Method Switch */}
            <div>
              <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                {lang === 'fr' ? 'Mode d’amortissement' : 'Amortization method'}
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                <button
                  type="button"
                  onClick={() => setMethod('constant_payment')}
                  className={`min-h-[40px] px-3 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                    method === 'constant_payment'
                      ? 'bg-[#0F3D91] text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {lang === 'fr' ? 'Mensualités constantes' : 'Constant payment'}
                </button>
                <button
                  type="button"
                  onClick={() => setMethod('constant_principal')}
                  className={`min-h-[40px] px-3 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                    method === 'constant_principal'
                      ? 'bg-[#0F3D91] text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {lang === 'fr' ? 'Amortissement constant' : 'Constant principal'}
                </button>
              </div>
            </div>
          </div>

          {/* Right: Focal Anchor Result Card + Breakdown */}
          <div className="lg:col-span-6 flex flex-col justify-between gap-4">
            {/* Primary Royal Blue Anchor Card */}
            <div className="rounded-2xl bg-gradient-to-br from-[#0B2F75] via-[#0F3D91] to-[#1D4ED8] text-white p-5 sm:p-6 flex flex-col justify-between gap-5">
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-blue-200">
                  <span>
                    {method === 'constant_payment'
                      ? lang === 'fr'
                        ? 'Mensualité estimée (assurance incluse)'
                        : 'Estimated monthly payment (incl. insurance)'
                      : lang === 'fr'
                        ? '1re mensualité (dégressive)'
                        : 'First monthly payment (declining)'}
                  </span>
                  <Calculator className="w-4 h-4 text-blue-200 shrink-0" />
                </div>
                <p className="mt-2 text-3xl sm:text-4xl font-extrabold tracking-tight font-mono tabular-nums break-words">
                  {formatFCFA(schedule.firstMonthlyPayment, lang, undefined, masked)}
                  <span className="text-sm font-semibold text-blue-200 ml-1.5">
                    / {lang === 'fr' ? 'mois' : 'mo'}
                  </span>
                </p>
                {method === 'constant_principal' && schedule.months > 1 && (
                  <p className="mt-1.5 text-xs text-blue-100 font-mono tabular-nums">
                    {lang === 'fr' ? 'Dernière mensualité' : 'Last payment'} :{' '}
                    <strong>{formatFCFA(schedule.lastMonthlyPayment, lang, undefined, masked)}</strong>{' '}
                    · {lang === 'fr' ? 'Moyenne' : 'Avg'} :{' '}
                    <strong>{formatFCFA(schedule.averageMonthlyPayment, lang, undefined, masked)}</strong>
                  </p>
                )}
              </div>

              {/* Debt-to-Income Check against User's Recorded Income */}
              {debtToIncomePct !== null && (
                <div className="pt-3.5 border-t border-white/15 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2">
                    {debtToIncomePct <= 33 ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
                    )}
                    <span className="text-blue-100">
                      {lang === 'fr' ? 'Taux d’endettement estimé' : 'Estimated debt-to-income'}
                    </span>
                  </div>
                  <span className="font-mono tabular-nums font-bold text-white whitespace-nowrap">
                    {debtToIncomePct}% ·{' '}
                    {debtToIncomePct <= 33
                      ? lang === 'fr'
                        ? 'Sain'
                        : 'Healthy'
                      : debtToIncomePct <= 40
                        ? lang === 'fr'
                          ? 'À surveiller'
                          : 'Caution'
                        : lang === 'fr'
                          ? 'Élevé (> 33%)'
                          : 'High (> 33%)'}
                  </span>
                </div>
              )}

              {/* 3 Key Figures inside Hero Strip */}
              <div className="pt-4 border-t border-white/15 grid grid-cols-3 gap-3 text-xs">
                <div>
                  <span className="text-blue-200 block">
                    {lang === 'fr' ? 'Total intérêts' : 'Total interest'}
                  </span>
                  <span className="mt-1 block text-sm sm:text-base font-extrabold font-mono tabular-nums text-orange-200">
                    {formatShortFCFA(schedule.totalInterest, lang, masked)} FCFA
                  </span>
                </div>
                <div>
                  <span className="text-blue-200 block">
                    {lang === 'fr' ? 'Coût du crédit' : 'Total credit cost'}
                  </span>
                  <span className="mt-1 block text-sm sm:text-base font-extrabold font-mono tabular-nums text-white">
                    {formatShortFCFA(schedule.totalCreditCost, lang, masked)} FCFA
                  </span>
                </div>
                <div>
                  <span className="text-blue-200 block">
                    {lang === 'fr' ? 'Fin du prêt' : 'Payoff date'}
                  </span>
                  <span className="mt-1 block text-sm sm:text-base font-extrabold font-mono tabular-nums text-white">
                    {schedule.rows.length > 0
                      ? formatDateLocalized(schedule.endDate, lang)
                      : '—'}
                  </span>
                </div>
              </div>
            </div>

            {/* Detailed Cost Composition Bar & Totals */}
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 p-4 space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {lang === 'fr' ? 'Montant total remboursé' : 'Total amount repaid'}
                </span>
                <span className="text-base font-extrabold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {formatFCFA(schedule.totalRepaid, lang, undefined, masked)}
                </span>
              </div>

              {/* Proportional Stacked Bar */}
              <div className="h-3 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden flex">
                <div
                  className="h-full bg-[#0F3D91] dark:bg-blue-500 transition-all duration-300"
                  style={{ width: `${principalSharePct}%` }}
                />
                <div
                  className="h-full bg-orange-500 transition-all duration-300"
                  style={{ width: `${interestSharePct}%` }}
                />
                {extrasSharePct > 0 && (
                  <div
                    className="h-full bg-emerald-600 transition-all duration-300"
                    style={{ width: `${extrasSharePct}%` }}
                  />
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs font-mono tabular-nums pt-0.5">
                <div className="flex items-center justify-between sm:block">
                  <span className="font-sans text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#0F3D91] dark:bg-blue-500 shrink-0" />
                    {lang === 'fr' ? 'Capital' : 'Principal'} ({principalSharePct}%)
                  </span>
                  <span className="sm:block font-bold text-slate-900 dark:text-slate-100">
                    {formatFCFA(schedule.principal, lang, undefined, masked)}
                  </span>
                </div>
                <div className="flex items-center justify-between sm:block">
                  <span className="font-sans text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-orange-500 shrink-0" />
                    {lang === 'fr' ? 'Intérêts' : 'Interest'} ({interestSharePct}%)
                  </span>
                  <span className="sm:block font-bold text-orange-600 dark:text-orange-400">
                    {formatFCFA(schedule.totalInterest, lang, undefined, masked)}
                  </span>
                </div>
                <div className="flex items-center justify-between sm:block">
                  <span className="font-sans text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 shrink-0" />
                    {lang === 'fr' ? 'Assur. & frais' : 'Ins. & fees'} ({extrasSharePct}%)
                  </span>
                  <span className="sm:block font-bold text-emerald-700 dark:text-emerald-400">
                    {formatFCFA(schedule.totalInsurance + schedule.originationFee, lang, undefined, masked)}
                  </span>
                </div>
              </div>
            </div>

            {/* Direct Integration CTAs: Save to Debts or Create Monthly Recurring */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={schedule.principal <= 0}
                onClick={handleTrackInDebts}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-45 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <Building2 className="w-4 h-4 shrink-0" />
                <span>
                  {lang === 'fr' ? 'Suivre dans Dettes & Prêts' : 'Track in Debts & Loans'}
                </span>
              </button>
              <button
                type="button"
                disabled={schedule.firstMonthlyPayment <= 0}
                onClick={handleCreateRecurringInstallment}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/60 border border-slate-200 dark:border-slate-700 disabled:opacity-45 text-slate-800 dark:text-slate-100 hover:text-[#0F3D91] dark:hover:text-blue-300 text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <Repeat className="w-4 h-4 shrink-0" />
                <span>
                  {lang === 'fr' ? 'Créer échéance mensuelle' : 'Add monthly recurring'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Remaining Balance vs Cumulative Interest Curve */}
      {chartPoints.length > 0 && (
        <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                {lang === 'fr'
                  ? 'Courbe d’amortissement du capital'
                  : 'Loan Amortization Curve'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'fr'
                  ? 'Évolution du capital restant dû et des intérêts cumulés jusqu’à la dernière échéance.'
                  : 'Remaining principal balance versus cumulative interest paid over the loan term.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span className="w-3 h-1 rounded-full bg-[#0F3D91] dark:bg-blue-400" />
                {lang === 'fr' ? 'Capital restant dû' : 'Remaining balance'}
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span className="w-3 h-1 rounded-full bg-orange-500" />
                {lang === 'fr' ? 'Intérêts cumulés' : 'Cumulative interest'}
              </span>
            </div>
          </div>

          <div className="relative select-none" onMouseLeave={() => setHoveredIdx(null)}>
            {activePoint && activePointIdx !== null && (
              <div
                className="pointer-events-none hidden sm:block absolute top-2 z-20 w-60 rounded-2xl bg-slate-900/95 dark:bg-slate-800/95 text-white border border-slate-700/80 shadow-xl p-3 text-xs"
                style={{
                  left:
                    activePointIdx >= chartPoints.length / 2
                      ? `${Math.max(2, (chart.xAt(activePointIdx) / chart.width) * 100 - 36)}%`
                      : `${Math.min(62, (chart.xAt(activePointIdx) / chart.width) * 100 + 3)}%`,
                }}
              >
                <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-white/10">
                  <span className="font-bold">
                    {lang === 'fr' ? `Échéance #${activePoint.installment}` : `Installment #${activePoint.installment}`}
                  </span>
                  <span className="text-[11px] text-slate-300 font-mono">
                    {formatDateLocalized(activePoint.date, lang)}
                  </span>
                </div>
                <div className="space-y-1 font-mono tabular-nums">
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-300">
                      {lang === 'fr' ? 'Capital restant' : 'Remaining'}
                    </span>
                    <span className="font-bold text-blue-300">
                      {formatFCFA(activePoint.remainingBalance, lang, undefined, masked)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-300">
                      {lang === 'fr' ? 'Intérêts cumulés' : 'Cum. interest'}
                    </span>
                    <span className="font-bold text-orange-300">
                      {formatFCFA(activePoint.cumulativeInterest, lang, undefined, masked)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-400 pt-1 border-t border-white/10">
                    <span className="font-sans">{lang === 'fr' ? 'Mensualité' : 'Payment'}</span>
                    <span>{formatFCFA(activePoint.payment, lang, undefined, masked)}</span>
                  </div>
                </div>
              </div>
            )}

            <svg
              viewBox={`0 0 ${chart.width} ${chart.height}`}
              className="w-full h-auto overflow-visible"
              role="img"
              aria-label={lang === 'fr' ? 'Courbe d’amortissement' : 'Amortization curve'}
            >
              <defs>
                <linearGradient id="loanBalanceGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#1D4ED8" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {chart.yTicks.map((tick, idx) => (
                <g key={`loan-ytick-${idx}`}>
                  <line
                    x1={chart.padLeft}
                    x2={chart.width - chart.padRight}
                    y1={tick.y}
                    y2={tick.y}
                    className="stroke-slate-200 dark:stroke-slate-800"
                    strokeDasharray="3 4"
                    strokeWidth="1"
                  />
                  <text
                    x={chart.padLeft - 8}
                    y={tick.y + 4}
                    textAnchor="end"
                    className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono"
                  >
                    {formatShortFCFA(tick.value, lang, masked)}
                  </text>
                </g>
              ))}

              {chart.balanceArea && <path d={chart.balanceArea} fill="url(#loanBalanceGrad)" />}
              {chart.balancePath && (
                <path
                  d={chart.balancePath}
                  fill="none"
                  stroke="#1D4ED8"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              {chart.interestPath && (
                <path
                  d={chart.interestPath}
                  fill="none"
                  stroke="#EA580C"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {activePointIdx !== null && chartPoints[activePointIdx] && (
                <line
                  x1={chart.xAt(activePointIdx)}
                  x2={chart.xAt(activePointIdx)}
                  y1={chart.padTop}
                  y2={chart.padTop + chart.plotH}
                  className="stroke-slate-400/70 dark:stroke-slate-500/70"
                  strokeWidth="1.2"
                  strokeDasharray="3 3"
                />
              )}

              {chartPoints.map((pt, i) => {
                const cx = chart.xAt(i);
                const isActive = activePointIdx === i;
                const slotW = chartPoints.length > 1 ? chart.plotW / (chartPoints.length - 1) : chart.plotW;
                const showLabel =
                  i === 0 ||
                  i === chartPoints.length - 1 ||
                  (chartPoints.length <= 12 && i % 2 === 0) ||
                  (chartPoints.length > 12 && i % 4 === 0);

                return (
                  <g key={`pt-${pt.installment}`}>
                    {isActive && (
                      <>
                        <circle
                          cx={cx}
                          cy={chart.yAt(pt.remainingBalance)}
                          r={5}
                          fill="#0F3D91"
                          stroke="#FFFFFF"
                          strokeWidth={2}
                        />
                        <circle
                          cx={cx}
                          cy={chart.yAt(pt.cumulativeInterest)}
                          r={4.5}
                          fill="#EA580C"
                          stroke="#FFFFFF"
                          strokeWidth={2}
                        />
                      </>
                    )}
                    {showLabel && (
                      <text
                        x={cx}
                        y={chart.height - 8}
                        textAnchor="middle"
                        className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono"
                      >
                        M{pt.installment}
                      </text>
                    )}
                    <rect
                      x={Math.max(chart.padLeft - 6, cx - slotW / 2)}
                      y={chart.padTop}
                      width={slotW}
                      height={chart.plotH + 22}
                      fill="transparent"
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredIdx(i)}
                      onClick={() => setSelectedIdx((prev) => (prev === i ? null : i))}
                    />
                  </g>
                );
              })}
            </svg>
          </div>
        </section>
      )}

      {/* Full Amortization Schedule Table */}
      <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 inline-flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-[#0F3D91] dark:text-blue-400 shrink-0" />
              <span>
                {lang === 'fr' ? 'Tableau d’amortissement' : 'Amortization Schedule'}
              </span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {schedule.months}{' '}
              {lang === 'fr' ? 'échéances' : 'installments'} ·{' '}
              {schedule.yearlyRows.length}{' '}
              {lang === 'fr'
                ? `année${schedule.yearlyRows.length > 1 ? 's' : ''}`
                : `year${schedule.yearlyRows.length !== 1 ? 's' : ''}`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Monthly vs Yearly Summary Switcher */}
            <div className="inline-grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              <button
                type="button"
                onClick={() => setTableView('monthly')}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                  tableView === 'monthly'
                    ? 'bg-[#0F3D91] text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {lang === 'fr' ? 'Mensuel' : 'Monthly'}
              </button>
              <button
                type="button"
                onClick={() => setTableView('yearly')}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                  tableView === 'yearly'
                    ? 'bg-[#0F3D91] text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {lang === 'fr' ? 'Par année' : 'Yearly'}
              </button>
            </div>

            <button
              type="button"
              disabled={schedule.rows.length === 0}
              onClick={() => {
                exportAmortizationCSV(schedule, loanLabel, lang);
                onNotify(
                  lang === 'fr'
                    ? 'Tableau d’amortissement exporté (.csv).'
                    : 'Amortization schedule exported (.csv).'
                );
              }}
              className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#1D4ED8] text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-45"
            >
              <Download className="w-3.5 h-3.5 text-[#0F3D91] dark:text-blue-400" />
              <span>CSV</span>
            </button>
          </div>
        </div>

        {schedule.rows.length === 0 ? (
          <p className="px-6 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
            {lang === 'fr'
              ? 'Saisissez un montant de prêt supérieur à 0 FCFA pour générer le tableau d’amortissement.'
              : 'Enter a loan amount greater than 0 FCFA to generate the amortization schedule.'}
          </p>
        ) : tableView === 'monthly' ? (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/90 dark:bg-slate-800/70 border-b border-slate-200/80 dark:border-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    <th className="py-3 pl-5 pr-3 w-14">#</th>
                    <th className="py-3 px-3">{lang === 'fr' ? 'Date' : 'Date'}</th>
                    <th className="py-3 px-3 text-right">
                      {lang === 'fr' ? 'Mensualité' : 'Payment'}
                    </th>
                    <th className="py-3 px-3 text-right">
                      {lang === 'fr' ? 'Capital amorti' : 'Principal'}
                    </th>
                    <th className="py-3 px-3 text-right">
                      {lang === 'fr' ? 'Intérêts' : 'Interest'}
                    </th>
                    {hasInsuranceColumn && (
                      <th className="py-3 px-3 text-right">
                        {lang === 'fr' ? 'Assurance' : 'Insurance'}
                      </th>
                    )}
                    <th className="py-3 pl-3 pr-5 text-right">
                      {lang === 'fr' ? 'Capital restant dû' : 'Remaining balance'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs sm:text-sm">
                  {visibleMonthlyRows.map((row) => (
                    <tr
                      key={row.installment}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/45 transition-colors"
                    >
                      <td className="py-2.5 pl-5 pr-3 font-mono tabular-nums text-xs font-bold text-slate-500 dark:text-slate-400">
                        {row.installment}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {formatDateLocalized(row.date, lang)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatFCFA(row.payment, lang, undefined, masked)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#0F3D91] dark:text-blue-400 font-semibold whitespace-nowrap">
                        {formatFCFA(row.principalPaid, lang, undefined, masked)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-orange-600 dark:text-orange-400 font-semibold whitespace-nowrap">
                        {formatFCFA(row.interestPaid, lang, undefined, masked)}
                      </td>
                      {hasInsuranceColumn && (
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                          {formatFCFA(row.insurancePaid, lang, undefined, masked)}
                        </td>
                      )}
                      <td className="py-2.5 pl-3 pr-5 text-right font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {formatFCFA(row.remainingBalance, lang, undefined, masked)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-50/90 dark:bg-slate-800/70 border-t border-slate-200 dark:border-slate-700 text-xs font-extrabold font-mono tabular-nums">
                    <td colSpan={2} className="py-3 pl-5 pr-3 font-sans text-slate-700 dark:text-slate-200">
                      {lang === 'fr' ? 'Total échéancier' : 'Schedule total'}
                    </td>
                    <td className="py-3 px-3 text-right text-slate-900 dark:text-white whitespace-nowrap">
                      {formatFCFA(
                        schedule.rows.reduce((s, r) => s + r.payment, 0),
                        lang,
                        undefined,
                        masked
                      )}
                    </td>
                    <td className="py-3 px-3 text-right text-[#0F3D91] dark:text-blue-400 whitespace-nowrap">
                      {formatFCFA(schedule.principal, lang, undefined, masked)}
                    </td>
                    <td className="py-3 px-3 text-right text-orange-600 dark:text-orange-400 whitespace-nowrap">
                      {formatFCFA(schedule.totalInterest, lang, undefined, masked)}
                    </td>
                    {hasInsuranceColumn && (
                      <td className="py-3 px-3 text-right text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                        {formatFCFA(schedule.totalInsurance, lang, undefined, masked)}
                      </td>
                    )}
                    <td className="py-3 pl-3 pr-5 text-right text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                      {formatFCFA(0, lang, undefined, masked)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {schedule.rows.length > 24 && (
              <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-center">
                <button
                  type="button"
                  onClick={() => setShowAllRows((v) => !v)}
                  className="min-h-[40px] px-4 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  {showAllRows ? (
                    <>
                      <ChevronUp className="w-4 h-4" />
                      <span>
                        {lang === 'fr' ? 'Réduire aux 24 premiers mois' : 'Show first 24 months'}
                      </span>
                    </>
                  ) : (
                    <>
                      <ChevronDown className="w-4 h-4" />
                      <span>
                        {lang === 'fr'
                          ? `Afficher les ${schedule.rows.length} échéances`
                          : `Show all ${schedule.rows.length} installments`}
                      </span>
                    </>
                  )}
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/90 dark:bg-slate-800/70 border-b border-slate-200/80 dark:border-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  <th className="py-3 pl-5 pr-3">{lang === 'fr' ? 'Année' : 'Year'}</th>
                  <th className="py-3 px-3 text-right">
                    {lang === 'fr' ? 'Total versé' : 'Total paid'}
                  </th>
                  <th className="py-3 px-3 text-right">
                    {lang === 'fr' ? 'Capital amorti' : 'Principal'}
                  </th>
                  <th className="py-3 px-3 text-right">
                    {lang === 'fr' ? 'Intérêts' : 'Interest'}
                  </th>
                  {hasInsuranceColumn && (
                    <th className="py-3 px-3 text-right">
                      {lang === 'fr' ? 'Assurance' : 'Insurance'}
                    </th>
                  )}
                  <th className="py-3 pl-3 pr-5 text-right">
                    {lang === 'fr' ? 'Solde fin d’année' : 'Ending balance'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs sm:text-sm">
                {schedule.yearlyRows.map((yr) => (
                  <tr
                    key={yr.yearIndex}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/45 transition-colors"
                  >
                    <td className="py-3 pl-5 pr-3 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {lang === 'fr' ? `Année ${yr.yearIndex}` : `Year ${yr.yearIndex}`}{' '}
                      <span className="text-xs font-normal font-mono text-slate-500 dark:text-slate-400">
                        ({yr.calendarYear} · {yr.installmentsCount}m)
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {formatFCFA(yr.totalPayment, lang, undefined, masked)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#0F3D91] dark:text-blue-400 whitespace-nowrap">
                      {formatFCFA(yr.principalPaid, lang, undefined, masked)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-orange-600 dark:text-orange-400 whitespace-nowrap">
                      {formatFCFA(yr.interestPaid, lang, undefined, masked)}
                    </td>
                    {hasInsuranceColumn && (
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                        {formatFCFA(yr.insurancePaid, lang, undefined, masked)}
                      </td>
                    )}
                    <td className="py-3 pl-3 pr-5 text-right font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                      {formatFCFA(yr.endingBalance, lang, undefined, masked)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50/90 dark:bg-slate-800/70 border-t border-slate-200 dark:border-slate-700 text-xs font-extrabold font-mono tabular-nums">
                  <td className="py-3 pl-5 pr-3 font-sans text-slate-700 dark:text-slate-200">
                    {lang === 'fr' ? 'Total global' : 'Grand total'}
                  </td>
                  <td className="py-3 px-3 text-right text-slate-900 dark:text-white whitespace-nowrap">
                    {formatFCFA(
                      schedule.rows.reduce((s, r) => s + r.payment, 0),
                      lang,
                      undefined,
                      masked
                    )}
                  </td>
                  <td className="py-3 px-3 text-right text-[#0F3D91] dark:text-blue-400 whitespace-nowrap">
                    {formatFCFA(schedule.principal, lang, undefined, masked)}
                  </td>
                  <td className="py-3 px-3 text-right text-orange-600 dark:text-orange-400 whitespace-nowrap">
                    {formatFCFA(schedule.totalInterest, lang, undefined, masked)}
                  </td>
                  {hasInsuranceColumn && (
                    <td className="py-3 px-3 text-right text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                      {formatFCFA(schedule.totalInsurance, lang, undefined, masked)}
                    </td>
                  )}
                  <td className="py-3 pl-3 pr-5 text-right text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                    {formatFCFA(0, lang, undefined, masked)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
