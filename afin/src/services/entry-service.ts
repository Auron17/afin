import { write } from '@/db/changes';
import type { Db, SqlValue } from '@/db/driver';
import { newId, nowStamp } from '@/db/ids';
import { isValidIso } from '@/domain/dates';
import { formatMoney } from '@/domain/money';
import type { Currency, DebtDirection, Entry, EntryKind, Flow } from '@/domain/types';
import { fullDate, logDelete, logEdit } from './change-service';
import { UserError } from './errors';

export interface HistoryItem extends Entry {
  walletName: string | null;
  toWalletName: string | null;
  toCurrency: Currency | null;
  categoryName: string | null;
  personName: string | null;
  debtDirection: DebtDirection | null;
  loanName: string | null;
}

export type HistoryFilter = 'all' | 'expense' | 'income' | 'debt';

interface HistoryRow {
  id: string;
  kind: EntryKind;
  flow: Flow;
  amount_minor: number;
  currency: Currency;
  wallet_id: string | null;
  to_wallet_id: string | null;
  to_amount_minor: number | null;
  category_id: string | null;
  item: string;
  fee_minor: number;
  cashback_minor: number;
  occurred_on: string;
  debt_id: string | null;
  loan_id: string | null;
  wallet_name: string | null;
  to_wallet_name: string | null;
  to_currency: Currency | null;
  category_name: string | null;
  person_name: string | null;
  debt_direction: DebtDirection | null;
  loan_name: string | null;
}

const SELECT_HISTORY = `
  SELECT e.*, w.name AS wallet_name, t.name AS to_wallet_name, t.currency AS to_currency, c.name AS category_name,
    p.name AS person_name, d.direction AS debt_direction, l.name AS loan_name
  FROM entries e
  LEFT JOIN wallets w ON w.id = e.wallet_id
  LEFT JOIN wallets t ON t.id = e.to_wallet_id
  LEFT JOIN categories c ON c.id = e.category_id
  LEFT JOIN debts d ON d.id = e.debt_id
  LEFT JOIN people p ON p.id = d.person_id
  LEFT JOIN loans l ON l.id = e.loan_id
  WHERE e.deleted_at IS NULL`;

const FILTER_SQL: Record<HistoryFilter, string> = {
  all: '',
  expense: " AND e.kind = 'expense'",
  income: " AND e.kind = 'income'",
  debt: " AND e.kind IN ('debt','loan')",
};

const toItem = (row: HistoryRow): HistoryItem => ({
  id: row.id,
  kind: row.kind,
  flow: row.flow,
  amountMinor: row.amount_minor,
  currency: row.currency,
  walletId: row.wallet_id,
  toWalletId: row.to_wallet_id,
  toAmountMinor: row.to_amount_minor,
  categoryId: row.category_id,
  item: row.item,
  feeMinor: row.fee_minor,
  cashbackMinor: row.cashback_minor,
  occurredOn: row.occurred_on,
  debtId: row.debt_id,
  loanId: row.loan_id,
  walletName: row.wallet_name,
  toWalletName: row.to_wallet_name,
  toCurrency: row.to_currency,
  categoryName: row.category_name,
  personName: row.person_name,
  debtDirection: row.debt_direction,
  loanName: row.loan_name,
});

const searchable = (item: HistoryItem): string =>
  [item.item, item.categoryName, item.personName, item.walletName, item.toWalletName, item.loanName, String(Math.round(item.amountMinor / 100))]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

const plain = (text: string): string => text.toLowerCase().replace(/[ʻʼ’‘`']/g, "'").trim();

export async function listHistory(db: Db, filter: HistoryFilter, search: string): Promise<HistoryItem[]> {
  const rows = await db.all<HistoryRow>(`${SELECT_HISTORY}${FILTER_SQL[filter]} ORDER BY e.occurred_on DESC, e.created_at DESC, e.rowid DESC`);
  const items = rows.map(toItem);
  const wanted = plain(search);
  if (!wanted) return items;
  const digits = wanted.replace(/\s/g, '');
  return items.filter((item) => {
    const text = plain(searchable(item));
    return text.includes(wanted) || (/^\d+$/.test(digits) && text.includes(digits));
  });
}

export async function getEntry(db: Db, id: string): Promise<HistoryItem> {
  const row = await db.first<HistoryRow>(`${SELECT_HISTORY} AND e.id = ?`, [id]);
  if (!row) throw new UserError('Yozuv topilmadi.');
  return toItem(row);
}

export interface NewEntry {
  kind: EntryKind;
  flow: Flow;
  amountMinor: number;
  currency: Currency;
  walletId: string | null;
  toWalletId?: string | null;
  toAmountMinor?: number | null;
  categoryId?: string | null;
  item?: string;
  feeMinor?: number;
  cashbackMinor?: number;
  occurredOn: string;
  debtId?: string | null;
  loanId?: string | null;
}

/** Tranzaksiya ichida chaqiriladi. Yangi yozuvning ID'sini qaytaradi. */
export async function insertEntry(db: Db, entry: NewEntry): Promise<string> {
  const id = newId();
  const now = nowStamp();
  await db.run(
    `INSERT INTO entries (id, kind, flow, amount_minor, currency, wallet_id, to_wallet_id, to_amount_minor, category_id, item,
      fee_minor, cashback_minor, occurred_on, debt_id, loan_id, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [id, entry.kind, entry.flow, entry.amountMinor, entry.currency, entry.walletId, entry.toWalletId ?? null, entry.toAmountMinor ?? null,
      entry.categoryId ?? null, (entry.item ?? '').trim(), entry.feeMinor ?? 0, entry.cashbackMinor ?? 0, entry.occurredOn, entry.debtId ?? null, entry.loanId ?? null, now, now],
  );
  return id;
}

export function requireAmount(amountMinor: number): void {
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) throw new UserError('Summani kiriting.');
}

/** Komissiya va keshbek. NaN: matni tushunarsiz yozilgan */
export function requireExtras(amountMinor: number, feeMinor: number, cashbackMinor: number): void {
  if (!Number.isSafeInteger(feeMinor) || feeMinor < 0) throw new UserError('Komissiyani foizda (1%) yoki summada yozing.');
  if (!Number.isSafeInteger(cashbackMinor) || cashbackMinor < 0) throw new UserError('Keshbekni foizda (1%) yoki summada yozing.');
  if (cashbackMinor > amountMinor) throw new UserError('Keshbek summadan katta boʻlmaydi.');
}

export function requireDate(date: string): void {
  if (!isValidIso(date)) throw new UserError('Sana notoʻgʻri.');
}

export async function walletCurrency(db: Db, walletId: string): Promise<Currency> {
  const row = await db.first<{ currency: Currency }>('SELECT currency FROM wallets WHERE id = ? AND deleted_at IS NULL', [walletId]);
  if (!row) throw new UserError('Hamyonni tanlang.');
  return row.currency;
}

const KIND: Record<EntryKind, string> = { expense: 'Xarajat', income: 'Kirim', transfer: 'Oʻtkazma', debt: 'Qarz', loan: 'Kredit' };
const money = (item: HistoryItem): string => formatMoney(item.amountMinor, item.currency);
const extra = (item: HistoryItem, minor: number): string | null => (minor > 0 ? formatMoney(minor, item.currency) : null);
const received = (item: HistoryItem): string | null => (item.toAmountMinor !== null && item.toCurrency !== item.currency ? formatMoney(item.toAmountMinor, item.toCurrency ?? item.currency) : null);
export const entryTitle = (item: HistoryItem): string => `${item.item || item.categoryName || KIND[item.kind]}, ${money(item)}`;

async function updateEntry(db: Db, id: string, kinds: EntryKind[], fields: Record<string, SqlValue>): Promise<void> {
  const current = await getEntry(db, id);
  if (!kinds.includes(current.kind)) throw new UserError('Bu yozuv qarz yoki kredit oynasidan oʻzgartiriladi.');
  const names = Object.keys(fields);
  await write(db, async () => {
    if (fields.deleted_at) {
      await logDelete(db, entryTitle(current), [
        ['Turi', KIND[current.kind]], ['Toifa', current.categoryName], ['Hamyon', current.walletName], ['Qayerga', current.toWalletName],
        ['Komissiya', extra(current, current.feeMinor)], ['Keshbek', extra(current, current.cashbackMinor)], ['Sana', fullDate(current.occurredOn)],
      ]);
    }
    await db.run(`UPDATE entries SET ${names.map((name) => `${name} = ?`).join(', ')}, updated_at = ? WHERE id = ?`, [
      ...Object.values(fields), nowStamp(), id,
    ]);
    if (fields.deleted_at) return;
    const next = await getEntry(db, id);
    await logEdit(db, entryTitle(current), [
      ['Turi', KIND[current.kind], KIND[next.kind]],
      ['Summa', money(current), money(next)],
      ['Tushgan summa', received(current), received(next)],
      ['Komissiya', extra(current, current.feeMinor), extra(next, next.feeMinor)],
      ['Keshbek', extra(current, current.cashbackMinor), extra(next, next.cashbackMinor)],
      ['Izoh', current.item, next.item],
      ['Toifa', current.categoryName, next.categoryName],
      ['Hamyon', current.walletName, next.walletName],
      ['Qayerga', current.toWalletName, next.toWalletName],
      ['Sana', fullDate(current.occurredOn), fullDate(next.occurredOn)],
    ]);
  });
}

export interface CashEntryDraft {
  id: string | null;
  kind: 'income' | 'expense';
  amountMinor: number;
  walletId: string;
  categoryId: string | null;
  item: string;
  feeMinor?: number;
  cashbackMinor?: number;
  occurredOn: string;
}

async function checkCashEntry(db: Db, draft: CashEntryDraft) {
  requireAmount(draft.amountMinor);
  requireDate(draft.occurredOn);
  if (draft.kind === 'expense' && !draft.categoryId) throw new UserError('Toifani tanlang.');
  const currency = await walletCurrency(db, draft.walletId);
  const flow: Flow = draft.kind === 'income' ? 'in' : 'out';
  const categoryId = draft.kind === 'expense' ? draft.categoryId : null;
  const feeMinor = draft.kind === 'expense' ? (draft.feeMinor ?? 0) : 0;
  const cashbackMinor = draft.kind === 'expense' ? (draft.cashbackMinor ?? 0) : 0;
  requireExtras(draft.amountMinor, feeMinor, cashbackMinor);
  return { flow, currency, categoryId, feeMinor, cashbackMinor };
}

/** Bitta gapda aytilgan bir nechta yozuv: hammasi saqlanadi yoki birortasi ham saqlanmaydi. */
export async function saveCashEntries(db: Db, drafts: readonly CashEntryDraft[]): Promise<void> {
  const ready: NewEntry[] = [];
  for (const [index, draft] of drafts.entries()) {
    try {
      ready.push({ ...draft, ...(await checkCashEntry(db, draft)) });
    } catch (error) {
      throw error instanceof UserError ? new UserError(`${draft.item.trim() || `${index + 1}-yozuv`}: ${error.message}`) : error;
    }
  }
  await write(db, async () => {
    for (const entry of ready) await insertEntry(db, entry);
  });
}

export async function saveCashEntry(db: Db, draft: CashEntryDraft): Promise<void> {
  const { flow, currency, categoryId, feeMinor, cashbackMinor } = await checkCashEntry(db, draft);
  if (draft.id === null) {
    await write(db, async () => {
      await insertEntry(db, { ...draft, flow, currency, categoryId, feeMinor, cashbackMinor });
    });
    return;
  }
  await updateEntry(db, draft.id, ['income', 'expense'], {
    kind: draft.kind, flow, amount_minor: draft.amountMinor, currency, wallet_id: draft.walletId,
    category_id: categoryId, item: draft.item.trim(), fee_minor: feeMinor, cashback_minor: cashbackMinor, occurred_on: draft.occurredOn,
  });
}

export interface TransferDraft {
  id: string | null;
  fromWalletId: string;
  toWalletId: string;
  amountMinor: number;
  /** Valyutalar har xil bo'lsa, ikkinchi hamyonga tushgan summa */
  toAmountMinor: number;
  feeMinor?: number;
  occurredOn: string;
}

export async function saveTransfer(db: Db, draft: TransferDraft): Promise<void> {
  requireAmount(draft.amountMinor);
  requireDate(draft.occurredOn);
  const feeMinor = draft.feeMinor ?? 0;
  requireExtras(draft.amountMinor, feeMinor, 0);
  if (draft.fromWalletId === draft.toWalletId) throw new UserError('Ikki xil hamyonni tanlang.');
  const currency = await walletCurrency(db, draft.fromWalletId);
  const toCurrency = await walletCurrency(db, draft.toWalletId);
  const toAmountMinor = currency === toCurrency ? draft.amountMinor : draft.toAmountMinor;
  if (toAmountMinor <= 0) throw new UserError('Ikkinchi hamyonga qancha tushganini kiriting.');
  if (draft.id === null) {
    await write(db, async () => {
      await insertEntry(db, {
        kind: 'transfer', flow: 'move', amountMinor: draft.amountMinor, currency, walletId: draft.fromWalletId,
        toWalletId: draft.toWalletId, toAmountMinor, feeMinor, occurredOn: draft.occurredOn,
      });
    });
    return;
  }
  await updateEntry(db, draft.id, ['transfer'], {
    amount_minor: draft.amountMinor, currency, wallet_id: draft.fromWalletId, to_wallet_id: draft.toWalletId,
    to_amount_minor: toAmountMinor, fee_minor: feeMinor, occurred_on: draft.occurredOn,
  });
}

export async function deleteEntry(db: Db, id: string): Promise<void> {
  const now = nowStamp();
  await updateEntry(db, id, ['income', 'expense', 'transfer'], { deleted_at: now });
}
