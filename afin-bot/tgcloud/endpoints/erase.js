import { db } from 'sdk';
import { sql } from 'sdk/db';

/**
 * Odamning serverdagi hamma yozuvi va kalit belgisini butunlay o'chiradi. Egasi faqat tekshirilgan initData'dan olinadi.
 * Avval vault: shundan keyin yo'ldagi eski so'rov box'ga hech narsa qo'sha olmaydi.
 */
export default async function (_input, ctx) {
  const userId = ctx.initData.user.id;
  await db.run(sql`DELETE FROM vaults WHERE user_id = ${userId}`);
  await db.run(sql`DELETE FROM box WHERE user_id = ${userId}`);
  await db.run(sql`DELETE FROM rows WHERE user_id = ${userId}`);
  return { erased: true };
}
