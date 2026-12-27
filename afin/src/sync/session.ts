import { randomUUID } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { readSession, WrongKey, type Session } from './telegram';

const KEY = 'afin-telegram';
const CIPHER_KEY = 'afin-kalit';
const PRIVATE = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

/** Telefon ilovasi: belgi va shifr kaliti Mini App'dan bir marta olinadi va Keychain'da turadi. Kalitsiz (eski) ulanish qayta ulanadi. */
export async function loadSession(): Promise<Session | null> {
  const [saved, key] = [await SecureStore.getItemAsync(KEY), await SecureStore.getItemAsync(CIPHER_KEY)];
  return saved && key ? readSession(saved) : null;
}

export async function loadKey(_session: Session): Promise<string> {
  const key = await SecureStore.getItemAsync(CIPHER_KEY);
  if (!key) throw new WrongKey();
  return key;
}

export async function saveSession(session: Session, key: string): Promise<void> {
  await SecureStore.setItemAsync(CIPHER_KEY, key, PRIVATE);
  await SecureStore.setItemAsync(KEY, session.initData, PRIVATE);
}

export async function clearSession(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY);
  await SecureStore.deleteItemAsync(CIPHER_KEY);
}

const NONCE = 'afin-ulash';

/** Ulash so'rovi raqami. Telegram ochiq turganda iOS Afin'ni yopib qo'yishi mumkin, shuning uchun saqlanadi. */
export async function newLinkNonce(): Promise<string> {
  const nonce = randomUUID().replace(/-/g, '');
  await SecureStore.setItemAsync(NONCE, nonce);
  return nonce;
}

/** Raqam bir marta ishlaydi. */
export async function spendLinkNonce(nonce: string): Promise<boolean> {
  if ((await SecureStore.getItemAsync(NONCE)) !== nonce) return false;
  await SecureStore.deleteItemAsync(NONCE);
  return true;
}

export const isMiniApp = false;
