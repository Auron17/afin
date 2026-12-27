import { db, EndpointError } from 'sdk';
import { sql } from 'sdk/db';

const PAGE = 300;

/**
 * Shifrlashdan oldingi ochiq yozuvlar. input: { cursor } sahifani beradi, { purge: true } hammasini o'chiradi.
 * O'chirish faqat qurilma ularni shifrlab box'ga yuborib bo'lgach so'raladi.
 */
export default async function ({ cursor = 0, purge = false }, ctx) {
  const userId = ctx.initData.user.id;
  if (purge === true) {
    const vault = await db.get(sql`SELECT key_id FROM vaults WHERE user_id = ${userId}`);
    if (!vault) throw new EndpointError('Kalit yoʻq', { code: 'WRONG_KEY' });
    await db.run(sql`DELETE FROM rows WHERE user_id = ${userId}`);
    return { cursor: 0, more: false, rows: [] };
  }
  if (!Number.isSafeInteger(cursor) || cursor < 0) throw new EndpointError('Kursor notoʻgʻri', { code: 'BAD_INPUT' });
  const page = await db.all(sql`
    SELECT tbl, id, data, seq FROM rows WHERE user_id = ${userId} AND seq > ${cursor} ORDER BY seq LIMIT ${PAGE}`);
  return {
    cursor: page.length > 0 ? page[page.length - 1].seq : cursor,
    more: page.length === PAGE,
    rows: page.map((row) => ({ tbl: row.tbl, id: row.id, data: JSON.parse(row.data) })),
  };
}
