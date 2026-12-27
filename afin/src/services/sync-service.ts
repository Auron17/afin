import { write } from '@/db/changes';
import type { Db, SqlValue } from '@/db/driver';
import { nowStamp } from '@/db/ids';

const TABLES = ['wallets', 'categories', 'people', 'debts', 'loans', 'entries', 'loan_payments', 'findings', 'changes'] as const;
type Table = (typeof TABLES)[number];
const PUSH_SIZE = 200;
const CURSOR = 'sync_cursor';
const OWNER = 'sync_user';
const KEY = 'sync_key';
const LEGACY = 'sync_legacy';

type RowData = Record<string, SqlValue>;

export interface PushedRow {
  tbl: string;
  id: string;
  updatedAt: string;
  data: RowData;
}

export interface SyncReply {
  cursor: number;
  more: boolean;
  rows: { tbl: string; id: string; data: RowData }[];
}

export type SyncCall = (input: { cursor: number; push: PushedRow[] }) => Promise<SyncReply>;

const isTable = (name: string): name is Table => (TABLES as readonly string[]).includes(name);

async function readSetting(db: Db, key: string): Promise<string | null> {
  return (await db.first<{ value: string }>('SELECT value FROM settings WHERE key = ?', [key]))?.value ?? null;
}

const saveSetting = (db: Db, key: string, value: string): Promise<void> =>
  db.run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', [key, value]);

/** Bu telefondagi yozuvlar qaysi Telegram hisobiga tegishli */
export const syncOwner = (db: Db): Promise<string | null> => readSetting(db, OWNER);
export const setSyncOwner = (db: Db, userId: number): Promise<void> => saveSetting(db, OWNER, String(userId));

async function unsent(db: Db): Promise<PushedRow[]> {
  const found: PushedRow[] = [];
  for (const tbl of TABLES) {
    if (found.length >= PUSH_SIZE) break;
    const rows = await db.all<RowData>(
      `SELECT t.* FROM ${tbl} t LEFT JOIN synced s ON s.tbl = '${tbl}' AND s.id = t.id
       WHERE s.updated_at IS NULL OR s.updated_at <> t.updated_at LIMIT ${PUSH_SIZE - found.length}`,
    );
    found.push(...rows.map((data) => ({ tbl, id: String(data.id), updatedAt: String(data.updated_at), data })));
  }
  return found;
}

const markSynced = (db: Db, tbl: string, id: string, updatedAt: string): Promise<void> =>
  db.run('INSERT INTO synced (tbl, id, updated_at) VALUES (?, ?, ?) ON CONFLICT (tbl, id) DO UPDATE SET updated_at = excluded.updated_at', [tbl, id, updatedAt]);

/**
 * Har yangi o'rnatishda "Naqd" va "Karta" hamyoni ochiladi. Hali yuborilmagan hamyon serverdagi bilan bir xil bo'lsa,
 * ikkitasi bitta bo'ladi, yozuvlari ko'chadi.
 */
async function mergeSameWallet(db: Db, remote: RowData): Promise<void> {
  if (remote.deleted_at !== null) return;
  const local = await db.first<{ id: string; opening_minor: number }>(
    `SELECT id, opening_minor FROM wallets WHERE lower(name) = lower(?) AND kind = ? AND currency = ? AND id <> ? AND deleted_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM synced s WHERE s.tbl = 'wallets' AND s.id = wallets.id)`,
    [remote.name ?? '', remote.kind ?? '', remote.currency ?? '', remote.id ?? ''],
  );
  if (!local) return;
  const now = nowStamp();
  const id = remote.id ?? '';
  await db.run('UPDATE entries SET wallet_id = ?, updated_at = ? WHERE wallet_id = ?', [id, now, local.id]);
  await db.run('UPDATE entries SET to_wallet_id = ?, updated_at = ? WHERE to_wallet_id = ?', [id, now, local.id]);
  if (remote.opening_minor === 0 && local.opening_minor !== 0) {
    await db.run('UPDATE wallets SET opening_minor = ?, updated_at = ? WHERE id = ?', [local.opening_minor, now, id]);
  }
  await db.run('DELETE FROM wallets WHERE id = ?', [local.id]);
}

/** Serverdan kelgan yozuvlarni qo'yadi. Shu telefonda keyinroq o'zgartirilgani saqlanib qoladi va o'zi yuboriladi. */
async function applyRows(db: Db, rows: SyncReply['rows']): Promise<void> {
  const columns = new Map<Table, string[]>();
  for (const { tbl, id, data } of rows) {
    if (!isTable(tbl) || typeof data.updated_at !== 'string') continue;
    const local = await db.first<{ updated_at: string }>(`SELECT updated_at FROM ${tbl} WHERE id = ?`, [id]);
    // Teng bo'lsa ham qo'yiladi: serverdagi nusxada shu versiyada endi qo'shilgan ustunlar bo'lishi mumkin
    if (!local || local.updated_at <= data.updated_at) {
      let known = columns.get(tbl);
      if (!known) {
        known = (await db.all<{ name: string }>(`PRAGMA table_info(${tbl})`)).map((column) => column.name);
        columns.set(tbl, known);
      }
      // Yangiroq versiyadagi notanish ustunlar tashlab ketiladi
      const names = known.filter((name) => data[name] !== undefined);
      await db.run(
        `INSERT INTO ${tbl} (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})
         ON CONFLICT (id) DO UPDATE SET ${names.map((name) => `${name} = excluded.${name}`).join(', ')}`,
        names.map((name) => data[name] ?? null),
      );
      if (tbl === 'wallets' && !local) await mergeSameWallet(db, data);
    }
    await markSynced(db, tbl, id, data.updated_at);
  }
}

async function forgetSent(db: Db): Promise<void> {
  await db.run('DELETE FROM synced');
  await db.run('DELETE FROM settings WHERE key = ?', [CURSOR]);
}

/** Kalit birinchi marta ishlatilsa, serverda shu kalit bilan hali hech narsa yo'q: hamma yozuv qaytadan yuboriladi. */
export async function adoptSyncKey(db: Db, keyId: string): Promise<void> {
  if ((await readSetting(db, KEY)) === keyId) return;
  await db.transaction(async () => {
    await forgetSent(db);
    await saveSetting(db, KEY, keyId);
  });
}

/**
 * Ochiq yozuvlarni ko'chirish holati. taken: olingan, hali hammasi shifrlab yuborilmagan. done: tugagan, shundan keyin
 * bu qurilma serverdan shifrlanmagan yozuv qabul qilmaydi.
 */
export async function legacyState(db: Db, keyId: string): Promise<'taken' | 'done' | null> {
  const saved = await readSetting(db, LEGACY);
  return saved === `taken:${keyId}` ? 'taken' : saved === `done:${keyId}` ? 'done' : null;
}
export const finishLegacy = (db: Db, keyId: string): Promise<void> => saveSetting(db, LEGACY, `done:${keyId}`);

/** Shifrlashdan oldingi ochiq yozuvlarni oladi. Keyingi syncNow ularni ham shifrlab yuboradi. */
export async function takeLegacy(db: Db, keyId: string, page: (cursor: number) => Promise<SyncReply>): Promise<void> {
  const rows: SyncReply['rows'] = [];
  for (let next = await page(0); ; next = await page(next.cursor)) {
    rows.push(...next.rows);
    if (!next.more) break;
  }
  await write(db, async () => {
    await applyRows(db, rows);
    await forgetSent(db);
    await saveSetting(db, LEGACY, `taken:${keyId}`);
  });
}

/** Avval serverdagi yangiliklar olinadi, keyin shu telefondagilar yuboriladi. */
export async function syncNow(db: Db, call: SyncCall): Promise<void> {
  let cursor = Number((await readSetting(db, CURSOR)) ?? 0);
  const receive = async (reply: SyncReply, sent: readonly PushedRow[]): Promise<void> => {
    cursor = reply.cursor;
    const work = async (): Promise<void> => {
      for (const row of sent) await markSynced(db, row.tbl, row.id, row.updatedAt);
      await applyRows(db, reply.rows);
      await saveSetting(db, CURSOR, String(cursor));
    };
    // Faqat o'zimiz yuborgan yozuv qaytgan bo'lsa, ekranlar bekorga yangilanmaydi
    const own = new Map(sent.map((row) => [`${row.tbl}/${row.id}`, row.updatedAt]));
    const news = reply.rows.some((row) => own.get(`${row.tbl}/${row.id}`) !== row.data.updated_at);
    await (news ? write(db, work) : db.transaction(work));
  };

  // Sahifalar bitta to'plam bo'lib qo'yiladi: qarz odamidan oldin kelib qolmasin
  const pulled: SyncReply = { cursor, more: true, rows: [] };
  while (pulled.more) {
    const reply = await call({ cursor: pulled.cursor, push: [] });
    pulled.rows.push(...reply.rows);
    pulled.cursor = reply.cursor;
    pulled.more = reply.more;
  }
  if (pulled.rows.length > 0) await receive(pulled, []);

  for (let push = await unsent(db); push.length > 0; push = await unsent(db)) await receive(await call({ cursor, push }), push);
}
