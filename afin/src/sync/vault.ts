import type { Db } from '@/db/driver';
import { adoptSyncKey, stopSync, syncKey, syncNow, syncStopped, type SyncCall } from '@/services/sync-service';
import { createCipher, type Cipher, type SealedRow } from './cipher';
import { post, WrongKey, type Session } from './telegram';

/** Odam serverdagi yozuvlarini o'chirgan (shu yoki boshqa qurilmada). O'zi qayta yoqmaguncha hech narsa yuborilmaydi. */
export class Erased extends Error {}

/** Serverda ro'yxatga olingan kalitning belgisi. keyId berilsa va server hali kalit bilmasa, shu kalit ro'yxatga olinadi. */
export const askVault = async (session: Session, keyId?: string): Promise<string | null> =>
  (await post<{ keyId: string | null }>(session, 'vault', keyId ? { keyId } : {})).keyId;

const sealedCall = (session: Session, cipher: Cipher): SyncCall => async ({ cursor, push }) => {
  const reply = await post<{ cursor: number; more: boolean; rows: SealedRow[] }>(session, 'box', {
    keyId: cipher.keyId, cursor, push: await Promise.all(push.map(cipher.seal)),
  });
  // Kalit serverda tekshirilgan, shuning uchun ochilmagan yozuv buzilgan yozuv: u tashlab ketiladi
  const rows = await Promise.all(reply.rows.map(cipher.open));
  return { cursor: reply.cursor, more: reply.more, rows: rows.filter((row) => row !== null) };
};

/** Shu ochilishda tekshirib bo'lingan kalit: har 20 soniyada serverdan qayta so'ralmaydi */
let ready: { initData: string; key: string; cipher: Cipher } | null = null;

/** Yozuvlar qurilmada shifrlanib yuboriladi va qurilmada ochiladi. Kalit serverga hech qachon ketmaydi. */
export async function syncAll(db: Db, session: Session, key: string): Promise<void> {
  if (ready?.initData === session.initData && ready.key === key) return syncNow(db, sealedCall(session, ready.cipher));
  const cipher = await createCipher(key);
  // Kalitni faqat Mini App ro'yxatga oladi (findKey). Bu yerda olinsa, o'chirilgan yozuvlar eski kalit bilan qaytib kelardi
  if ((await askVault(session)) !== cipher.keyId) throw new WrongKey();
  await adoptSyncKey(db, cipher.keyId);
  await syncNow(db, sealedCall(session, cipher));
  ready = { initData: session.initData, key, cipher };
  return undefined;
}

async function refuseErased(db: Db, session: Session): Promise<void> {
  if (await syncStopped(db)) throw new Erased();
  // Bu qurilma oldin tenglashgan, server esa kalitni bilmaydi: demak boshqa qurilmada o'chirilgan
  if ((await syncKey(db)) === null || (await askVault(session)) !== null) return;
  ready = null;
  await stopSync(db);
  throw new Erased();
}

/** Ulangan qurilmaning odatdagi tenglashtirishi */
export async function syncDevice(db: Db, session: Session, loadKey: (session: Session) => Promise<string>): Promise<void> {
  // loadKey'dan oldin: Mini App kalit topmasa, yangisini ro'yxatga olib qo'yadi
  if (ready?.initData !== session.initData || (await syncStopped(db))) await refuseErased(db, session);
  try {
    await syncAll(db, session, await loadKey(session));
  } catch (error) {
    if (error instanceof WrongKey) await refuseErased(db, session);
    throw error;
  }
}

/** Serverdagi hamma yozuvni butunlay o'chiradi. Shu qurilmadagilari qoladi. */
export async function eraseServer(db: Db, session: Session): Promise<void> {
  await post(session, 'erase', {});
  ready = null;
  await stopSync(db);
}
