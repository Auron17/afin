import initSqlJs from 'sql.js/dist/sql-asm.js';
import type { Db } from './driver';
import { readSession } from '@/sync/telegram';
import { createSqlJsDb } from './sqljs-driver';

// Bitta telefonda ikki Telegram hisobi bo'lsa, yozuvlari aralashmasin
const owner = readSession(window.Telegram?.WebApp.initData ?? '')?.user.id;
const STORAGE_KEY = owner === undefined ? 'afin-sinov-baza' : `afin-${owner}`;

function readSaved(): Uint8Array | null {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return saved ? Uint8Array.from(window.atob(saved), (char) => char.charCodeAt(0)) : null;
  } catch {
    return null;
  }
}

function save(bytes: Uint8Array): void {
  try {
    let text = '';
    for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
    window.localStorage.setItem(STORAGE_KEY, window.btoa(text));
  } catch {
    // Brauzer saqlashga ruxsat bermasa, sinov sahifasi yopilguncha ishlayveradi.
  }
}

/** Mini App va brauzerdagi sinov uchun: baza xotirada, nusxasi shu brauzerning o'zida. */
export async function openDb(): Promise<Db> {
  const SQL = await initSqlJs();
  const database = new SQL.Database(readSaved());
  let timer: ReturnType<typeof setTimeout> | undefined;
  return createSqlJsDb(database, () => {
    clearTimeout(timer);
    timer = setTimeout(() => save(database.export()), 200);
  });
}
