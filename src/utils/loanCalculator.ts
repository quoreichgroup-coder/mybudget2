import { Language } from '../types';
import { toISODate } from '../i18n';

export type AmortizationMethod = 'constant_payment' | 'constant_principal';

export interface LoanInput {
  principal: number;
  annualRatePct: number;
  months: number;
  annualInsurancePct: number;
  originationFee: number;
  method: AmortizationMethod;
  startDate: string; // YYYY-MM-DD
}

export interface AmortizationRow {
  installment: number;
  date: string; // YYYY-MM-DD
  yearIndex: number; // 1-based loan year
  payment: number; // principal + interest + insurance
  principalPaid: number;
  interestPaid: number;
  insurancePaid: number;
  remainingBalance: number;
  cumulativeInterest: number;
  cumulativePrincipal: number;
}

export interface YearlyAmortizationRow {
  yearIndex: number;
  calendarYear: string;
  installmentsCount: number;
  totalPayment: number;
  principalPaid: number;
  interestPaid: number;
  insurancePaid: number;
  endingBalance: number;
}

export interface LoanScheduleSummary {
  principal: number;
  months: number;
  firstMonthlyPayment: number;
  lastMonthlyPayment: number;
  averageMonthlyPayment: number;
  totalInterest: number;
  totalInsurance: number;
  originationFee: number;
  totalCreditCost: number; // interest + insurance + fees
  totalRepaid: number; // principal + interest + insurance + fees
  endDate: string;
  rows: AmortizationRow[];
  yearlyRows: YearlyAmortizationRow[];
}

function addMonthsClamped(isoDate: string, monthOffset: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) {
    const fallback = new Date();
    fallback.setMonth(fallback.getMonth() + monthOffset);
    return toISODate(fallback);
  }
  const zeroBased = (m - 1) + monthOffset;
  const targetYear = y + Math.floor(zeroBased / 12);
  const normalizedMonth = ((zeroBased % 12) + 12) % 12;
  const maxDay = new Date(targetYear, normalizedMonth + 1, 0).getDate();
  return toISODate(new Date(targetYear, normalizedMonth, Math.min(d, maxDay)));
}

export function computeLoanSchedule(input: LoanInput): LoanScheduleSummary {
  const principal = Math.max(0, Math.round(input.principal || 0));
  const months = Math.min(360, Math.max(1, Math.round(input.months || 1)));
  const annualRatePct = Math.min(100, Math.max(0, Number(input.annualRatePct) || 0));
  const annualInsurancePct = Math.min(20, Math.max(0, Number(input.annualInsurancePct) || 0));
  const originationFee = Math.max(0, Math.round(input.originationFee || 0));
  const startDate =
    input.startDate && /^\d{4}-\d{2}-\d{2}$/.test(input.startDate)
      ? input.startDate
      : toISODate(new Date());

  if (principal <= 0) {
    return {
      principal: 0,
      months,
      firstMonthlyPayment: 0,
      lastMonthlyPayment: 0,
      averageMonthlyPayment: 0,
      totalInterest: 0,
      totalInsurance: 0,
      originationFee,
      totalCreditCost: originationFee,
      totalRepaid: originationFee,
      endDate: startDate,
      rows: [],
      yearlyRows: [],
    };
  }

  const monthlyRate = annualRatePct / 100 / 12;
  const monthlyInsurance = Math.round((principal * (annualInsurancePct / 100)) / 12);

  // Exact base monthly payment (excluding insurance) for constant annuity
  const baseAnnuity =
    monthlyRate === 0
      ? principal / months
      : (principal * (monthlyRate * Math.pow(1 + monthlyRate, months))) /
        (Math.pow(1 + monthlyRate, months) - 1);

  const constantPrincipalBase = principal / months;

  const rows: AmortizationRow[] = [];
  let remaining = principal;
  let cumulativeInterest = 0;
  let cumulativePrincipal = 0;

  for (let i = 1; i <= months; i++) {
    const isLast = i === months;
    const interestPaid = Math.round(remaining * monthlyRate);

    let principalPaid: number;
    if (isLast) {
      principalPaid = remaining;
    } else if (input.method === 'constant_principal') {
      principalPaid = Math.min(remaining, Math.round(constantPrincipalBase));
    } else {
      const targetPrincipal = Math.round(baseAnnuity - interestPaid);
      principalPaid = Math.min(remaining, Math.max(0, targetPrincipal));
    }

    remaining = Math.max(0, remaining - principalPaid);
    cumulativeInterest += interestPaid;
    cumulativePrincipal += principalPaid;
    const payment = principalPaid + interestPaid + monthlyInsurance;

    rows.push({
      installment: i,
      date: addMonthsClamped(startDate, i - 1),
      yearIndex: Math.ceil(i / 12),
      payment,
      principalPaid,
      interestPaid,
      insurancePaid: monthlyInsurance,
      remainingBalance: remaining,
      cumulativeInterest,
      cumulativePrincipal,
    });
  }

  // Group into yearly summaries (by 12-month loan year)
  const yearlyMap = new Map<number, YearlyAmortizationRow>();
  for (const row of rows) {
    const existing = yearlyMap.get(row.yearIndex);
    if (!existing) {
      yearlyMap.set(row.yearIndex, {
        yearIndex: row.yearIndex,
        calendarYear: row.date.slice(0, 4),
        installmentsCount: 1,
        totalPayment: row.payment,
        principalPaid: row.principalPaid,
        interestPaid: row.interestPaid,
        insurancePaid: row.insurancePaid,
        endingBalance: row.remainingBalance,
      });
    } else {
      existing.installmentsCount += 1;
      existing.totalPayment += row.payment;
      existing.principalPaid += row.principalPaid;
      existing.interestPaid += row.interestPaid;
      existing.insurancePaid += row.insurancePaid;
      existing.endingBalance = row.remainingBalance;
    }
  }

  const yearlyRows = Array.from(yearlyMap.values());
  const totalInterest = cumulativeInterest;
  const totalInsurance = rows.reduce((s, r) => s + r.insurancePaid, 0);
  const totalPaymentsOnly = rows.reduce((s, r) => s + r.payment, 0);
  const totalCreditCost = totalInterest + totalInsurance + originationFee;
  const totalRepaid = totalPaymentsOnly + originationFee;

  return {
    principal,
    months,
    firstMonthlyPayment: rows[0]?.payment ?? 0,
    lastMonthlyPayment: rows[rows.length - 1]?.payment ?? 0,
    averageMonthlyPayment: rows.length > 0 ? Math.round(totalPaymentsOnly / rows.length) : 0,
    totalInterest,
    totalInsurance,
    originationFee,
    totalCreditCost,
    totalRepaid,
    endDate: rows[rows.length - 1]?.date ?? startDate,
    rows,
    yearlyRows,
  };
}

export function exportAmortizationCSV(
  summary: LoanScheduleSummary,
  loanLabel: string,
  lang: Language
): void {
  const sep = lang === 'fr' ? ';' : ',';
  const headers =
    lang === 'fr'
      ? [
          'Échéance',
          'Date',
          'Mensualité (FCFA)',
          'Capital amorti (FCFA)',
          'Intérêts (FCFA)',
          'Assurance (FCFA)',
          'Capital restant dû (FCFA)',
        ]
      : [
          'Installment',
          'Date',
          'Payment (FCFA)',
          'Principal (FCFA)',
          'Interest (FCFA)',
          'Insurance (FCFA)',
          'Remaining Balance (FCFA)',
        ];

  const lines = [headers.join(sep)];
  for (const row of summary.rows) {
    lines.push(
      [
        row.installment,
        row.date,
        row.payment,
        row.principalPaid,
        row.interestPaid,
        row.insurancePaid,
        row.remainingBalance,
      ].join(sep)
    );
  }

  lines.push(
    [
      'TOTAL',
      '',
      summary.rows.reduce((s, r) => s + r.payment, 0),
      summary.principal,
      summary.totalInterest,
      summary.totalInsurance,
      0,
    ].join(sep)
  );

  const bom = '\uFEFF';
  const blob = new Blob([bom + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const slug = (loanLabel || 'credit')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
  a.href = url;
  a.download = `mybudget-amortissement-${slug || 'credit'}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
