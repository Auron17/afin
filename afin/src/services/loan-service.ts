import { write } from '@/db/changes';
import type { Db } from '@/db/driver';
import { newId, nowStamp } from '@/db/ids';
import { loanStatus, splitPayment, type BankTotals, type LoanStatus } from '@/domain/loan';
import { formatMoney } from '@/domain/money';
import type { Compounding, Currency, Loan, LoanMethod, LoanPayment } from '@/domain/types';
import { fullDate, logDelete, logEdit } from './change-service';
import { insertEntry, requireAmount, requireDate, walletCurrency } from './entry-service';
import { UserError } from './errors';

interface LoanRow {
  id: string;
  name: string;
  currency: Currency;
  principal_minor: number;
  rate_milli: number;
  method: LoanMethod;
  compounding: Compounding;
  term_months: number;
  start_on: string;
  payment_day: number;
}

interface PaymentRow {
  id: string;
  loan_id: string;
  period: number | null;
  paid_on: string;
  principal_minor: number;
  interest_minor: number;
  penalty_minor: number;
  state: 'planned' | 'actual';
}

export interface LoanDetail {
  loan: Loan;
  payments: LoanPayment[];
  bank: BankTotals;
  status: LoanStatus;
}

export async function listLoans(db: Db): Promise<LoanDetail[]> {
  const loans = await db.all<LoanRow>('SELECT * FROM loans WHERE deleted_at IS NULL ORDER BY created_at');
  const rows = await db.all<PaymentRow>('SELECT * FROM loan_payments WHERE deleted_at IS NULL ORDER BY paid_on, created_at');
  return loans.map((row) => {
    const loan: Loan = {
      id: row.id,
      name: row.name,
      currency: row.currency,
      principalMinor: row.principal_minor,
      rateMilli: row.rate_milli,
      method: row.method,
      compounding: row.compounding,
      termMonths: row.term_months,
      startOn: row.start_on,
      paymentDay: row.payment_day,
    };
    const own = rows.filter((payment) => payment.loan_id === row.id);
    const payments = own
      .filter((payment) => payment.state === 'actual')
      .map((payment) => ({
        id: payment.id,
        period: payment.period,
        paidOn: payment.paid_on,
        principalMinor: payment.principal_minor,
        interestMinor: payment.interest_minor,
        penaltyMinor: payment.penalty_minor,
      }));
    const bank: BankTotals = new Map(
      own.filter((payment) => payment.state === 'planned' && payment.period !== null)
        .map((payment) => [payment.period ?? 0, payment.principal_minor + payment.interest_minor]),
    );
    return { loan, payments, bank, status: loanStatus(loan, payments, bank) };
  });
}

export async function getLoan(db: Db, id: string): Promise<LoanDetail> {
  const detail = (await listLoans(db)).find((item) => item.loan.id === id);
  if (!detail) throw new UserError('Kredit topilmadi.');
  return detail;
}

export interface LoanDraft extends Omit<Loan, 'id'> {
  /** null: kredit ilovadan oldin olingan, hamyon qoldig'iga tegmaydi */
  walletId: string | null;
  /** Ilovadan oldin nechta oylik to'lov qilingan */
  alreadyPaid: number;
}

export function checkLoan(draft: LoanDraft): void {
  requireAmount(draft.principalMinor);
  requireDate(draft.startOn);
  if (!draft.name.trim()) throw new UserError('Kreditga nom bering.');
  if (!Number.isInteger(draft.rateMilli) || draft.rateMilli < 0 || draft.rateMilli > 1_000_000) throw new UserError('Yillik foizni tekshiring.');
  if (!Number.isInteger(draft.termMonths) || draft.termMonths < 1 || draft.termMonths > 600) throw new UserError('Muddatni oyda kiriting.');
  if (draft.paymentDay < 1 || draft.paymentDay > 31) throw new UserError('Toʻlov kuni 1 dan 31 gacha boʻladi.');
  if (draft.alreadyPaid < 0 || draft.alreadyPaid >= draft.termMonths) throw new UserError('Toʻlangan oylar muddatdan kam boʻlishi kerak.');
}

async function insertPayment(
  db: Db, loanId: string, entryId: string | null, payment: Omit<LoanPayment, 'id'>, state: 'planned' | 'actual',
): Promise<void> {
  const now = nowStamp();
  await db.run(
    `INSERT INTO loan_payments (id, loan_id, entry_id, period, paid_on, principal_minor, interest_minor, penalty_minor, state, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    [newId(), loanId, entryId, payment.period, payment.paidOn, payment.principalMinor, payment.interestMinor, payment.penaltyMinor, state, now, now],
  );
}

export async function createLoan(db: Db, draft: LoanDraft): Promise<string> {
  checkLoan(draft);
  const currency = draft.walletId ? await walletCurrency(db, draft.walletId) : draft.currency;
  const id = newId();
  const now = nowStamp();
  await write(db, async () => {
    await db.run(
      `INSERT INTO loans (id, name, currency, principal_minor, rate_milli, method, compounding, term_months, start_on, payment_day, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      [id, draft.name.trim(), currency, draft.principalMinor, draft.rateMilli, draft.method, draft.compounding, draft.termMonths,
        draft.startOn, draft.paymentDay, now, now],
    );
    if (draft.walletId) {
      await insertEntry(db, {
        kind: 'loan', flow: 'in', amountMinor: draft.principalMinor, currency, walletId: draft.walletId,
        occurredOn: draft.startOn, loanId: id,
      });
    }
    const paidRows = loanStatus(draft).schedule.slice(0, draft.alreadyPaid);
    for (const row of paidRows) {
      await insertPayment(db, id, null, {
        period: row.period, paidOn: row.dueOn, principalMinor: row.principalMinor, interestMinor: row.interestMinor, penaltyMinor: 0,
      }, 'actual');
    }
  });
  return id;
}

export interface LoanPaymentDraft {
  loanId: string;
  /** Jarimasiz summa */
  amountMinor: number;
  penaltyMinor: number;
  walletId: string;
  paidOn: string;
  isPrepayment: boolean;
}

export async function payLoan(db: Db, draft: LoanPaymentDraft): Promise<void> {
  requireAmount(draft.amountMinor);
  requireDate(draft.paidOn);
  if (draft.penaltyMinor < 0) throw new UserError('Jarimani tekshiring.');
  const { loan, payments, bank, status } = await getLoan(db, draft.loanId);
  if (!status.next) throw new UserError('Bu kredit toʻliq yopilgan.');
  if ((await walletCurrency(db, draft.walletId)) !== loan.currency) throw new UserError('Kredit bilan bir xil valyutadagi hamyonni tanlang.');
  const last = payments[payments.length - 1];
  if (last && draft.paidOn < last.paidOn) throw new UserError('Sana oxirgi toʻlovdan oldin boʻlmaydi.');
  const split = splitPayment(loan, payments, bank, draft.amountMinor, draft.paidOn, draft.isPrepayment);
  if (split.principalMinor + split.interestMinor < draft.amountMinor) throw new UserError('Summa qolgan qarzdan koʻp.');
  const monthly = loan.method === 'annuity' || loan.method === 'differential';
  await write(db, async () => {
    const entryId = await insertEntry(db, {
      kind: 'loan', flow: 'out', amountMinor: draft.amountMinor + draft.penaltyMinor, currency: loan.currency,
      walletId: draft.walletId, occurredOn: draft.paidOn, loanId: loan.id, item: draft.isPrepayment ? 'Muddatidan oldin toʻlov' : '',
    });
    await insertPayment(db, loan.id, entryId, {
      period: draft.isPrepayment || !monthly ? null : (status.next?.period ?? null),
      paidOn: draft.paidOn, principalMinor: split.principalMinor, interestMinor: split.interestMinor, penaltyMinor: draft.penaltyMinor,
    }, 'actual');
  });
}

/** Keyingi to'lovni bank jadvalidagi raqamga almashtiradi. null: o'zimizning hisobga qaytaradi. */
export async function setBankTotal(db: Db, loanId: string, period: number, totalMinor: number | null): Promise<void> {
  const { loan, status, bank } = await getLoan(db, loanId);
  const row = status.schedule.find((item) => item.period === period && item.state !== 'paid');
  if (!row) throw new UserError('Bu oy allaqachon toʻlangan.');
  if (totalMinor !== null && totalMinor < row.interestMinor) throw new UserError('Toʻlov shu oy foizidan kam boʻlmaydi.');
  const now = nowStamp();
  await write(db, async () => {
    if (bank.has(period)) {
      await db.run("UPDATE loan_payments SET deleted_at = ?, updated_at = ? WHERE loan_id = ? AND period = ? AND state = 'planned' AND deleted_at IS NULL", [
        now, now, loanId, period,
      ]);
    }
    if (totalMinor !== null) {
      await insertPayment(db, loanId, null, {
        period, paidOn: row.dueOn, principalMinor: totalMinor - row.interestMinor, interestMinor: row.interestMinor, penaltyMinor: 0,
      }, 'planned');
    }
    const next = (await getLoan(db, loanId)).status.schedule.find((item) => item.period === period);
    await logEdit(db, loan.name, [[`${fullDate(row.dueOn)} toʻlovi`, formatMoney(row.totalMinor, loan.currency), next ? formatMoney(next.totalMinor, loan.currency) : null]]);
  });
}

/** Faqat oxirgi to'lov bekor qilinadi, chunki keyingilari undan hisoblangan. */
export async function undoLastPayment(db: Db, loanId: string): Promise<void> {
  const row = await db.first<{ id: string; entry_id: string | null }>(
    "SELECT id, entry_id FROM loan_payments WHERE loan_id = ? AND state = 'actual' AND deleted_at IS NULL ORDER BY paid_on DESC, created_at DESC, period DESC LIMIT 1",
    [loanId],
  );
  if (!row) throw new UserError('Toʻlov topilmadi.');
  const now = nowStamp();
  const { loan, payments } = await getLoan(db, loanId);
  const payment = payments.find((item) => item.id === row.id);
  await write(db, async () => {
    if (payment) {
      await logDelete(db, `${loan.name} toʻlovi, ${formatMoney(payment.principalMinor + payment.interestMinor + payment.penaltyMinor, loan.currency)}`, [['Sana', fullDate(payment.paidOn)]]);
    }
    await db.run('UPDATE loan_payments SET deleted_at = ?, updated_at = ? WHERE id = ?', [now, now, row.id]);
    if (row.entry_id) await db.run('UPDATE entries SET deleted_at = ?, updated_at = ? WHERE id = ?', [now, now, row.entry_id]);
  });
}

export async function deleteLoan(db: Db, id: string): Promise<void> {
  const now = nowStamp();
  const { loan, status } = await getLoan(db, id);
  await write(db, async () => {
    await logDelete(db, `${loan.name}, ${formatMoney(loan.principalMinor, loan.currency)}`, [['Qolgan qarz', formatMoney(status.remainingPrincipalMinor, loan.currency)], ['Boshlangan kun', fullDate(loan.startOn)]]);
    await db.run('UPDATE entries SET deleted_at = ?, updated_at = ? WHERE loan_id = ? AND deleted_at IS NULL', [now, now, id]);
    await db.run('UPDATE loan_payments SET deleted_at = ?, updated_at = ? WHERE loan_id = ? AND deleted_at IS NULL', [now, now, id]);
    await db.run('UPDATE loans SET deleted_at = ?, updated_at = ? WHERE id = ?', [now, now, id]);
  });
}
