import { getRandomBytesAsync } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import * as SQLite from 'expo-sqlite';
import type { Db, SqlValue } from './driver';

const KEY_NAME = 'afin-db-key';
const FILE_NAME = 'afin.db';

async function databaseKey(): Promise<string> {
  const saved = await SecureStore.getItemAsync(KEY_NAME);
  if (saved) return saved;
  const bytes = await getRandomBytesAsync(32);
  const key = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  await SecureStore.setItemAsync(KEY_NAME, key, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  return key;
}

/** Kalit iOS Keychain yoki Android Keystore ichida turadi, baza SQLCipher bilan shifrlanadi. */
export async function openDb(): Promise<Db> {
  const database = await SQLite.openDatabaseAsync(FILE_NAME);
  await database.execAsync(`PRAGMA key = "x'${await databaseKey()}'"`);
  const cipher = await database.getFirstAsync<{ cipher_version: string }>('PRAGMA cipher_version');
  if (!cipher && !__DEV__) throw new Error('Baza shifrlanmagan: ilova SQLCipher bilan yigʻilmagan');
  await database.execAsync('PRAGMA journal_mode = WAL');
  // Tenglashtirish va odamning yozuvi bir vaqtga tushsa, navbat bilan bajariladi: SQLite ichma-ich tranzaksiyani qabul qilmaydi
  let queue: Promise<void> = Promise.resolve();
  return {
    exec: (sql) => database.execAsync(sql),
    run: async (sql, params: SqlValue[] = []) => {
      await database.runAsync(sql, params);
    },
    all: <T>(sql: string, params: SqlValue[] = []) => database.getAllAsync<T>(sql, params),
    first: <T>(sql: string, params: SqlValue[] = []) => database.getFirstAsync<T>(sql, params),
    transaction: (work) => {
      const result = queue.then(() => database.withTransactionAsync(work));
      queue = result.catch(() => undefined);
      return result;
    },
  };
}
