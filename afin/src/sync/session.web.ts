import { readSession, type Session } from './telegram';

declare global {
  interface Window {
    /** Faqat Mini App sahifasida bor, brauzerdagi sinovda yo'q */
    Telegram?: { WebApp: { initData: string; initDataUnsafe?: { start_param?: string }; openLink: (url: string, options?: { try_browser?: string }) => void; ready: () => void; expand: () => void; disableVerticalSwipes?: () => void; setHeaderColor?: (color: string) => void; setBackgroundColor?: (color: string) => void } };
  }
}

export const isMiniApp = typeof window !== 'undefined' && window.Telegram !== undefined;

/** Mini App: belgini har ochilishda Telegram'ning o'zi beradi, saqlash kerak emas. */
export const loadSession = async (): Promise<Session | null> => readSession(window.Telegram?.WebApp.initData ?? '');
export const saveSession = async (): Promise<void> => undefined;
export const clearSession = async (): Promise<void> => undefined;
export const newLinkNonce = async (): Promise<string> => '';
export const spendLinkNonce = async (_nonce: string): Promise<boolean> => false;

/** Afin telefondan "ulash" deb ochgan bo'lsa, so'rov raqami */
export function askedNonce(): string | null {
  const asked = window.Telegram?.WebApp.initDataUnsafe?.start_param?.replace(/^ulash_/, '') ?? new URLSearchParams(window.location.search).get('ulash');
  return asked && /^[0-9a-f]{32}$/.test(asked) ? asked : null;
}
