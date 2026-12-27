import { write } from '@/db/changes';
import type { Db } from '@/db/driver';

const HIDE_AMOUNTS = 'hide_amounts';

export async function getHideAmounts(db: Db): Promise<boolean> {
  const row = await db.first<{ value: string }>('SELECT value FROM settings WHERE key = ?', [HIDE_AMOUNTS]);
  return row?.value === '1';
}

export const setHideAmounts = (db: Db, hidden: boolean): Promise<void> =>
  write(db, () => db.run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', [HIDE_AMOUNTS, hidden ? '1' : '0']));
