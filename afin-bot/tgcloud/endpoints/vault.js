import { db, EndpointError } from 'sdk';
import { sql } from 'sdk/db';

/**
 * input: { keyId? } Kalit belgisini ro'yxatga oladi. Birinchisi qoladi: ikki qurilma bir vaqtda kalit yaratsa, bittasi yutadi.
 * Qaytaradi: ro'yxatdagi belgi va hali ko'chirilmagan ochiq yozuvlar soni.
 */
export default async function ({ keyId = null }, ctx) {
  const userId = ctx.initData.user.id;
  if (keyId !== null) {
    if (typeof keyId !== 'string' || !/^[0-9a-f]{32}$/.test(keyId)) throw new EndpointError('Kalit belgisi notoʻgʻri', { code: 'BAD_INPUT' });
    await db.run(sql`INSERT OR IGNORE INTO vaults (user_id, key_id) VALUES (${userId}, ${keyId})`);
  }
  const vault = await db.get(sql`SELECT key_id FROM vaults WHERE user_id = ${userId}`);
  const legacy = await db.get(sql`SELECT count(*) AS n FROM rows WHERE user_id = ${userId}`);
  return { keyId: vault?.key_id ?? null, legacy: legacy?.n ?? 0 };
}
