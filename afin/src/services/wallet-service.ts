import { write } from '@/db/changes';
import type { Db } from '@/db/driver';
import { newId, nowStamp } from '@/db/ids';
import { currencyLabel, formatMoney } from '@/domain/money';
import type { Currency, Wallet, WalletKind, WalletWithBalance } from '@/domain/types';
import { logDelete, logEdit } from './change-service';
import { UserError } from './errors';

const KIND: Record<WalletKind, string> = { cash: 'Naqd', card: 'Karta' };

interface WalletRow {
  id: string;
  name: string;
  kind: WalletKind;
  currency: Currency;
  opening_minor: number;
  balance_minor: number;
  has_entries: number;
}

const toWallet = (row: WalletRow): WalletWithBalance => ({
  id: row.id,
  name: row.name,
  kind: row.kind,
  currency: row.currency,
  openingMinor: row.opening_minor,
  balanceMinor: row.balance_minor,
  hasEntries: row.has_entries > 0,
});

export async function listWallets(db: Db): Promise<WalletWithBalance[]> {
  const rows = await db.all<WalletRow>(`
    SELECT w.*, w.opening_minor + COALESCE((SELECT SUM(m.delta_minor) FROM wallet_moves m WHERE m.wallet_id = w.id), 0) AS balance_minor,
      EXISTS (SELECT 1 FROM wallet_moves m WHERE m.wallet_id = w.id) AS has_entries
    FROM wallets w WHERE w.deleted_at IS NULL ORDER BY w.position, w.created_at`);
  return rows.map(toWallet);
}

async function insertWallet(db: Db, wallet: Omit<Wallet, 'id'>, position: number): Promise<void> {
  const now = nowStamp();
  await db.run(
    'INSERT INTO wallets (id, name, kind, currency, opening_minor, position, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)',
    [newId(), wallet.name, wallet.kind, wallet.currency, wallet.openingMinor, position, now, now],
  );
}

export async function ensureFirstWallets(db: Db): Promise<void> {
  const row = await db.first<{ total: number }>('SELECT COUNT(*) AS total FROM wallets');
  if (row && row.total > 0) return;
  await write(db, async () => {
    await insertWallet(db, { name: 'Naqd', kind: 'cash', currency: 'UZS', openingMinor: 0 }, 0);
    await insertWallet(db, { name: 'Karta', kind: 'card', currency: 'UZS', openingMinor: 0 }, 1);
  });
}

export interface WalletDraft {
  id: string | null;
  name: string;
  kind: WalletKind;
  currency: Currency;
  /** Hozir hamyonda bor pul. Boshlang'ich qoldiq shundan teskari hisoblanadi. */
  balanceMinor: number;
}

export async function saveWallet(db: Db, draft: WalletDraft): Promise<void> {
  const name = draft.name.trim();
  if (!name) throw new UserError('Hamyonga nom bering.');
  const wallets = await listWallets(db);
  if (wallets.some((wallet) => wallet.id !== draft.id && wallet.name.toLowerCase() === name.toLowerCase())) {
    throw new UserError('Bunday nomli hamyon bor.');
  }
  if (draft.id === null) {
    await write(db, () =>
      insertWallet(db, { name, kind: draft.kind, currency: draft.currency, openingMinor: draft.balanceMinor }, wallets.length),
    );
    return;
  }
  const current = wallets.find((wallet) => wallet.id === draft.id);
  if (!current) throw new UserError('Hamyon topilmadi.');
  if (current.hasEntries && current.currency !== draft.currency) throw new UserError('Yozuvi bor hamyonning valyutasi oʻzgarmaydi.');
  const opening = current.openingMinor + (draft.balanceMinor - current.balanceMinor);
  await write(db, async () => {
    await db.run('UPDATE wallets SET name = ?, kind = ?, currency = ?, opening_minor = ?, updated_at = ? WHERE id = ?', [
      name, draft.kind, draft.currency, opening, nowStamp(), current.id,
    ]);
    await logEdit(db, `${current.name} hamyoni`, [
      ['Nomi', current.name, name],
      ['Turi', KIND[current.kind], KIND[draft.kind]],
      ['Valyuta', currencyLabel(current.currency), currencyLabel(draft.currency)],
      ['Qoldiq', formatMoney(current.balanceMinor, current.currency), formatMoney(draft.balanceMinor, draft.currency)],
    ]);
  });
}

export async function deleteWallet(db: Db, id: string): Promise<void> {
  const wallets = await listWallets(db);
  const wallet = wallets.find((item) => item.id === id);
  if (!wallet) throw new UserError('Hamyon topilmadi.');
  if (wallet.hasEntries) throw new UserError('Bu hamyonda yozuvlar bor. Avval ularni oʻchiring yoki boshqa hamyonga oʻtkazing.');
  if (wallets.length === 1) throw new UserError('Kamida bitta hamyon qolishi kerak.');
  const now = nowStamp();
  await write(db, async () => {
    await logDelete(db, `${wallet.name} hamyoni`, [['Turi', KIND[wallet.kind]], ['Qoldiq', formatMoney(wallet.balanceMinor, wallet.currency)]]);
    await db.run('UPDATE wallets SET deleted_at = ?, updated_at = ? WHERE id = ?', [now, now, id]);
  });
}
