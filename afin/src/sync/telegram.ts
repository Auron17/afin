import { isKey } from './cipher';

const SERVER_URL = 'https://app9219438898.tgcloud.ai';
const TIMEOUT_MS = 20_000;
const CODE_PREFIX = 'AFIN2.';

export interface TelegramUser {
  id: number;
  name: string;
  username: string | null;
  photoUrl: string | null;
}

export interface Session {
  /** Telegram imzolagan kirish belgisi. Parol kabi: faqat shu odamning yozuvlarini ochadi */
  initData: string;
  user: TelegramUser;
}

/** Belgi eskirgan yoki soxta: qayta ulash kerak */
export class SessionExpired extends Error {}
/** Yozuvlar boshqa kalit bilan yopilgan yoki kalit topilmadi */
export class WrongKey extends Error {}

function field(initData: string, name: string): string | null {
  for (const part of initData.split('&')) {
    const at = part.indexOf('=');
    if (at > 0 && part.slice(0, at) === name) return decodeURIComponent(part.slice(at + 1).replace(/\+/g, ' '));
  }
  return null;
}

export function readSession(initData: string): Session | null {
  try {
    const raw: unknown = JSON.parse(field(initData, 'user') ?? 'null');
    if (typeof raw !== 'object' || raw === null || !('id' in raw) || typeof raw.id !== 'number' || !field(initData, 'hash')) return null;
    const text = (key: string): string | null => {
      const value = (raw as Record<string, unknown>)[key];
      return typeof value === 'string' && value ? value : null;
    };
    const name = [text('first_name'), text('last_name')].filter(Boolean).join(' ') || 'Telegram';
    return { initData, user: { id: raw.id, name, username: text('username'), photoUrl: text('photo_url') } };
  } catch {
    return null;
  }
}

/** Ulash kodi: kirish belgisi va shifr kaliti. Faqat Mini App'dan telefonga o'tadi, serverga yuborilmaydi. */
export const linkCode = (session: Session, key: string): string => CODE_PREFIX + btoa(`${key}.${session.initData}`);

export function readLinkCode(code: string): { session: Session; key: string } | null {
  const clean = code.replace(/\s/g, '');
  if (!clean.startsWith(CODE_PREFIX)) return null;
  try {
    const text = atob(clean.slice(CODE_PREFIX.length));
    const key = text.slice(0, 64);
    const session = readSession(text.slice(65));
    return session && isKey(key) && text[64] === '.' ? { session, key } : null;
  } catch {
    return null;
  }
}

/**
 * Bosib ulash: Afin tasodifiy so'rov raqami bilan botni ochadi, Mini App kodni shu raqam bilan afin:// orqali qaytaradi.
 * Raqam mos kelmasa, havola rad etiladi: begona odam o'z kodini yuborib, yozuvlarni o'z hisobiga ulab ololmaydi.
 */
export const askLinkUrl = (nonce: string): string => `https://t.me/afinhamyonbot?start=ulash_${nonce}`;
export const returnUrl = (nonce: string, code: string): string =>
  `${SERVER_URL}/ulash#k=${nonce}&c=${encodeURIComponent(code)}`;

export function readReturnUrl(url: string): { nonce: string; code: string } | null {
  const query = /^afin:\/\/ulash\/?\?(.+)$/.exec(url)?.[1];
  if (!query) return null;
  try {
    const nonce = field(query, 'k');
    const code = field(query, 'c');
    return nonce && code ? { nonce, code } : null;
  } catch {
    return null;
  }
}

interface Answer<T> {
  ok: boolean;
  result?: T;
  error_type?: string;
  parameters?: { code?: string };
}

export async function post<T>(session: Session, endpoint: 'vault' | 'box' | 'legacy', input: object): Promise<T> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`${SERVER_URL}/api/${endpoint}`, {
      method: 'POST',
      headers: { Authorization: `TMA ${btoa(session.initData)}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      credentials: 'omit',
      signal: abort.signal,
    });
    if (response.status === 401) throw new SessionExpired();
    const answer = (await response.json()) as Answer<T>;
    if (answer.parameters?.code === 'WRONG_KEY') throw new WrongKey();
    if (!answer.ok || answer.result === undefined) throw new Error(answer.error_type ?? 'server');
    return answer.result;
  } finally {
    clearTimeout(timer);
  }
}
