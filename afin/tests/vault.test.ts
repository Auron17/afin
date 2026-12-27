import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db/driver';
import { CATEGORY_SEEDS } from '@/db/seed';
import { createDebt } from '@/services/debt-service';
import { listHistory, saveCashEntry } from '@/services/entry-service';
import { listWallets } from '@/services/wallet-service';
import { createCipher, keyIdOf, newKey } from '@/sync/cipher';
import { clearSession, findKey, loadKey } from '@/sync/session.web';
import { readSession, WrongKey, type Session } from '@/sync/telegram';
import { Erased, eraseServer, syncAll, syncDevice } from '@/sync/vault';
import { resumeSync } from '@/services/sync-service';
import { freshDb, S } from './helpers';

const TODAY = '2026-12-27';
type Row = { id: string; updatedAt: string; data: string; seq: number };
type Input = { keyId?: string; cursor?: number; push?: Row[] };

/** afin-bot/tgcloud/endpoints: vault.js, box.js, erase.js qoidalari */
class FakeServer {
  keyId: string | null = null;
  box = new Map<string, Row>();
  seq = 0;
  handle(endpoint: string, { keyId, cursor = 0, push = [] }: Input): object {
    if (endpoint === 'vault') {
      this.keyId ??= keyId ?? null;
      return { ok: true, result: { keyId: this.keyId } };
    }
    if (endpoint === 'erase') {
      this.keyId = null;
      this.box.clear();
      return { ok: true, result: { erased: true } };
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
/** Mini App ro'yxatga olib qo'ygan kalit */
const knownKey = async (): Promise<string> => {
  const key = await newKey();
  server.keyId = await keyIdOf(key);
  return key;
};
beforeEach(() => {
  server = new FakeServer();
  vi.stubGlobal('fetch', async (url: string, init: { body: string }) => new Response(JSON.stringify(server.handle(url.split('/').at(-1) ?? '', JSON.parse(init.body) as Input))));
});
afterEach(() => vi.unstubAllGlobals());

describe('shifrlangan tenglashtirish', () => {
  it('ikkala qurilma yozuvlarni oʻqiydi, server esa hech narsani oʻqiy olmaydi', async () => {
    const [phone, mini, key] = [await freshDb(), await freshDb(), await knownKey()];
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

  it('avval ochiq tenglashgan telefon qayta ulanganda yozuvini yoʻqotmaydi', async () => {
    const [phone, mini, key] = [await freshDb(), await freshDb(), await knownKey()];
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
    await syncAll(mini, newSession(), await knownKey());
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
  it('serverdan oʻchirilgach, boshqa qurilma yozuvlarni qaytarib yubormaydi, qayta yoqilsa hammasi yangi kalit bilan ketadi', async () => {
    const [mini, phone] = [await freshDb(), await freshDb()];
    await spend(mini, 'Non');
    await clearSession();
    await syncDevice(mini, newSession(), loadKey);
    const old = saved;
    const phoneSession = newSession();
    await syncDevice(phone, phoneSession, async () => old);
    await spend(phone, 'Benzin');

    await eraseServer(mini, newSession());
    await clearSession();
    // Telefon buni hali bilmaydi va shu ochilishda tekshirilgan kalit bilan yubormoqchi bo'ladi
    await expect(syncDevice(phone, phoneSession, async () => old)).rejects.toBeInstanceOf(Erased);
    await expect(syncDevice(phone, newSession(), async () => old)).rejects.toBeInstanceOf(Erased);
    await expect(syncDevice(mini, newSession(), loadKey)).rejects.toBeInstanceOf(Erased);
    expect([server.keyId, server.box.size]).toEqual([null, 0]);
    expect(await items(phone)).toEqual(['Benzin', 'Non']);

    await resumeSync(mini);
    await syncDevice(mini, newSession(), loadKey);
    expect(saved).not.toBe(old);
    await resumeSync(phone);
    await syncAll(phone, newSession(), saved);
    await syncDevice(mini, newSession(), loadKey);
    expect(await items(mini)).toEqual(['Benzin', 'Non']);
  });
  it('oʻchirilganini bilmagan telefon eski kalitni qayta roʻyxatga olmaydi', async () => {
    const [phone, key] = [await freshDb(), await knownKey()];
    server.handle('erase', {});
    await expect(syncAll(phone, newSession(), key)).rejects.toBeInstanceOf(WrongKey);
    expect(server.keyId).toBeNull();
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
