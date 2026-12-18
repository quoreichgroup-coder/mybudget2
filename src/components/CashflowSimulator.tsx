import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Compass,
  RotateCcw,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  BudgetSettings,
  DebtRecord,
  RecurringRule,
  Transaction,
  WalletTransfer,
} from '../types';
import { formatDateLocalized, formatFCFA, formatShortFCFA, toISODate } from '../i18n';
import { simulateCashflow30Days } from '../utils/cashflow';

interface CashflowSimulatorProps {
  transactions: Transaction[];
  walletTransfers: WalletTransfer[];
  recurringRules: RecurringRule[];
  debts: DebtRecord[];
  settings: BudgetSettings;
}

const PRESET_AMOUNTS = [25000, 50000, 100000, 250000];

export function CashflowSimulator({
  transactions,
  walletTransfers,
  recurringRules,
  debts,
  settings,
}: CashflowSimulatorProps) {
  const lang = settings.language;
  const masked = settings.privacyMode;
  const todayISO = toISODate(new Date());
  const maxDateISO = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return toISODate(d);
  }, []);

  const [purchaseTitle, setPurchaseTitle] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [targetDate, setTargetDate] = useState(todayISO);
  const [selectedDayIndex, setSelectedDayIndex] = useState<number | null>(null);
  const [hoveredDayIndex, setHoveredDayIndex] = useState<number | null>(null);

  const parsedAmount = Math.max(
    0,
    Math.round(Number(amountInput.replace(/\s+/g, '').replace(',', '.')) || 0)
  );
  const hasSimulation = parsedAmount > 0;

  const result = useMemo(
    () =>
      simulateCashflow30Days({
        transactions,
        walletTransfers,
        recurringRules,
        debts,
        settings,
        purchase: hasSimulation
          ? {
              title: purchaseTitle.trim() || (lang === 'fr' ? 'Achat simulé' : 'Planned purchase'),
              amount: parsedAmount,
              date: targetDate,
            }
          : null,
      }),
    [transactions, walletTransfers, recurringRules, debts, settings, hasSimulation, purchaseTitle, parsedAmount, targetDate, lang]
  );

  const chartGeometry = useMemo(() => {
    const width = 640;
    const height = 200;
    const padX = 18;
    const padTop = 18;
    const padBottom = 26;
    const plotW = width - padX * 2;
    const plotH = height - padTop - padBottom;

    const allVals = result.days.flatMap((d) => [d.baseBalance, d.simulatedBalance, 0]);
    const minVal = Math.min(...allVals);
    const maxVal = Math.max(...allVals);
    const span = Math.max(maxVal - minVal, 1000);

    const xAt = (idx: number) => padX + (idx / 30) * plotW;
    const yAt = (val: number) => padTop + (1 - (val - minVal) / span) * plotH;

    const basePath = result.days
      .map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(d.baseBalance).toFixed(1)}`)
      .join(' ');

    const simPath = result.days
      .map(
        (d, i) =>
          `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(d.simulatedBalance).toFixed(1)}`
      )
      .join(' ');

    const zeroY = yAt(0);
    const areaPath = `${simPath} L ${xAt(30).toFixed(1)} ${Math.min(height - padBottom, zeroY).toFixed(1)} L ${xAt(0).toFixed(1)} ${Math.min(height - padBottom, zeroY).toFixed(1)} Z`;

    return { width, height, padX, padTop, padBottom, xAt, yAt, basePath, simPath, areaPath, zeroY };
  }, [result.days]);

  const activeDayIndex = hoveredDayIndex ?? selectedDayIndex;
  const activeDay =
    activeDayIndex !== null && result.days[activeDayIndex]
      ? result.days[activeDayIndex]
      : result.days.find((d) => d.date === targetDate) ?? result.days[0];
  const tooltipDay = hoveredDayIndex !== null ? result.days[hoveredDayIndex] ?? null : null;

  const verdictConfig =
    result.verdict === 'safe'
      ? {
          icon: CheckCircle2,
          bg: 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60',
          titleColor: 'text-emerald-800 dark:text-emerald-300',
          label:
            lang === 'fr'
              ? hasSimulation
                ? 'Feu vert — Achat confortable'
                : 'Trésorerie saine sur 30 jours'
              : hasSimulation
                ? 'Green light — Comfortable purchase'
                : 'Healthy 30-day cashflow',
          desc:
            lang === 'fr'
              ? hasSimulation
                ? 'Votre solde reste au-dessus de votre marge de sécurité après toutes les échéances prévues.'
                : 'Aucune tension détectée sur vos prochains 30 jours avec vos échéances actuelles.'
              : hasSimulation
                ? 'Your balance stays above your safety buffer after all scheduled bills and due dates.'
                : 'No cashflow crunch projected over the next 30 days.',
        }
      : result.verdict === 'caution'
        ? {
            icon: AlertTriangle,
            bg: 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/60',
            titleColor: 'text-amber-800 dark:text-amber-300',
            label:
              lang === 'fr'
                ? 'Feu orange — Faisable avec prudence'
                : 'Caution — Tight safety margin',
            desc:
              lang === 'fr'
                ? result.monthlyLimitExceeded
                  ? 'Votre solde reste positif mais cet achat ferait dépasser votre plafond mensuel de dépenses.'
                  : 'Votre solde reste positif mais descend sous votre marge de sécurité recommandée.'
                : result.monthlyLimitExceeded
                  ? 'Your balance stays positive, but this purchase exceeds your monthly spending limit.'
                  : 'Your balance stays positive, but dips below your recommended safety cushion.',
          }
        : {
            icon: ShieldAlert,
            bg: 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800/60',
            titleColor: 'text-red-800 dark:text-red-300',
            label:
              lang === 'fr'
                ? 'Feu rouge — Risque de découvert'
                : 'Red alert — Overdraft risk',
            desc:
              lang === 'fr'
                ? 'Avec vos factures récurrentes et dettes/tontines à venir, cet achat ferait passer votre solde en négatif.'
                : 'Combining upcoming recurring bills and debts/tontines, this purchase drives your balance negative.',
          };

  const VerdictIcon = verdictConfig.icon;
  const strokeColor =
    result.verdict === 'danger'
      ? '#DC2626'
      : result.verdict === 'caution'
        ? '#D97706'
        : '#0F3D91';

  return (
    <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-5">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Compass className="w-5 h-5 text-[#0F3D91] dark:text-blue-400 shrink-0" />
            <span>
              {lang === 'fr'
                ? 'Simulateur « Puis-je me le permettre ? » & Trésorerie 30 jours'
                : '“Can I Afford It?” Simulator & 30-Day Cashflow'}
            </span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {lang === 'fr'
              ? 'Projette votre solde jour par jour en incluant vos règles récurrentes, dettes et tontines à échéance.'
              : 'Projects your daily balance including active recurring rules, debts, and upcoming tontines.'}
          </p>
        </div>

        {hasSimulation && (
          <button
            type="button"
            onClick={() => {
              setPurchaseTitle('');
              setAmountInput('');
              setTargetDate(todayISO);
              setSelectedDayIndex(null);
            }}
            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 self-start whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{lang === 'fr' ? 'Réinitialiser' : 'Reset'}</span>
          </button>
        )}
      </div>

      {/* Purchase Inputs */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 mb-4">
        <div className="md:col-span-5">
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
            {lang === 'fr' ? 'Achat envisagé (optionnel)' : 'Planned purchase (optional)'}
          </label>
          <input
            type="text"
            value={purchaseTitle}
            onChange={(e) => setPurchaseTitle(e.target.value)}
            placeholder={lang === 'fr' ? 'Ex : Téléphone, Billet, Équipement…' : 'e.g. Phone, Ticket, Laptop…'}
            className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
          />
        </div>

        <div className="md:col-span-4">
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
            {lang === 'fr' ? 'Montant à simuler (FCFA)' : 'Amount to simulate (FCFA)'}
          </label>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            placeholder="0"
            className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-sm font-bold tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
          />
        </div>

        <div className="md:col-span-3">
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
            {lang === 'fr' ? 'Date prévue' : 'Target date'}
          </label>
          <input
            type="date"
            min={todayISO}
            max={maxDateISO}
            value={targetDate}
            onChange={(e) => setTargetDate(e.target.value)}
            className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-sm tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
          />
        </div>
      </div>

      {/* Quick Amount Buttons */}
      <div className="flex flex-wrap items-center gap-2 mb-5">
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {lang === 'fr' ? 'Montants rapides :' : 'Quick amounts:'}
        </span>
        {PRESET_AMOUNTS.map((amt) => (
          <button
            key={amt}
            type="button"
            onClick={() => setAmountInput(String(amt))}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold tabular-nums transition-colors whitespace-nowrap ${
              parsedAmount === amt
                ? 'bg-[#0F3D91] text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {formatShortFCFA(amt, lang)}
          </button>
        ))}
      </div>

      {/* Verdict Banner */}
      <div className={`rounded-xl border p-4 mb-5 ${verdictConfig.bg}`}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <VerdictIcon className={`w-5 h-5 mt-0.5 shrink-0 ${verdictConfig.titleColor}`} />
            <div>
              <p className={`text-sm font-bold ${verdictConfig.titleColor}`}>
                {verdictConfig.label}
              </p>
              <p className="text-xs text-slate-700 dark:text-slate-300 mt-0.5 leading-relaxed">
                {verdictConfig.desc}
              </p>
              {result.recommendedDate && result.recommendedDate !== targetDate && (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-800 dark:text-slate-200">
                  <Calendar className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {lang === 'fr'
                      ? `Meilleure date détectée : ${formatDateLocalized(result.recommendedDate, lang)}`
                      : `Better date found: ${formatDateLocalized(result.recommendedDate, lang)}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setTargetDate(result.recommendedDate!)}
                    className="underline font-bold text-[#0F3D91] dark:text-blue-400 hover:opacity-80"
                  >
                    {lang === 'fr' ? 'Tester cette date' : 'Try this date'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 4 Key Projection Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3.5">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'fr' ? 'Solde actuel' : 'Current balance'}
          </p>
          <p className="text-sm sm:text-base font-extrabold tabular-nums text-slate-900 dark:text-white mt-1">
            {formatFCFA(result.startingBalance, lang, undefined, masked)}
          </p>
        </div>

        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3.5">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'fr' ? 'Point bas (30 j)' : 'Lowest point (30d)'}
          </p>
          <p
            className={`text-sm sm:text-base font-extrabold tabular-nums mt-1 ${
              result.minSimulatedBalance < 0
                ? 'text-red-600 dark:text-red-400'
                : 'text-slate-900 dark:text-white'
            }`}
          >
            {formatFCFA(result.minSimulatedBalance, lang, undefined, masked)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {formatDateLocalized(result.minSimulatedDate, lang)}
          </p>
        </div>

        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3.5">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'fr' ? 'Solde à J+30' : 'Balance in 30d'}
          </p>
          <p
            className={`text-sm sm:text-base font-extrabold tabular-nums mt-1 ${
              result.endingSimulatedBalance < 0
                ? 'text-red-600 dark:text-red-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {formatFCFA(result.endingSimulatedBalance, lang, undefined, masked)}
          </p>
        </div>

        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3.5">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'fr' ? 'Échéances (30 j)' : 'Scheduled (30d)'}
          </p>
          <div className="flex items-center gap-2 mt-1 text-xs font-bold tabular-nums">
            <span className="text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-0.5">
              <TrendingUp className="w-3.5 h-3.5" />
              +{formatShortFCFA(result.scheduledInflows, lang, masked)}
            </span>
            <span className="text-slate-400">·</span>
            <span className="text-orange-600 dark:text-orange-400 inline-flex items-center gap-0.5">
              <TrendingDown className="w-3.5 h-3.5" />
              -{formatShortFCFA(result.scheduledOutflows, lang, masked)}
            </span>
          </div>
        </div>
      </div>

      {/* 30-Day Cashflow SVG Curve */}
      <div className="border-t border-slate-100 dark:border-slate-800 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-xs text-slate-500 dark:text-slate-400">
          <span>
            {lang === 'fr'
              ? 'Courbe de trésorerie quotidienne (touchez un jour pour les détails)'
              : 'Daily cashflow curve (tap a day for details)'}
          </span>
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-0.5 bg-slate-400 inline-block border-t border-dashed border-slate-400" />
              <span>{lang === 'fr' ? 'Sans achat' : 'Baseline'}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-4 h-0.5 inline-block"
                style={{ backgroundColor: strokeColor }}
              />
              <span>{lang === 'fr' ? 'Avec simulation' : 'Simulated'}</span>
            </span>
          </div>
        </div>

        <div
          className="relative w-full"
          onMouseLeave={() => setHoveredDayIndex(null)}
        >
          {/* Floating Interactive Hover Tooltip */}
          {tooltipDay && (() => {
            const xPct = (chartGeometry.xAt(tooltipDay.dayOffset) / chartGeometry.width) * 100;
            const clampedPct = Math.min(84, Math.max(16, xPct));
            const diffFromBase = tooltipDay.simulatedBalance - tooltipDay.baseBalance;
            const prevDay =
              tooltipDay.dayOffset > 0 ? result.days[tooltipDay.dayOffset - 1] : null;
            const dailyDelta = prevDay
              ? tooltipDay.simulatedBalance - prevDay.simulatedBalance
              : 0;

            return (
              <div
                role="tooltip"
                style={{ left: `${clampedPct}%` }}
                className="pointer-events-none absolute top-0 -translate-x-1/2 -translate-y-2 z-30 w-60 sm:w-64 rounded-2xl bg-slate-900 dark:bg-slate-800 text-white shadow-xl border border-slate-700/80 p-3 text-xs animate-fade-in"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-white">
                    {formatDateLocalized(tooltipDay.date, lang)}
                  </span>
                  <span className="font-mono tabular-nums text-[11px] text-blue-300 font-semibold">
                    {tooltipDay.dayOffset === 0
                      ? lang === 'fr'
                        ? "Auj."
                        : 'Today'
                      : `J+${tooltipDay.dayOffset}`}
                  </span>
                </div>

                <div className="mt-1.5 space-y-1 font-mono tabular-nums">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-300 font-sans">
                      {hasSimulation
                        ? lang === 'fr'
                          ? 'Avec simulation'
                          : 'Simulated'
                        : lang === 'fr'
                          ? 'Solde projeté'
                          : 'Projected'}
                    </span>
                    <span
                      className={`font-extrabold ${
                        tooltipDay.simulatedBalance < 0 ? 'text-red-400' : 'text-white'
                      }`}
                    >
                      {formatFCFA(tooltipDay.simulatedBalance, lang, undefined, masked)}
                    </span>
                  </div>

                  {hasSimulation && (
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-slate-400 font-sans">
                        {lang === 'fr' ? 'Sans achat' : 'Baseline'}
                      </span>
                      <span className="text-slate-200">
                        {formatFCFA(tooltipDay.baseBalance, lang, undefined, masked)}
                      </span>
                    </div>
                  )}

                  {hasSimulation && diffFromBase !== 0 && (
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-slate-400 font-sans">
                        {lang === 'fr' ? 'Impact achat' : 'Impact'}
                      </span>
                      <span className="text-orange-400 font-bold">
                        {formatFCFA(Math.abs(diffFromBase), lang, '-', masked)}
                      </span>
                    </div>
                  )}

                  {dailyDelta !== 0 && (
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-slate-400 font-sans">
                        {lang === 'fr' ? 'Variation du jour' : 'Day change'}
                      </span>
                      <span
                        className={
                          dailyDelta > 0
                            ? 'text-emerald-400 font-semibold'
                            : 'text-orange-400 font-semibold'
                        }
                      >
                        {formatFCFA(
                          Math.abs(dailyDelta),
                          lang,
                          dailyDelta > 0 ? '+' : '-',
                          masked
                        )}
                      </span>
                    </div>
                  )}
                </div>

                {tooltipDay.events.length > 0 && (
                  <div className="mt-2 pt-1.5 border-t border-slate-700/80 space-y-0.5 text-[11px]">
                    {tooltipDay.events.slice(0, 3).map((ev, i) => (
                      <div key={`${ev.title}-${i}`} className="flex items-center justify-between gap-2">
                        <span className="truncate text-slate-300">{ev.title}</span>
                        <span
                          className={`font-mono tabular-nums font-semibold shrink-0 ${
                            ev.amount >= 0 ? 'text-emerald-400' : 'text-orange-400'
                          }`}
                        >
                          {ev.amount >= 0 ? '+' : '-'}
                          {formatShortFCFA(Math.abs(ev.amount), lang, masked)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${chartGeometry.width} ${chartGeometry.height}`}
              className="w-full h-48 sm:h-52 select-none"
              role="img"
              aria-label={lang === 'fr' ? 'Projection de trésorerie 30 jours' : '30-day cashflow projection'}
            >
              {/* Zero baseline */}
              <line
                x1={chartGeometry.padX}
                x2={chartGeometry.width - chartGeometry.padX}
                y1={chartGeometry.zeroY}
                y2={chartGeometry.zeroY}
                stroke="currentColor"
                className="text-slate-300 dark:text-slate-700"
                strokeDasharray="4 4"
                strokeWidth="1"
              />
              <text
                x={chartGeometry.padX + 2}
                y={Math.max(12, chartGeometry.zeroY - 4)}
                fontSize="10"
                className="fill-slate-400 dark:fill-slate-500"
              >
                0 FCFA
              </text>

              {/* Simulated subtle area fill */}
              <path d={chartGeometry.areaPath} fill={strokeColor} opacity="0.08" />

              {/* Baseline dashed line */}
              {hasSimulation && (
                <path
                  d={chartGeometry.basePath}
                  fill="none"
                  stroke="#94A3B8"
                  strokeWidth="1.75"
                  strokeDasharray="5 4"
                />
              )}

              {/* Simulated solid curve */}
              <path
                d={chartGeometry.simPath}
                fill="none"
                stroke={strokeColor}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Interactive day hit targets + event markers */}
              {result.days.map((d, idx) => {
                const cx = chartGeometry.xAt(idx);
                const cy = chartGeometry.yAt(d.simulatedBalance);
                const baseCy = chartGeometry.yAt(d.baseBalance);
                const isSelected = activeDay?.dayOffset === idx;
                const hasEvents = d.events.length > 0;
                return (
                  <g
                    key={d.date}
                    onMouseEnter={() => setHoveredDayIndex(idx)}
                    onClick={() => setSelectedDayIndex(idx)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={cx - 10}
                      y={chartGeometry.padTop}
                      width={20}
                      height={chartGeometry.height - chartGeometry.padTop - chartGeometry.padBottom}
                      fill="transparent"
                    />
                    {isSelected && (
                      <line
                        x1={cx}
                        x2={cx}
                        y1={chartGeometry.padTop}
                        y2={chartGeometry.height - chartGeometry.padBottom}
                        stroke={strokeColor}
                        strokeOpacity="0.4"
                        strokeWidth="1.25"
                        strokeDasharray="3 3"
                      />
                    )}
                    {isSelected && hasSimulation && d.baseBalance !== d.simulatedBalance && (
                      <circle
                        cx={cx}
                        cy={baseCy}
                        r={3.5}
                        fill="#FFFFFF"
                        stroke="#94A3B8"
                        strokeWidth="2"
                      />
                    )}
                    {(hasEvents || isSelected) && (
                      <circle
                        cx={cx}
                        cy={cy}
                        r={isSelected ? 5 : 3}
                        fill={isSelected ? strokeColor : '#FFFFFF'}
                        stroke={strokeColor}
                        strokeWidth="2"
                      />
                    )}
                  </g>
                );
              })}

              {/* X-axis tick labels */}
              {[0, 7, 15, 22, 30].map((idx) => (
                <text
                  key={idx}
                  x={chartGeometry.xAt(idx)}
                  y={chartGeometry.height - 6}
                  textAnchor={idx === 0 ? 'start' : idx === 30 ? 'end' : 'middle'}
                  fontSize="10"
                  className="fill-slate-500 dark:fill-slate-400"
                >
                  {idx === 0 ? (lang === 'fr' ? "Auj." : 'Today') : `J+${idx}`}
                </text>
              ))}
            </svg>
          </div>
        </div>

        {/* Selected Day Drilldown Strip */}
        {activeDay && (
          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2 text-slate-700 dark:text-slate-300">
              <span className="font-bold text-slate-900 dark:text-white">
                {formatDateLocalized(activeDay.date, lang)}
              </span>
              <span className="text-slate-400">·</span>
              <span className="tabular-nums font-semibold">
                {lang === 'fr' ? 'Solde projeté :' : 'Projected balance:'}{' '}
                <strong
                  className={
                    activeDay.simulatedBalance < 0
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-[#0F3D91] dark:text-blue-400'
                  }
                >
                  {formatFCFA(activeDay.simulatedBalance, lang, undefined, masked)}
                </strong>
              </span>
              {hasSimulation && activeDay.baseBalance !== activeDay.simulatedBalance && (
                <>
                  <span className="text-slate-400">·</span>
                  <span className="tabular-nums text-slate-500 dark:text-slate-400">
                    {lang === 'fr' ? 'Sans achat :' : 'Baseline:'}{' '}
                    {formatFCFA(activeDay.baseBalance, lang, undefined, masked)}
                  </span>
                </>
              )}
            </div>

            {activeDay.events.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2 text-slate-600 dark:text-slate-300">
                {activeDay.events.map((ev, i) => (
                  <span key={`${ev.title}-${i}`} className="tabular-nums">
                    {ev.title} ({ev.amount >= 0 ? '+' : ''}
                    {formatShortFCFA(ev.amount, lang, masked)})
                    {i < activeDay.events.length - 1 ? ' ·' : ''}
                  </span>
                ))}
              </div>
            ) : (
              <span className="text-slate-400 dark:text-slate-500">
                {lang === 'fr' ? 'Aucune échéance ce jour' : 'No scheduled events this day'}
              </span>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
