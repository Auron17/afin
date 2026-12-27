import { write } from '@/db/changes';
import type { Db } from '@/db/driver';
import { newId, nowStamp } from '@/db/ids';
import { formatMoney } from '@/domain/money';
import type { Currency, DebtDirection, DebtSummary, Flow } from '@/domain/types';
import { fullDate, logDelete, logEdit } from './change-service';
import { getEntry, insertEntry, requireAmount, requireDate, requireExtras, walletCurrency } from './entry-service';
import { UserError } from './errors';

interface DebtRow {
  id: string;
  person_id: string;
  person_name: string;
  direction: DebtDirection;
  currency: Currency;
  amount_minor: number;
  returned_minor: number;
  opened_on: string;
  due_on: string | null;
}

const openFlow = (direction: DebtDirection): Flow => (direction === 'lent' ? 'out' : 'in');
const returnFlow = (direction: DebtDirection): Flow => (direction === 'lent' ? 'in' : 'out');

export async function listDebts(db: Db): Promise<DebtSummary[]> {
  const rows = await db.all<DebtRow>(`
    SELECT d.*, p.name AS person_name, COALESCE((SELECT SUM(e.amount_minor) FROM entries e
      WHERE e.debt_id = d.id AND e.deleted_at IS NULL AND e.flow = CASE d.direction WHEN 'lent' THEN 'in' ELSE 'out' END), 0) AS returned_minor
    FROM debts d JOIN people p ON p.id = d.person_id
    WHERE d.deleted_at IS NULL ORDER BY d.due_on IS NULL, d.due_on, d.created_at DESC`);
  return rows.map((row) => ({
    id: row.id,
    personId: row.person_id,
    personName: row.person_name,
    direction: row.direction,
    currency: row.currency,
    amountMinor: row.amount_minor,
    returnedMinor: row.returned_minor,
    remainingMinor: row.amount_minor - row.returned_minor,
    openedOn: row.opened_on,
    dueOn: row.due_on,
  }));
}

export async function getDebt(db: Db, id: string): Promise<DebtSummary> {
  const debt = (await listDebts(db)).find((item) => item.id === id);
  if (!debt) throw new UserError('Qarz topilmadi.');
  return debt;
}

export const listPeople = (db: Db): Promise<{ id: string; name: string }[]> =>
  db.all('SELECT id, name FROM people WHERE deleted_at IS NULL ORDER BY updated_at DESC');

export interface DebtDraft {
  direction: DebtDirection;
  personName: string;
  amountMinor: number;
  currency: Currency;
  /** null: pul ilovadan oldin berilgan yoki olingan, hamyon qoldig'iga tegmaydi */
  walletId: string | null;
  /** Qarz o'tkazilganda bank olgan komissiya */
  feeMinor?: number;
  occurredOn: string;
  dueOn: string | null;
}

async function personId(db: Db, name: string): Promise<string> {
  const people = await listPeople(db);
  const known = people.find((person) => person.name.toLowerCase() === name.toLowerCase());
  const now = nowStamp();
  if (known) {
    await db.run('UPDATE people SET updated_at = ? WHERE id = ?', [now, known.id]);
    return known.id;
  }
  const id = newId();
  await db.run('INSERT INTO people (id, name, created_at, updated_at) VALUES (?,?,?,?)', [id, name, now, now]);
  return id;
}

export async function createDebt(db: Db, draft: DebtDraft): Promise<void> {
  requireAmount(draft.amountMinor);
  requireDate(draft.occurredOn);
  const feeMinor = draft.walletId && draft.direction === 'lent' ? (draft.feeMinor ?? 0) : 0;
  requireExtras(draft.amountMinor, feeMinor, 0);
  const name = draft.personName.trim();
  if (!name) throw new UserError('Ismni yozing.');
  if (draft.dueOn && draft.dueOn < draft.occurredOn) throw new UserError('Qaytarish kuni qarz kunidan oldin boʻlmaydi.');
  const currency = draft.walletId ? await walletCurrency(db, draft.walletId) : draft.currency;
  await write(db, async () => {
    const id = newId();
    const now = nowStamp();
    await db.run(
      'INSERT INTO debts (id, person_id, direction, currency, amount_minor, opened_on, due_on, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)',
      [id, await personId(db, name), draft.direction, currency, draft.amountMinor, draft.occurredOn, draft.dueOn, now, now],
    );
    await insertEntry(db, {
      kind: 'debt', flow: openFlow(draft.direction), amountMinor: draft.amountMinor, currency,
      walletId: draft.walletId, feeMinor, occurredOn: draft.occurredOn, debtId: id,
    });
  });
}

export interface RepaymentDraft {
  debtId: string;
  amountMinor: number;
  walletId: string;
  occurredOn: string;
}

export async function repayDebt(db: Db, draft: RepaymentDraft): Promise<void> {
  requireAmount(draft.amountMinor);
  requireDate(draft.occurredOn);
  const debt = await getDebt(db, draft.debtId);
  if (draft.amountMinor > debt.remainingMinor) throw new UserError('Qaytarilgan pul qolgan qarzdan koʻp.');
  if ((await walletCurrency(db, draft.walletId)) !== debt.currency) throw new UserError('Qarz bilan bir xil valyutadagi hamyonni tanlang.');
  await write(db, async () => {
    await insertEntry(db, {
      kind: 'debt', flow: returnFlow(debt.direction), amountMinor: draft.amountMinor, currency: debt.currency,
      walletId: draft.walletId, occurredOn: draft.occurredOn, debtId: debt.id,
    });
  });
}

const debtTitle = (debt: DebtSummary): string => `${debt.personName}, ${debt.direction === 'lent' ? 'berilgan qarz' : 'olingan qarz'} ${formatMoney(debt.amountMinor, debt.currency)}`;

export interface RepaymentRow {
  id: string;
  amountMinor: number;
  occurredOn: string;
  walletName: string | null;
}

export async function listRepayments(db: Db, debt: DebtSummary): Promise<RepaymentRow[]> {
  return db.all<RepaymentRow>(
    `SELECT e.id, e.amount_minor AS amountMinor, e.occurred_on AS occurredOn, w.name AS walletName
     FROM entries e LEFT JOIN wallets w ON w.id = e.wallet_id
     WHERE e.debt_id = ? AND e.flow = ? AND e.deleted_at IS NULL ORDER BY e.occurred_on DESC, e.created_at DESC`,
    [debt.id, returnFlow(debt.direction)],
  );
}

export async function deleteRepayment(db: Db, entryId: string): Promise<void> {
  const now = nowStamp();
  const entry = await getEntry(db, entryId);
  await write(db, async () => {
    await logDelete(db, `${entry.personName ?? 'Qarz'}, qaytarilgan pul ${formatMoney(entry.amountMinor, entry.currency)}`, [['Hamyon', entry.walletName], ['Sana', fullDate(entry.occurredOn)]]);
    await db.run('UPDATE entries SET deleted_at = ?, updated_at = ? WHERE id = ? AND debt_id IS NOT NULL', [now, now, entryId]);
  });
}

export async function setDebtDue(db: Db, id: string, dueOn: string | null): Promise<void> {
  if (dueOn) requireDate(dueOn);
  const debt = await getDebt(db, id);
  await write(db, async () => {
    await db.run('UPDATE debts SET due_on = ?, updated_at = ? WHERE id = ?', [dueOn, nowStamp(), id]);
    await logEdit(db, debtTitle(debt), [['Qaytarish kuni', debt.dueOn && fullDate(debt.dueOn), dueOn && fullDate(dueOn)]]);
  });
}

/** Qarz bilan birga unga bog'liq hamma yozuv o'chadi, hamyon qoldig'i avvalgi holiga qaytadi. */
export async function deleteDebt(db: Db, id: string): Promise<void> {
  const now = nowStamp();
  const debt = await getDebt(db, id);
  await write(db, async () => {
    await logDelete(db, debtTitle(debt), [['Qaytarilgani', debt.returnedMinor > 0 ? formatMoney(debt.returnedMinor, debt.currency) : null], ['Olingan kun', fullDate(debt.openedOn)]]);
    await db.run('UPDATE entries SET deleted_at = ?, updated_at = ? WHERE debt_id = ? AND deleted_at IS NULL', [now, now, id]);
    await db.run('UPDATE debts SET deleted_at = ?, updated_at = ? WHERE id = ?', [now, now, id]);
  });
}
