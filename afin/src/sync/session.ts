import { randomUUID } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { readSession, type Session } from './telegram';

const KEY = 'afin-telegram';

/** Telefon ilovasi: belgi Mini App'dan bir marta olinadi va Keychain'da turadi. */
export async function loadSession(): Promise<Session | null> {
  const saved = await SecureStore.getItemAsync(KEY);
  return saved ? readSession(saved) : null;
}

export const saveSession = (session: Session): Promise<void> =>
  SecureStore.setItemAsync(KEY, session.initData, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });

export const clearSession = (): Promise<void> => SecureStore.deleteItemAsync(KEY);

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
