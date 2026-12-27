import { db, EndpointError } from 'sdk';
import { sql } from 'sdk/db';

/**
 * input: { keyId? } Kalit belgisini ro'yxatga oladi. Birinchisi qoladi: ikki qurilma bir vaqtda kalit yaratsa, bittasi yutadi.
 * Qaytaradi: ro'yxatdagi belgi. null: hali kalit yo'q yoki odam serverdagi yozuvlarini o'chirgan.
 */
export default async function ({ keyId = null }, ctx) {
  const userId = ctx.initData.user.id;
  // O'chirish (erase.js) yarmida uzilgan bo'lsa, qoldig'i shu yerda tozalanadi: kalitsiz yozuv hech kimga kerak emas
  await db.run(sql`DELETE FROM box WHERE user_id = ${userId} AND NOT EXISTS (SELECT 1 FROM vaults WHERE user_id = ${userId})`);
  if (keyId !== null) {
    if (typeof keyId !== 'string' || !/^[0-9a-f]{32}$/.test(keyId)) throw new EndpointError('Kalit belgisi notoʻgʻri', { code: 'BAD_INPUT' });
    await db.run(sql`INSERT OR IGNORE INTO vaults (user_id, key_id) VALUES (${userId}, ${keyId})`);
  }
  const vault = await db.get(sql`SELECT key_id FROM vaults WHERE user_id = ${userId}`);
  return { keyId: vault?.key_id ?? null };
}
