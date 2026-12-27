import { isKey, keyIdOf, newKey } from './cipher';
import { readSession, WrongKey, type Session } from './telegram';
import { askVault } from './vault';

interface CloudStorage {
  setItem: (key: string, value: string, done: (error: unknown, saved?: boolean) => void) => void;
  getItem: (key: string, done: (error: unknown, value?: string) => void) => void;
}

declare global {
  interface Window {
    /** Faqat Mini App sahifasida bor, brauzerdagi sinovda yo'q */
    Telegram?: { WebApp: { initData: string; initDataUnsafe?: { start_param?: string }; CloudStorage: CloudStorage; openLink: (url: string, options?: { try_browser?: string }) => void; ready: () => void; expand: () => void; disableVerticalSwipes?: () => void; setHeaderColor?: (color: string) => void; setBackgroundColor?: (color: string) => void } };
  }
}

export const isMiniApp = typeof window !== 'undefined' && window.Telegram !== undefined;

/** Mini App: belgini har ochilishda Telegram'ning o'zi beradi, saqlash kerak emas. */
export const loadSession = async (): Promise<Session | null> => readSession(window.Telegram?.WebApp.initData ?? '');
export const saveSession = async (_session: Session, _key: string): Promise<void> => undefined;
export const newLinkNonce = async (): Promise<string> => '';
export const pendingLinkNonce = async (): Promise<string | null> => null;
export const forgetLinkNonce = async (): Promise<void> => undefined;

const CLOUD_KEY = 'afin_key';
const CLOUD_TIMEOUT_MS = 10_000;

/**
 * Telegram har bir odamga har bir bot uchun shaxsiy bulut xotira beradi. Uni faqat o'sha odam ochgan Mini App o'qiydi,
 * bot va uning serveri o'qiy olmaydi. Shuning uchun kalit shu yerda turadi.
 */
const cloud = <T>(ask: (storage: CloudStorage, done: (error: unknown, value?: T) => void) => void): Promise<T | undefined> =>
  new Promise((resolve, reject) => {
    const storage = window.Telegram?.WebApp.CloudStorage;
    if (!storage) {
      reject(new Error('CloudStorage yoʻq'));
      return;
    }
    const timer = setTimeout(() => reject(new Error('CloudStorage javob bermadi')), CLOUD_TIMEOUT_MS);
    ask(storage, (error, value) => {
      clearTimeout(timer);
      if (error) reject(new Error(String(error)));
      else resolve(value);
    });
  });

const readCloudKey = async (): Promise<string | null> => {
  const saved = await cloud<string>((storage, done) => storage.getItem(CLOUD_KEY, done));
  return saved && isKey(saved) ? saved : null;
};
const saveCloudKey = (key: string): Promise<unknown> => cloud<boolean>((storage, done) => storage.setItem(CLOUD_KEY, key, done));

/** Boshqa qurilma hozirgina kalit yaratgan bo'lsa, u bulutga yetib kelguncha kutadi. */
async function waitForKey(keyId: string): Promise<string> {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const saved = await readCloudKey();
    if (saved && (await keyIdOf(saved)) === keyId) return saved;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new WrongKey();
}

export async function findKey(session: Session): Promise<string> {
  const saved = await readCloudKey();
  const known = await askVault(session);
  // Yangi kalit faqat server hali hech qanday kalit bilmasa yaratiladi: aks holda eski yozuvlar ochilmay qoladi
  if (known) return saved && (await keyIdOf(saved)) === known ? saved : waitForKey(known);
  // Bulutda qolgan eski kalit qayta ishlatilmaydi: o'chirilgandan keyin boshqa qurilmalar eski holatini yangisi deb o'ylab qolardi
  const key = await newKey();
  await saveCloudKey(key);
  const keyId = await keyIdOf(key);
  const registered = await askVault(session, keyId);
  if (registered !== keyId) return waitForKey(registered ?? '');
  // Bir vaqtda ikki qurilma yaratgan bo'lsa, bulutda ro'yxatdan o'tgani qolsin
  if ((await readCloudKey()) !== key) await saveCloudKey(key);
  return key;
}

let finding: Promise<string> | null = null;

export function loadKey(session: Session): Promise<string> {
  finding ??= findKey(session).catch((error: unknown) => {
    finding = null;
    throw error;
  });
  return finding;
}

export const clearSession = async (): Promise<void> => {
  finding = null;
};

/** Afin telefondan "ulash" deb ochgan bo'lsa, so'rov raqami */
export function askedNonce(): string | null {
  const asked = window.Telegram?.WebApp.initDataUnsafe?.start_param?.replace(/^ulash_/, '') ?? new URLSearchParams(window.location.search).get('ulash');
  return asked && /^[0-9a-f]{32}$/.test(asked) ? asked : null;
}
