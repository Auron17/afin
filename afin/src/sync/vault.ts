import type { Db } from '@/db/driver';
import { adoptSyncKey, finishLegacy, legacyState, syncNow, takeLegacy, type SyncCall, type SyncReply } from '@/services/sync-service';
import { createCipher, type Cipher, type SealedRow } from './cipher';
import { post, WrongKey, type Session } from './telegram';

export interface VaultState {
  /** Serverda birinchi ro'yxatga olingan kalitning belgisi */
  keyId: string | null;
  /** Hali shifrlanmagan eski yozuvlar soni */
  legacy: number;
}

/** keyId berilsa va server hali kalit bilmasa, shu kalit ro'yxatga olinadi. */
export const askVault = (session: Session, keyId?: string): Promise<VaultState> => post(session, 'vault', keyId ? { keyId } : {});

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
  const vault = await askVault(session, cipher.keyId);
  if (vault.keyId !== cipher.keyId) throw new WrongKey();
  await adoptSyncKey(db, cipher.keyId);
  const call = sealedCall(session, cipher);
  // Ochiq yozuv faqat bir marta va shifrlangan ombor hali bo'sh paytda olinadi: aks holda server istagan payt soxta yozuv
  // qo'shib yubora olardi. Ko'chirishni boshqa qurilma boshlagan bo'lsa, uni o'sha tugatadi.
  if (vault.legacy > 0 && (await legacyState(db, cipher.keyId)) === null && (await call({ cursor: 0, push: [] })).cursor === 0) {
    await takeLegacy(db, cipher.keyId, (cursor) => post<SyncReply>(session, 'legacy', { cursor }));
  }
  await syncNow(db, call);
  // Hammasi shifrlangan holda yetib borgach, ochiq nusxasi serverdan o'chiriladi
  if ((await legacyState(db, cipher.keyId)) === 'taken') await post(session, 'legacy', { purge: true });
  await finishLegacy(db, cipher.keyId);
  ready = { initData: session.initData, key, cipher };
  return undefined;
}
