import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db/driver';
import { CATEGORY_SEEDS } from '@/db/seed';
import { createDebt } from '@/services/debt-service';
import { listHistory, saveCashEntry } from '@/services/entry-service';
import { listWallets } from '@/services/wallet-service';
import { createCipher, keyIdOf, newKey } from '@/sync/cipher';
import { findKey } from '@/sync/session.web';
import { readSession, WrongKey, type Session } from '@/sync/telegram';
import { syncAll } from '@/sync/vault';
import { freshDb, S } from './helpers';

const TODAY = '2026-12-27';
type Row = { id: string; updatedAt: string; data: string; seq: number };
type Input = { keyId?: string; cursor?: number; push?: Row[]; purge?: boolean };

/** afin-bot/tgcloud/endpoints: vault.js, box.js, legacy.js qoidalari */
class FakeServer {
  keyId: string | null = null;
  box = new Map<string, Row>();
  legacy: { tbl: string; id: string; data: Record<string, unknown> }[] = [];
  seq = 0;
  handle(endpoint: string, { keyId, cursor = 0, push = [], purge }: Input): object {
    if (endpoint === 'vault') {
      this.keyId ??= keyId ?? null;
      return { ok: true, result: { keyId: this.keyId, legacy: this.legacy.length } };
    }
    if (endpoint === 'legacy') {
      const rows = purge ? [] : this.legacy;
      if (purge) this.legacy = [];
      return { ok: true, result: { cursor: 0, more: false, rows } };
    }
    if (!this.keyId || keyId !== this.keyId) return { ok: false, error_type: 'ENDPOINT_ERROR', parameters: { code: 'WRONG_KEY' } };
    for (const row of push) if ((this.box.get(row.id)?.updatedAt ?? '') < row.updatedAt) this.box.set(row.id, { ...row, seq: (this.seq += 1) });
    const rows = [...this.box.values()].filter((row) => row.seq > cursor).sort((a, b) => a.seq - b.seq);
    return { ok: true, result: { cursor: rows.at(-1)?.seq ?? cursor, more: false, rows } };
  }
}

// Har testda boshqa initData: syncAll tekshirilgan kalitni shu bo'yicha eslab qoladi
let visit = 0;
const newSession = (): Session => {
  const session = readSession(`user=${encodeURIComponent('{"id":7,"first_name":"Ali"}')}&auth_date=${(visit += 1)}&hash=x`);
  if (!session) throw new Error('session');
  return session;
};
const spend = async (db: Db, item: string): Promise<void> => {
  const [cash] = await listWallets(db);
  await saveCashEntry(db, { id: null, kind: 'expense', amountMinor: S(8_000), walletId: cash?.id ?? '', categoryId: CATEGORY_SEEDS[0]?.id ?? null, item, occurredOn: TODAY });
};
const items = async (db: Db): Promise<string[]> => (await listHistory(db, 'all', '')).map((row) => row.item || (row.personName ?? '')).sort();

let server: FakeServer;
beforeEach(() => {
  server = new FakeServer();
  vi.stubGlobal('fetch', async (url: string, init: { body: string }) => new Response(JSON.stringify(server.handle(url.split('/').at(-1) ?? '', JSON.parse(init.body) as Input))));
});
afterEach(() => vi.unstubAllGlobals());

describe('shifrlangan tenglashtirish', () => {
  it('ikkala qurilma yozuvlarni oʻqiydi, server esa hech narsani oʻqiy olmaydi', async () => {
    const [phone, mini, key] = [await freshDb(), await freshDb(), await newKey()];
    await spend(phone, 'Maxfiy non');
    await createDebt(phone, { direction: 'lent', personName: 'Dilnoza', amountMinor: S(777_000), currency: 'UZS', walletId: null, occurredOn: TODAY, dueOn: null });
    await syncAll(phone, newSession(), key);
    await syncAll(mini, newSession(), key);
    expect(await items(mini)).toEqual(await items(phone));
    expect((await listWallets(mini)).length).toBe(2);

    const [entry] = await phone.all<{ id: string }>('SELECT id FROM entries');
    const stored = JSON.stringify([...server.box.values()]);
    for (const secret of ['Maxfiy', 'Dilnoza', '77700000', 'entries', 'Naqd', key, entry?.id ?? '-']) {
      expect(stored).not.toContain(secret);
      expect([...server.box.values()].some((row) => atob(row.data).includes(secret))).toBe(false);
    }
  });

  it('eski ochiq yozuvlar koʻchadi va serverdan oʻchadi', async () => {
    const [old, mini, key] = [await freshDb(), await freshDb(), await newKey()];
    await spend(old, 'Eski non');
    for (const tbl of ['wallets', 'entries']) {
      for (const data of await old.all<{ id: string }>(`SELECT * FROM ${tbl}`)) server.legacy.push({ tbl, id: data.id, data });
    }
    await syncAll(mini, newSession(), key);
    expect(await items(mini)).toEqual(['Eski non']);
    expect(server.legacy).toEqual([]);
    const other = await freshDb();
    await syncAll(other, newSession(), key);
    expect(await items(other)).toEqual(['Eski non']);
  });

  it('shifrlangunga qadar uzilib qolsa, ochiq nusxa oʻchmaydi va keyingi safar davom etadi', async () => {
    const [old, mini, key] = [await freshDb(), await freshDb(), await newKey()];
    await spend(old, 'Eski non');
    for (const tbl of ['wallets', 'entries']) for (const data of await old.all<{ id: string }>(`SELECT * FROM ${tbl}`)) server.legacy.push({ tbl, id: data.id, data });
    const handle = server.handle.bind(server);
    server.handle = (endpoint, input) => (endpoint === 'box' && input.push?.length ? { ok: false, error_type: 'internet' } : handle(endpoint, input));
    await expect(syncAll(mini, newSession(), key)).rejects.toThrow();
    expect(server.legacy.length).toBeGreaterThan(0);
    server.handle = handle;
    await syncAll(mini, newSession(), key);
    expect(server.legacy).toEqual([]);
    expect(server.box.size).toBeGreaterThan(0);
    expect(await items(mini)).toEqual(['Eski non']);
  });

  it('koʻchirish tugagach, server qoʻshgan ochiq yozuv qabul qilinmaydi', async () => {
    const [mini, fresh, forged, key] = [await freshDb(), await freshDb(), await freshDb(), await newKey()];
    await spend(mini, 'Haqiqiy');
    await syncAll(mini, newSession(), key);
    await spend(forged, 'Soxta');
    for (const tbl of ['wallets', 'entries']) for (const data of await forged.all<{ id: string }>(`SELECT * FROM ${tbl}`)) server.legacy.push({ tbl, id: data.id, data });
    await syncAll(mini, newSession(), key);
    // Yangi qurilma ham: shifrlangan omborda yozuv bor, demak ko'chirish allaqachon bo'lgan
    await syncAll(fresh, newSession(), key);
    expect(await items(mini)).toEqual(['Haqiqiy']);
    expect(await items(fresh)).toEqual(['Haqiqiy']);
  });

  it('avval ochiq tenglashgan telefon qayta ulanganda yozuvini yoʻqotmaydi', async () => {
    const [phone, mini, key] = [await freshDb(), await freshDb(), await newKey()];
    await spend(phone, 'Telefondagi');
    await phone.run("INSERT INTO settings (key, value) VALUES ('sync_cursor', '500')");
    await phone.run("INSERT INTO synced (tbl, id, updated_at) SELECT 'entries', id, updated_at FROM entries");
    await syncAll(mini, newSession(), key);
    await syncAll(phone, newSession(), key);
    await syncAll(mini, newSession(), key);
    expect(await items(mini)).toEqual(['Telefondagi']);
  });

  it('boshqa kalit bilan hech narsa yuborilmaydi', async () => {
    const [mini, stranger] = [await freshDb(), await freshDb()];
    await syncAll(mini, newSession(), await newKey());
    const before = server.box.size;
    await spend(stranger, 'Begona');
    await expect(syncAll(stranger, newSession(), await newKey())).rejects.toBeInstanceOf(WrongKey);
    expect(server.box.size).toBe(before);
  });
});

describe('shifr', () => {
  const row = { tbl: 'entries', id: 'a', updatedAt: '2026-12-27T10:00:00.000Z', data: { id: 'a', item: 'Goʻsht “2 kg” 🥩', updated_at: '2026-12-27T10:00:00.000Z' } };
  it('oʻzbekcha matn va belgilar buzilmaydi, har safar boshqacha shifrlanadi', async () => {
    const cipher = await createCipher(await newKey());
    const [one, two] = [await cipher.seal(row), await cipher.seal(row)];
    expect(one.id).toBe(two.id);
    expect(one.data).not.toBe(two.data);
    expect(await cipher.open(one)).toEqual({ tbl: 'entries', id: 'a', data: row.data });
  });
  it('boshqa kalit, almashtirilgan yozuv yoki oʻzgartirilgan vaqt ochilmaydi', async () => {
    const [cipher, other] = [await createCipher(await newKey()), await createCipher(await newKey())];
    const sealed = await cipher.seal(row);
    const second = await cipher.seal({ ...row, id: 'b' });
    expect(await other.open(sealed)).toBeNull();
    expect(await cipher.open({ ...sealed, data: second.data })).toBeNull();
    expect(await cipher.open({ ...sealed, updatedAt: '2030-01-01T00:00:00.000Z' })).toBeNull();
  });
});

describe('kalitni Telegram bulutida saqlash', () => {
  let saved: string;
  const open = (): void => {
    vi.stubGlobal('window', {
      Telegram: {
        WebApp: {
          CloudStorage: {
            getItem: (_: string, done: (error: null, value: string) => void) => setTimeout(() => done(null, saved), 1),
            setItem: (_: string, value: string, done: (error: null, ok: boolean) => void) => setTimeout(() => { saved = value; done(null, true); }, 1),
          },
        },
      },
    });
  };
  beforeEach(() => {
    saved = '';
    open();
  });

  it('birinchi ochilishda yaratiladi, keyin oʻsha qaytadi', async () => {
    const key = await findKey(newSession());
    expect(saved).toBe(key);
    expect(server.keyId).toBe(await keyIdOf(key));
    expect(await findKey(newSession())).toBe(key);
  });
  it('ikki qurilma bir vaqtda ochsa ham bitta kalit qoladi', async () => {
    const [one, two] = await Promise.all([findKey(newSession()), findKey(newSession())]);
    expect(one).toBe(two);
    expect(saved).toBe(one);
    expect(server.keyId).toBe(await keyIdOf(one));
  });
  it('kalit yoʻqolgan boʻlsa, yangisi yaratilmaydi', async () => {
    await findKey(newSession());
    const registered = server.keyId;
    saved = '';
    vi.useFakeTimers();
    const lost = expect(findKey(newSession())).rejects.toBeInstanceOf(WrongKey);
    await vi.runAllTimersAsync();
    await lost;
    vi.useRealTimers();
    expect([server.keyId, saved]).toEqual([registered, '']);
  });
});
