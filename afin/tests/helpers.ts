import initSqlJs from 'sql.js/dist/sql-asm.js';
import type { Db } from '@/db/driver';
import { migrate } from '@/db/schema';
import { createSqlJsDb } from '@/db/sqljs-driver';
import { ensureFirstWallets, listWallets, saveWallet } from '@/services/wallet-service';

export const S = (som: number): number => som * 100;

export async function freshDb(): Promise<Db> {
  const SQL = await initSqlJs();
  const db = createSqlJsDb(new SQL.Database());
  await migrate(db);
  await ensureFirstWallets(db);
  return db;
}

export async function setBalances(db: Db, cash: number, card: number): Promise<{ cash: string; card: string }> {
  const [a, b] = await listWallets(db);
  if (!a || !b) throw new Error('hamyon yoʻq');
  await saveWallet(db, { id: a.id, name: a.name, kind: a.kind, currency: a.currency, balanceMinor: S(cash) });
  await saveWallet(db, { id: b.id, name: b.name, kind: b.kind, currency: b.currency, balanceMinor: S(card) });
  return { cash: a.id, card: b.id };
}
