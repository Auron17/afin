import { AESEncryptionKey, AESSealedData, aesDecryptAsync, aesEncryptAsync, CryptoDigestAlgorithm, digestStringAsync, getRandomBytesAsync } from 'expo-crypto';
import type { PushedRow, SyncReply } from '@/services/sync-service';

/** Serverda turadigan ko'rinish. Ochiq qoladigani faqat o'zgargan vaqti: qaysi nusxa yangiligini server shundan biladi. */
export interface SealedRow {
  id: string;
  updatedAt: string;
  data: string;
}

export interface Cipher {
  /** Kalitning belgisi. Undan kalitni ham, yozuvlarni ham tiklab bo'lmaydi */
  keyId: string;
  seal: (row: PushedRow) => Promise<SealedRow>;
  /** null: boshqa kalit bilan yopilgan yoki yo'lda o'zgartirilgan */
  open: (row: SealedRow) => Promise<SyncReply['rows'][number] | null>;
}

const hash = (text: string): Promise<string> => digestStringAsync(CryptoDigestAlgorithm.SHA256, text);

// AES moduli matnni base64 ko'rinishida oladi. Hermes'da TextDecoder yo'q, shuning uchun UTF-8 qo'lda.
const toBase64 = (text: string): string => btoa(encodeURIComponent(text).replace(/%([0-9A-F]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16))));
const fromBase64 = (base64: string): string => decodeURIComponent(Array.from(atob(base64), (char) => `%${char.charCodeAt(0).toString(16).padStart(2, '0')}`).join(''));

export const isKey = (key: string): boolean => /^[0-9a-f]{64}$/.test(key);

export const newKey = async (): Promise<string> => Array.from(await getRandomBytesAsync(32), (byte) => byte.toString(16).padStart(2, '0')).join('');

export const keyIdOf = async (key: string): Promise<string> => (await hash(`afin-kalit|${key}`)).slice(0, 32);

/**
 * Mini App'dan telefonga qaytadigan ulash kodi. Telefon bergan bir martalik raqam bilan yopiladi: afin:// manzilini
 * boshqa ilova o'ziga olgan bo'lsa ham, raqamni bilmagani uchun kalitni ocha olmaydi.
 */
const linkSecret = async (nonce: string): Promise<AESEncryptionKey> => AESEncryptionKey.import(await hash(`afin-ulash|${nonce}`), 'hex');
const LINK = toBase64('afin-ulash');

export const sealLink = async (nonce: string, code: string): Promise<string> =>
  (await aesEncryptAsync(toBase64(code), await linkSecret(nonce), { additionalData: LINK })).combined('base64');

/** null: havola boshqa so'rovga tegishli yoki soxta */
export async function openLink(nonce: string, sealed: string): Promise<string | null> {
  try {
    return fromBase64(await aesDecryptAsync(AESSealedData.fromCombined(sealed), await linkSecret(nonce), { output: 'base64', additionalData: LINK }));
  } catch {
    return null;
  }
}

/** AES-256-GCM. ID va vaqt shifrga bog'langan: server birovining yozuvini boshqasining o'rniga qo'ya olmaydi. */
export async function createCipher(key: string): Promise<Cipher> {
  const secret = await AESEncryptionKey.import(key, 'hex');
  const nameOf = (tbl: string, id: string): Promise<string> => hash(`afin-nom|${key}|${tbl}|${id}`);
  const bound = (id: string, updatedAt: string): string => toBase64(`${id}|${updatedAt}`);
  return {
    keyId: await keyIdOf(key),
    async seal({ tbl, id, updatedAt, data }) {
      const name = await nameOf(tbl, id);
      const sealed = await aesEncryptAsync(toBase64(JSON.stringify({ tbl, id, data })), secret, { additionalData: bound(name, updatedAt) });
      return { id: name, updatedAt, data: await sealed.combined('base64') };
    },
    async open({ id, updatedAt, data }) {
      try {
        const text = await aesDecryptAsync(AESSealedData.fromCombined(data), secret, { output: 'base64', additionalData: bound(id, updatedAt) });
        return JSON.parse(fromBase64(text)) as SyncReply['rows'][number];
      } catch {
        return null;
      }
    },
  };
}
