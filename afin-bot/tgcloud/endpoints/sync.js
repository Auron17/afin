import { db, EndpointError } from 'sdk';
import { sql } from 'sdk/db';

const TABLES = new Set(['wallets', 'categories', 'people', 'debts', 'loans', 'entries', 'loan_payments', 'findings', 'changes']);
const MAX_PUSH = 200;
const PAGE = 300;
const MAX_ROW = 8000;
const STAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

const bad = (description) => { throw new EndpointError(description, { code: 'BAD_INPUT' }); };

function checkRow(row) {
  if (!row || typeof row !== 'object' || !TABLES.has(row.tbl)) bad('Jadval notoʻgʻri');
  if (typeof row.id !== 'string' || !row.id || row.id.length > 100) bad('ID notoʻgʻri');
  if (typeof row.updatedAt !== 'string' || !STAMP.test(row.updatedAt)) bad('Vaqt notoʻgʻri');
  if (!row.data || typeof row.data !== 'object' || Array.isArray(row.data)) bad('Yozuv notoʻgʻri');
  const data = JSON.stringify(row.data);
  if (data.length > MAX_ROW) bad('Yozuv juda katta');
  return { tbl: row.tbl, id: row.id, updatedAt: row.updatedAt, data };
}

/**
 * Shifrlashdan oldingi versiyalar uchun. Yangisi: box.js.
 * input: { cursor, push: [{ tbl, id, updatedAt, data }] }
 * Bir yozuv ikki joyda o'zgargan bo'lsa, updatedAt kattasi qoladi. Egasi faqat tekshirilgan initData'dan olinadi.
 */
export default async function ({ cursor = 0, push = [] }, ctx) {
  const userId = ctx.initData.user.id;
  // Shifrlashga o'tgan odamning eski versiyadagi ilovasi: yozuvi o'zida turadi va yangilangach shifrlab yuboriladi
  if (await db.get(sql`SELECT 1 AS found FROM vaults WHERE user_id = ${userId}`)) throw new EndpointError('Ilovani yangilang', { code: 'UPGRADE' });
  if (!Number.isSafeInteger(cursor) || cursor < 0) bad('Kursor notoʻgʻri');
  if (!Array.isArray(push) || push.length > MAX_PUSH) bad('Yozuvlar juda koʻp');

  let refused = [];
  if (push.length > 0) {
    const batch = JSON.stringify(push.map(checkRow));
    // Bitta buyruq: seq yozuv bilan birga beriladi, shuning uchun parallel so'rovda hech qaysi qurilma yozuvni o'tkazib yubormaydi.
    await db.run(sql`
      INSERT INTO rows (user_id, tbl, id, updated_at, data, seq)
      SELECT ${userId}, j.value ->> 'tbl', j.value ->> 'id', j.value ->> 'updatedAt', j.value ->> 'data',
        (SELECT COALESCE(MAX(seq), 0) FROM rows WHERE user_id = ${userId}) + j.key + 1
      FROM json_each(${batch}) AS j WHERE true
      ON CONFLICT (user_id, tbl, id) DO UPDATE SET updated_at = excluded.updated_at, data = excluded.data, seq = excluded.seq
      WHERE excluded.updated_at > rows.updated_at`);
    // Serverdagisi yangiroq bo'lgan yozuvlar qaytariladi: qurilma ularni avval ko'rgan bo'lishi mumkin.
    refused = await db.all(sql`
      SELECT r.tbl, r.id, r.data FROM json_each(${batch}) AS j
      JOIN rows AS r ON r.user_id = ${userId} AND r.tbl = j.value ->> 'tbl' AND r.id = j.value ->> 'id'
      WHERE r.updated_at > j.value ->> 'updatedAt'`);
  }
  const page = await db.all(sql`
    SELECT tbl, id, data, seq FROM rows WHERE user_id = ${userId} AND seq > ${cursor} ORDER BY seq LIMIT ${PAGE}`);
  return {
    cursor: page.length > 0 ? page[page.length - 1].seq : cursor,
    more: page.length === PAGE,
    rows: [...refused, ...page].map((row) => ({ tbl: row.tbl, id: row.id, data: JSON.parse(row.data) })),
  };
}
