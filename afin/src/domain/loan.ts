import { addMonths, partsOf, toIso, wholeMonthsBetween } from './dates';
import type { Compounding, LoanPayment, LoanTerms } from './types';

export interface Installment {
  period: number;
  dueOn: string;
  totalMinor: number;
  principalMinor: number;
  interestMinor: number;
  balanceAfterMinor: number;
  state: 'paid' | 'planned' | 'bank';
}

export interface LoanStatus {
  remainingPrincipalMinor: number;
  paidPeriods: number;
  schedule: Installment[];
  next: Installment | null;
  futureInterestMinor: number;
}

export interface PrepaymentEffect {
  interestSavedMinor: number;
  monthsSaved: number;
}

/** Bank jadvalidan olingan oylik to'lov: davr raqami va jami summa */
export type BankTotals = ReadonlyMap<number, number>;

const COMPOUNDS_PER_YEAR: Record<Compounding, number> = { day: 365, month: 12, year: 1 };

const yearlyRate = (terms: LoanTerms): number => terms.rateMilli / 100_000;
const monthlyRate = (terms: LoanTerms): number => yearlyRate(terms) / 12;
const isBullet = (terms: LoanTerms): boolean => terms.method === 'simple' || terms.method === 'compound';

export const dueDate = (terms: LoanTerms, period: number): string => addMonths(terms.startOn, period, terms.paymentDay);

/**
 * Ilovadan oldin olingan kredit qolgan qarz va qolgan oylar bilan yoziladi. Boshlanish kuni shunday tanlanadiki,
 * birinchi to'lov eng yaqin to'lov kuniga tushsin.
 */
export function startForRemaining(today: string, paymentDay: number): string {
  const { year, month } = partsOf(today);
  const thisMonth = addMonths(toIso(year, month, 1), 0, paymentDay);
  return addMonths(thisMonth, thisMonth >= today ? -1 : 0, paymentDay);
}

export function annuityPayment(principalMinor: number, rate: number, months: number): number {
  if (months <= 1) return Math.round(principalMinor * (1 + rate));
  if (rate === 0) return Math.ceil(principalMinor / months);
  return Math.round((principalMinor * rate) / (1 - Math.pow(1 + rate, -months)));
}

const byDate = (a: LoanPayment, b: LoanPayment): number => a.paidOn.localeCompare(b.paidOn) || (a.period ?? 0) - (b.period ?? 0);

function growth(terms: LoanTerms, principal: number, accrued: number, months: number): number {
  if (terms.method === 'simple') return principal * yearlyRate(terms) * (months / 12);
  const perYear = COMPOUNDS_PER_YEAR[terms.compounding];
  return (principal + accrued) * (Math.pow(1 + yearlyRate(terms) / perYear, (perYear * months) / 12) - 1);
}

interface BulletState {
  principal: number;
  accrued: number;
}

/** Oxirida bir marta to'lanadigan kredit: berilgan oyda qancha asosiy qarz va qancha foiz yig'ilgan. */
function bulletState(terms: LoanTerms, payments: readonly LoanPayment[], atMonth: number): BulletState {
  let principal = terms.principalMinor;
  let accrued = 0;
  let month = 0;
  for (const payment of [...payments].sort(byDate)) {
    const paidMonth = Math.max(month, wholeMonthsBetween(terms.startOn, payment.paidOn));
    accrued += growth(terms, principal, accrued, paidMonth - month);
    month = paidMonth;
    accrued = Math.max(0, accrued - payment.interestMinor);
    principal = Math.max(0, principal - payment.principalMinor);
  }
  if (atMonth > month) accrued += growth(terms, principal, accrued, atMonth - month);
  return { principal, accrued: Math.round(accrued) };
}

function bulletStatus(terms: LoanTerms, payments: readonly LoanPayment[]): LoanStatus {
  const { principal, accrued } = bulletState(terms, payments, terms.termMonths);
  const last: Installment = {
    period: 1,
    dueOn: dueDate(terms, terms.termMonths),
    totalMinor: principal + accrued,
    principalMinor: principal,
    interestMinor: accrued,
    balanceAfterMinor: 0,
    state: 'planned',
  };
  const open = last.totalMinor > 0;
  return {
    remainingPrincipalMinor: principal,
    paidPeriods: open ? 0 : 1,
    schedule: open ? [last] : [],
    next: open ? last : null,
    futureInterestMinor: open ? accrued : 0,
  };
}

function monthlyPlan(terms: LoanTerms, startBalance: number, from: number, regular: number, bank: BankTotals): Installment[] {
  const rate = monthlyRate(terms);
  const rows: Installment[] = [];
  let balance = startBalance;
  let part = regular;
  for (let period = from; balance > 0; period += 1) {
    const interest = Math.round(balance * rate);
    const isLast = period >= terms.termMonths;
    const bankTotal = bank.get(period);
    let principal = terms.method === 'annuity' ? part - interest : part;
    if (bankTotal !== undefined) principal = bankTotal - interest;
    principal = Math.max(0, Math.min(principal, balance));
    if (isLast) principal = balance;
    balance -= principal;
    rows.push({
      period,
      dueOn: dueDate(terms, period),
      totalMinor: principal + interest,
      principalMinor: principal,
      interestMinor: interest,
      balanceAfterMinor: balance,
      state: bankTotal === undefined ? 'planned' : 'bank',
    });
    if (bankTotal !== undefined && !isLast) part = regularPart(terms, balance, terms.termMonths - period);
  }
  return rows;
}

/** Teng to'lovda oylik summa, kamayib boruvchida har oygi asosiy qism. */
function regularPart(terms: LoanTerms, balance: number, months: number): number {
  const left = Math.max(1, months);
  return terms.method === 'annuity' ? annuityPayment(balance, monthlyRate(terms), left) : Math.ceil(balance / left);
}

function plannedBalance(terms: LoanTerms, afterPeriods: number): number {
  const plan = monthlyPlan(terms, terms.principalMinor, 1, regularPart(terms, terms.principalMinor, terms.termMonths), new Map());
  return afterPeriods === 0 ? terms.principalMinor : (plan[afterPeriods - 1]?.balanceAfterMinor ?? 0);
}

function monthlyStatus(terms: LoanTerms, payments: readonly LoanPayment[], bank: BankTotals): LoanStatus {
  let balance = terms.principalMinor;
  const paid: Installment[] = [];
  for (const payment of [...payments].sort(byDate)) {
    balance = Math.max(0, balance - payment.principalMinor);
    if (payment.period !== null) {
      paid.push({
        period: payment.period,
        dueOn: dueDate(terms, payment.period),
        totalMinor: payment.principalMinor + payment.interestMinor,
        principalMinor: payment.principalMinor,
        interestMinor: payment.interestMinor,
        balanceAfterMinor: balance,
        state: 'paid',
      });
    }
  }
  const from = paid.reduce((max, row) => Math.max(max, row.period), 0) + 1;
  // Rejadan ortda qolinsa, qolgan oylarga qayta bo'linadi. Oldinda bo'lsa, oylik to'lov o'zgarmaydi, muddat qisqaradi.
  const behind = balance > plannedBalance(terms, from - 1) + terms.termMonths;
  const regular = behind
    ? regularPart(terms, balance, terms.termMonths - from + 1)
    : regularPart(terms, terms.principalMinor, terms.termMonths);
  const plan = monthlyPlan(terms, balance, from, regular, bank);
  return {
    remainingPrincipalMinor: balance,
    paidPeriods: from - 1,
    schedule: [...paid, ...plan],
    next: plan[0] ?? null,
    futureInterestMinor: plan.reduce((sum, row) => sum + row.interestMinor, 0),
  };
}

export function loanStatus(terms: LoanTerms, payments: readonly LoanPayment[] = [], bank: BankTotals = new Map()): LoanStatus {
  return isBullet(terms) ? bulletStatus(terms, payments) : monthlyStatus(terms, payments, bank);
}

export interface PaymentSplit {
  principalMinor: number;
  interestMinor: number;
}

/** To'lovni foiz va asosiy qarzga ajratadi (jarima bunga kirmaydi). */
export function splitPayment(
  terms: LoanTerms,
  payments: readonly LoanPayment[],
  bank: BankTotals,
  totalMinor: number,
  paidOn: string,
  isPrepayment: boolean,
): PaymentSplit {
  const status = loanStatus(terms, payments, bank);
  if (isBullet(terms)) {
    const { principal, accrued } = bulletState(terms, payments, wholeMonthsBetween(terms.startOn, paidOn));
    const interest = Math.min(accrued, totalMinor);
    return { interestMinor: interest, principalMinor: Math.min(principal, totalMinor - interest) };
  }
  const interest = isPrepayment ? 0 : Math.min(status.next?.interestMinor ?? 0, totalMinor);
  return { interestMinor: interest, principalMinor: Math.min(status.remainingPrincipalMinor, totalMinor - interest) };
}

/** Muddatidan oldin to'lansa: qancha foiz tejaladi va necha oy oldin tugaydi. */
export function prepaymentEffect(
  terms: LoanTerms,
  payments: readonly LoanPayment[],
  bank: BankTotals,
  extraMinor: number,
  paidOn: string,
): PrepaymentEffect {
  const before = loanStatus(terms, payments, bank);
  const split = splitPayment(terms, payments, bank, extraMinor, paidOn, true);
  const extra: LoanPayment = { id: 'extra', period: null, paidOn, penaltyMinor: 0, ...split };
  const after = loanStatus(terms, [...payments, extra], bank);
  return {
    interestSavedMinor: before.futureInterestMinor - after.futureInterestMinor - split.interestMinor,
    monthsSaved: isBullet(terms) ? 0 : before.schedule.length - after.schedule.length,
  };
}

/** Yangi kredit oynasidagi oldindan ko'rsatish: oyma-oy yig'iladigan oddiy foiz va foizning foizi. */
export function interestGrowth(terms: LoanTerms): { simpleMinor: number; compoundMinor: number }[] {
  return Array.from({ length: terms.termMonths }, (_, index) => {
    const months = index + 1;
    const simple = growth({ ...terms, method: 'simple' }, terms.principalMinor, 0, months);
    const total = terms.method === 'compound' ? growth(terms, terms.principalMinor, 0, months) : simple;
    return { simpleMinor: Math.round(simple), compoundMinor: Math.max(0, Math.round(total - simple)) };
  });
}
