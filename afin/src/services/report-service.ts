import { write } from '@/db/changes';
import type { Db } from '@/db/driver';
import { nowStamp } from '@/db/ids';
import { INTEREST_CATEGORY_ID } from '@/db/seed';
import { daysBetween, monthEnd, monthOf, monthStart, shiftMonth } from '@/domain/dates';
import { reviewMonth, type Finding, type MonthReview, type PenaltyFact } from '@/domain/insights';
import { dueDate, prepaymentEffect } from '@/domain/loan';
import { buildReport, lastClosedMonth, reportRange, type Report, type ReportPeriod, type ReportRange, type SpendingRow } from '@/domain/report';
import type { Category, Currency } from '@/domain/types';
import { listCategories } from './category-service';
import { listLoans } from './loan-service';

const spending = (db: Db, currency: Currency, from: string, to: string): Promise<SpendingRow[]> =>
  db.all<SpendingRow>(
    `SELECT id, occurred_on AS occurredOn, amount_minor AS amountMinor, category_id AS categoryId, item FROM spending
     WHERE currency = ? AND occurred_on BETWEEN ? AND ? ORDER BY occurred_on`,
    [currency, from, to],
  );

export interface ReportData {
  range: ReportRange;
  report: Report;
  dollarMinor: number;
  /** Yakuni ko'rsatiladigan o'tgan oy, yozuvi bo'lsa */
  closed: { month: string; review: MonthReview } | null;
}

export async function loadReport(db: Db, period: ReportPeriod, today: string): Promise<ReportData> {
  const range = reportRange(period, today);
  const categories = await listCategories(db);
  const rows = await spending(db, 'UZS', range.from, range.to);
  const previous = await spending(db, 'UZS', range.previousFrom, range.previousTo);
  const dollars = await spending(db, 'USD', range.from, range.to);
  const month = lastClosedMonth(today);
  const { review } = await loadMonthReview(db, month, today);
  return {
    range,
    report: buildReport(range, rows, previous, categories),
    dollarMinor: dollars.reduce((sum, row) => sum + row.amountMinor, 0),
    closed: review.totalMinor > 0 ? { month, review } : null,
  };
}

export interface MonthAdvice {
  loanId: string;
  extraMinor: number;
  interestSavedMinor: number;
}

export interface MonthReviewData {
  review: MonthReview;
  categories: Category[];
  incomeMinor: number;
  advice: MonthAdvice | null;
}

export async function loadMonthReview(db: Db, month: string, today: string): Promise<MonthReviewData> {
  const from = monthStart(month);
  const to = monthEnd(month);
  const categories = await listCategories(db);
  const rows = await spending(db, 'UZS', monthStart(shiftMonth(month, -3)), to);
  const first = await db.first<{ month: string | null }>("SELECT substr(MIN(occurred_on), 1, 7) AS month FROM spending WHERE currency = 'UZS'");
  const income = await db.first<{ total: number }>(
    "SELECT COALESCE(SUM(amount_minor), 0) AS total FROM entries WHERE kind = 'income' AND currency = 'UZS' AND deleted_at IS NULL AND occurred_on BETWEEN ? AND ?",
    [from, to],
  );
  const loans = (await listLoans(db)).filter((item) => item.loan.currency === 'UZS');
  const inMonth = (date: string): boolean => monthOf(date) === month;
  const penalties: PenaltyFact[] = loans.flatMap(({ loan, payments }) =>
    payments
      .filter((payment) => payment.penaltyMinor > 0 && inMonth(payment.paidOn))
      .map((payment) => ({
        loanName: loan.name,
        amountMinor: payment.penaltyMinor,
        daysLate: payment.period === null ? 0 : Math.max(0, daysBetween(dueDate(loan, payment.period), payment.paidOn)),
      })),
  );
  const prepaidLoanMinor = loans.reduce((sum, { loan, payments }) => {
    if (loan.method === 'simple' || loan.method === 'compound') return sum;
    return sum + payments.filter((payment) => payment.period === null && inMonth(payment.paidOn)).reduce((part, payment) => part + payment.principalMinor, 0);
  }, 0);
  const early = await db.first<{ total: number }>(
    `SELECT COALESCE(SUM(e.amount_minor), 0) AS total FROM entries e JOIN debts d ON d.id = e.debt_id
     WHERE d.direction = 'borrowed' AND d.currency = 'UZS' AND e.flow = 'out' AND e.deleted_at IS NULL AND d.deleted_at IS NULL
       AND d.due_on IS NOT NULL AND e.occurred_on < d.due_on AND e.occurred_on BETWEEN ? AND ?`,
    [from, to],
  );
  const answers = await db.all<{ finding_key: string }>("SELECT finding_key FROM findings WHERE month = ? AND answer = 'needed' AND deleted_at IS NULL", [month]);
  const review = reviewMonth(
    {
      month, rows, firstMonth: first?.month ?? null, interestCategoryId: INTEREST_CATEGORY_ID, penalties, prepaidLoanMinor,
      earlyDebtMinor: early?.total ?? 0, excusedKeys: new Set(answers.map((answer) => answer.finding_key)),
    },
    categories,
  );
  // Ortiqcha pul eng qimmat kreditga qo'yilsa foydasi eng katta bo'ladi
  const target = loans.filter((item) => item.status.next !== null).sort((a, b) => b.loan.rateMilli - a.loan.rateMilli)[0];
  let advice: MonthAdvice | null = null;
  if (target && review.excessMinor > 0) {
    const extraMinor = Math.min(review.excessMinor, target.status.remainingPrincipalMinor);
    const effect = prepaymentEffect(target.loan, target.payments, target.bank, extraMinor, today);
    if (effect.interestSavedMinor > 0) advice = { loanId: target.loan.id, extraMinor, interestSavedMinor: effect.interestSavedMinor };
  }
  return { review, categories, incomeMinor: income?.total ?? 0, advice };
}

/** "Bu kerak edi" javobini eslab qoladi yoki qaytarib oladi. */
export async function answerFinding(db: Db, month: string, finding: Finding, needed: boolean): Promise<void> {
  const now = nowStamp();
  await write(db, () =>
    db.run(
      `INSERT INTO findings (id, month, finding_key, verdict, reason, answer, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)
       ON CONFLICT (month, finding_key) DO UPDATE SET answer = excluded.answer, verdict = excluded.verdict, updated_at = excluded.updated_at`,
      [`${month}:${finding.key}`, month, finding.key, needed ? 'good' : 'excess', finding.reason, needed ? 'needed' : null, now, now],
    ),
  );
}
