import { db, EndpointError } from 'sdk';
import { sql } from 'sdk/db';

const MAX_PUSH = 200;
const PAGE = 300;
const MAX_DATA = 12000;
const STAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

const bad = (description) => { throw new EndpointError(description, { code: 'BAD_INPUT' }); };

function checkRow(row) {
  if (!row || typeof row !== 'object' || !/^[0-9a-f]{64}$/.test(row.id)) bad('ID notoʻgʻri');
  if (typeof row.updatedAt !== 'string' || !STAMP.test(row.updatedAt)) bad('Vaqt notoʻgʻri');
  if (typeof row.data !== 'string' || row.data.length > MAX_DATA || !/^[A-Za-z0-9+/]+=*$/.test(row.data)) bad('Yozuv notoʻgʻri');
  return { id: row.id, updatedAt: row.updatedAt, data: row.data };
}

/**
 * Shifrlangan yozuvlarni tenglashtirish. input: { keyId, cursor, push: [{ id, updatedAt, data }] }
 * Bir yozuv ikki joyda o'zgargan bo'lsa, updatedAt kattasi qoladi. Egasi faqat tekshirilgan initData'dan olinadi.
 */
export default async function ({ keyId, cursor = 0, push = [] }, ctx) {
  const userId = ctx.initData.user.id;
  if (!Number.isSafeInteger(cursor) || cursor < 0) bad('Kursor notoʻgʻri');
  if (!Array.isArray(push) || push.length > MAX_PUSH) bad('Yozuvlar juda koʻp');
  const vault = await db.get(sql`SELECT key_id FROM vaults WHERE user_id = ${userId}`);
  // Boshqa kalit bilan shifrlangan yozuvni hech kim ocha olmaydi, shuning uchun qabul qilinmaydi
  if (!vault || vault.key_id !== keyId) throw new EndpointError('Kalit mos emas', { code: 'WRONG_KEY' });

  let refused = [];
  if (push.length > 0) {
    const batch = JSON.stringify(push.map(checkRow));
    // Bitta buyruq: seq yozuv bilan birga beriladi, shuning uchun parallel so'rovda hech qaysi qurilma yozuvni o'tkazib yubormaydi.
    await db.run(sql`
      INSERT INTO box (user_id, id, updated_at, data, seq)
      SELECT ${userId}, j.value ->> 'id', j.value ->> 'updatedAt', j.value ->> 'data',
        (SELECT COALESCE(MAX(seq), 0) FROM box WHERE user_id = ${userId}) + j.key + 1
      FROM json_each(${batch}) AS j WHERE EXISTS (SELECT 1 FROM vaults WHERE user_id = ${userId} AND key_id = ${keyId})
      ON CONFLICT (user_id, id) DO UPDATE SET updated_at = excluded.updated_at, data = excluded.data, seq = excluded.seq
      WHERE excluded.updated_at > box.updated_at`);
    // Serverdagisi yangiroq bo'lgan yozuvlar qaytariladi: qurilma ularni avval ko'rgan bo'lishi mumkin.
    refused = await db.all(sql`
      SELECT b.id, b.updated_at, b.data FROM json_each(${batch}) AS j
      JOIN box AS b ON b.user_id = ${userId} AND b.id = j.value ->> 'id'
      WHERE b.updated_at > j.value ->> 'updatedAt'`);
  }
  const page = await db.all(sql`
    SELECT id, updated_at, data, seq FROM box WHERE user_id = ${userId} AND seq > ${cursor} ORDER BY seq LIMIT ${PAGE}`);
  return {
    cursor: page.length > 0 ? page[page.length - 1].seq : cursor,
    more: page.length === PAGE,
    rows: [...refused, ...page].map((row) => ({ id: row.id, updatedAt: row.updated_at, data: row.data })),
  };
}
