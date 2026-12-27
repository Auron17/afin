import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db/driver';
import { CATEGORY_SEEDS } from '@/db/seed';
import { createDebt, listDebts } from '@/services/debt-service';
import { deleteEntry, listHistory, saveCashEntry } from '@/services/entry-service';
import { syncNow, type PushedRow, type SyncCall } from '@/services/sync-service';
import { listWallets, saveWallet } from '@/services/wallet-service';
import { newKey, openLink, sealLink } from '@/sync/cipher';
import { linkCode, readLinkCode, readReturnUrl, readSession, returnUrl } from '@/sync/telegram';
import { freshDb, S } from './helpers';

const TODAY = '2026-12-27';

/** tgcloud/endpoints/sync.js qoidalari: yangiroq updatedAt qoladi, eskirgani o'rniga serverdagisi qaytadi. */
function fakeServer(page = 300): SyncCall {
  const rows = new Map<string, PushedRow & { seq: number }>();
  let seq = 0;
  return async ({ cursor, push }) => {
    const refused: PushedRow[] = [];
    for (const row of push) {
      const key = `${row.tbl}/${row.id}`;
      const saved = rows.get(key);
      if (!saved || row.updatedAt > saved.updatedAt) rows.set(key, { ...row, seq: (seq += 1) });
      else if (saved.updatedAt > row.updatedAt) refused.push(saved);
    }
    const next = [...rows.values()].filter((row) => row.seq > cursor).sort((a, b) => a.seq - b.seq).slice(0, page);
    return { cursor: next[next.length - 1]?.seq ?? cursor, more: next.length === page, rows: [...refused, ...next].map(({ tbl, id, data }) => ({ tbl, id, data })) };
  };
}

const spend = async (db: Db, item: string, som: number, id: string | null = null): Promise<void> => {
  const [cash] = await listWallets(db);
  await saveCashEntry(db, { id, kind: 'expense', amountMinor: S(som), walletId: cash?.id ?? '', categoryId: CATEGORY_SEEDS[0]?.id ?? null, item, occurredOn: TODAY });
};
const seen = async (db: Db): Promise<string[]> => (await listHistory(db, 'all', '')).map((row) => `${row.item || row.personName} ${row.amountMinor / 100} ${row.walletName}`).sort();
const balances = async (db: Db): Promise<string[]> => (await listWallets(db)).map((wallet) => `${wallet.name} ${wallet.balanceMinor / 100}`);
const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 3));

describe('ikki qurilmani tenglashtirish', () => {
  let phone: Db;
  let mini: Db;
  let server: SyncCall;
  beforeEach(async () => {
    phone = await freshDb();
    await tick();
    mini = await freshDb();
    server = fakeServer();
  });

  it('ikkala tomondagi yozuvlar ikkalasida ham chiqadi, hamyonlar ikkilanmaydi', async () => {
    await spend(phone, 'Non', 8_000);
    await spend(mini, 'Taksi', 20_000);
    await syncNow(phone, server);
    await syncNow(mini, server);
    await syncNow(phone, server);
    expect(await seen(phone)).toEqual(['Non 8000 Naqd', 'Taksi 20000 Naqd']);
    expect(await seen(mini)).toEqual(await seen(phone));
    expect(await balances(phone)).toEqual(['Naqd -28000', 'Karta 0']);
    expect(await balances(mini)).toEqual(await balances(phone));
  });

  it('hamyondagi boshlangʻich pul birlashganda yoʻqolmaydi', async () => {
    await syncNow(mini, server);
    const [cash] = await listWallets(phone);
    if (cash) await saveWallet(phone, { ...cash, balanceMinor: S(500_000) });
    await spend(phone, 'Non', 100_000);
    await syncNow(phone, server);
    await syncNow(mini, server);
    expect(await balances(phone)).toEqual(['Naqd 400000', 'Karta 0']);
    expect(await balances(mini)).toEqual(await balances(phone));
  });

  it('bitta yozuv ikki joyda oʻzgarsa, oxirgisi qoladi', async () => {
    await spend(phone, 'Non', 8_000);
    await syncNow(phone, server);
    await syncNow(mini, server);
    const id = (await listHistory(phone, 'all', ''))[0]?.id ?? '';
    await spend(phone, 'Non', 9_000, id);
    await tick();
    await spend(mini, 'Non', 10_000, id);
    await syncNow(mini, server);
    await syncNow(phone, server);
    expect(await seen(phone)).toEqual(['Non 10000 Naqd']);
    expect(await seen(mini)).toEqual(['Non 10000 Naqd']);
  });

  it('soati orqada qolgan telefon ham serverdagi holatga keladi', async () => {
    await spend(phone, 'Non', 8_000);
    await syncNow(phone, server);
    await syncNow(mini, server);
    const id = (await listHistory(mini, 'all', ''))[0]?.id ?? '';
    await mini.run("UPDATE entries SET amount_minor = 1, updated_at = '2020-01-01T00:00:00.000Z' WHERE id = ?", [id]);
    await syncNow(mini, server);
    expect(await seen(mini)).toEqual(['Non 8000 Naqd']);
  });

  it('oʻchirilgan yozuv ikkinchisida ham yoʻqoladi, qarz odami bilan birga keladi', async () => {
    await spend(phone, 'Non', 8_000);
    const [cash] = await listWallets(phone);
    await createDebt(phone, { direction: 'lent', personName: 'Ali', amountMinor: S(50_000), currency: 'UZS', walletId: cash?.id ?? null, occurredOn: TODAY, dueOn: null });
    await syncNow(phone, server);
    await syncNow(mini, server);
    expect((await listDebts(mini)).map((debt) => debt.personName)).toEqual(['Ali']);
    await tick();
    await deleteEntry(mini, (await listHistory(mini, 'expense', ''))[0]?.id ?? '');
    await syncNow(mini, server);
    await syncNow(phone, server);
    expect(await seen(phone)).toEqual(['Ali 50000 Naqd']);
  });

  it('koʻp yozuv sahifalab oʻtadi, oʻzgarish boʻlmasa hech narsa yuborilmaydi', async () => {
    const small = fakeServer(7);
    for (let i = 0; i < 230; i += 1) await spend(phone, `Xarid ${i}`, i + 1);
    await syncNow(phone, small);
    await syncNow(mini, small);
    expect(await seen(mini)).toEqual(await seen(phone));
    const sizes: number[] = [];
    await syncNow(phone, (input) => {
      sizes.push(input.push.length);
      return small(input);
    });
    expect(sizes.every((size) => size === 0)).toBe(true);
  });

  it('server javob bermasa, yozuv keyingi safar yuboriladi', async () => {
    await spend(phone, 'Non', 8_000);
    await expect(syncNow(phone, () => Promise.reject(new Error('internet')))).rejects.toThrow();
    await syncNow(phone, server);
    await syncNow(mini, server);
    expect(await seen(mini)).toEqual(['Non 8000 Naqd']);
  });
});

describe('telefonni ulash kodi', () => {
  const initData = `user=${encodeURIComponent(JSON.stringify({ id: 7, first_name: 'Ali', last_name: 'Valiyev', photo_url: 'https://t.me/a.svg' }))}&auth_date=1&hash=x`;
  const key = '0123456789abcdef'.repeat(4);
  it('Mini App bergan kod telefonda oʻsha hisobni ochadi', () => {
    const session = readSession(initData);
    expect(session?.user).toEqual({ id: 7, name: 'Ali Valiyev', username: null, photoUrl: 'https://t.me/a.svg' });
    expect(session && readLinkCode(` ${linkCode(session, key)}\n`)).toEqual({ session, key });
  });
  it('bosib ulash: havolani faqat soʻragan telefon ochadi', async () => {
    const session = readSession(initData);
    if (!session) throw new Error('session');
    const nonce = '0123456789abcdef0123456789abcdef';
    const page = returnUrl(await sealLink(nonce, linkCode(session, key)));
    const sealed = readReturnUrl(`afin://ulash?${page.split('#')[1]}`) ?? '';
    expect(readLinkCode((await openLink(nonce, sealed)) ?? '')).toEqual({ session, key });
    // Havolani ushlab olgan ilova raqamni ham, kalitni ham ko'rmaydi
    for (const secret of [nonce, key, 'AFIN2', btoa(key).slice(0, 40)]) expect(page + atob(sealed)).not.toContain(secret);
    expect(await openLink(await newKey(), sealed)).toBeNull();
    expect(await openLink(nonce, btoa('soxta havola, juda uzun matn bilan'))).toBeNull();
  });
  it.each(['afin://ulash', 'afin://ulash?k=1', 'afin://boshqa?c=2', 'afin://ulash?c=%', 'https://x.uz/ulash?c=2'])('begona havola: %s', (url) => expect(readReturnUrl(url)).toBeNull());
  it.each(['', 'salom', 'AFIN2.', 'AFIN2.xxx', `AFIN1.${btoa(initData)}`, `AFIN2.${btoa(initData)}`, `AFIN2.${btoa(`${key}.user=%7B%7D&hash=x`)}`])('notoʻgʻri kod: %s', (code) => expect(readLinkCode(code)).toBeNull());
});
