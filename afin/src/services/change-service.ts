import { DEVICE } from '@/db/device';
import type { Db } from '@/db/driver';
import { newId, nowStamp } from '@/db/ids';
import { monthName, partsOf } from '@/domain/dates';

export interface ChangeLine {
  label: string;
  before: string;
  /** O'chirilgan yozuvda bo'sh */
  after: string;
}

export interface Change {
  id: string;
  action: 'edit' | 'delete';
  title: string;
  lines: ChangeLine[];
  /** Qayerda o'zgartirilgan: telefon yoki Telegram */
  device: string;
  at: string;
}

interface ChangeRow {
  id: string;
  action: Change['action'];
  title: string;
  lines: string;
  device: string;
  created_at: string;
}

export const fullDate = (iso: string): string => `${partsOf(iso).day}-${monthName(iso)}, ${partsOf(iso).year}`;

/**
 * O'zgarishni o'sha paytdagi matni bilan yozib qo'yadi: keyin hamyon yoki toifa nomi almashsa ham tarix o'zgarmaydi.
 * Yozuvni o'zgartirgan tranzaksiyaning ichida chaqiriladi. Tarixni o'chiradigan yo'l ataylab yo'q.
 */
async function log(db: Db, action: Change['action'], title: string, lines: readonly ChangeLine[]): Promise<void> {
  const now = nowStamp();
  await db.run('INSERT INTO changes (id, action, title, lines, device, created_at, updated_at) VALUES (?,?,?,?,?,?,?)', [
    newId(), action, title, JSON.stringify(lines), DEVICE, now, now,
  ]);
}

export const logDelete = (db: Db, title: string, details: readonly [label: string, value: string | null][] = []): Promise<void> =>
  log(db, 'delete', title, details.flatMap(([label, value]) => (value ? [{ label, before: value, after: '' }] : [])));

/** Hech narsa o'zgarmagan bo'lsa, yozilmaydi. */
export async function logEdit(db: Db, title: string, fields: readonly [label: string, before: string | null, after: string | null][]): Promise<void> {
  const lines = fields.filter(([, before, after]) => before !== after).map(([label, before, after]) => ({ label, before: before || 'Yoʻq', after: after || 'Yoʻq' }));
  if (lines.length > 0) await log(db, 'edit', title, lines);
}

export async function listChanges(db: Db): Promise<Change[]> {
  const rows = await db.all<ChangeRow>('SELECT * FROM changes ORDER BY created_at DESC, rowid DESC LIMIT 500');
  return rows.map((row) => ({ id: row.id, action: row.action, title: row.title, lines: JSON.parse(row.lines) as ChangeLine[], device: row.device, at: row.created_at }));
}
