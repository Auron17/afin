import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db/driver';
import { CATEGORY_SEEDS } from '@/db/seed';
import { listChanges } from '@/services/change-service';
import { createDebt, deleteDebt, deleteRepayment, listDebts, listRepayments, repayDebt, setDebtDue } from '@/services/debt-service';
import { deleteEntry, listHistory, saveCashEntry, saveTransfer, type CashEntryDraft } from '@/services/entry-service';
import { createLoan, deleteLoan, getLoan, payLoan, setBankTotal, undoLastPayment } from '@/services/loan-service';
import { syncNow, type PushedRow, type SyncCall } from '@/services/sync-service';
import { deleteWallet, listWallets, saveWallet } from '@/services/wallet-service';
import { freshDb, S, setBalances } from './helpers';

const TODAY = '2026-12-27';

/** O'qish oson bo'lsin: ajralmas bo'shliq oddiy bo'shliqqa aylanadi */
const seen = async (db: Db): Promise<string[]> =>
  (await listChanges(db)).map((change) =>
    [change.action, change.title, ...change.lines.map((line) => `${line.label}: ${line.before}${line.after ? ` > ${line.after}` : ''}`)].join(' | ').replace(/\u00a0/g, ' '),
  );

describe('oʻzgarishlar tarixi', () => {
  let db: Db;
  let ids: { cash: string; card: string };
  const draft = (over: Partial<CashEntryDraft> = {}): CashEntryDraft => ({
    id: null, kind: 'expense', amountMinor: S(25_000), walletId: ids.cash, categoryId: CATEGORY_SEEDS[2]?.id ?? null, item: 'Taksi', occurredOn: TODAY, ...over,
  });
  beforeEach(async () => {
    db = await freshDb();
    ids = await setBalances(db, 1_000_000, 0);
    await db.run('DELETE FROM changes');
  });

  it('tuzatishda faqat oʻzgargan joylari eski va yangi holati bilan qoladi', async () => {
    await saveCashEntry(db, draft());
    expect(await seen(db)).toEqual([]);
    const id = (await listHistory(db, 'all', ''))[0]?.id ?? '';
    await saveCashEntry(db, draft({ id }));
    expect(await seen(db)).toEqual([]);
    await saveCashEntry(db, draft({ id, amountMinor: S(30_000), walletId: ids.card, occurredOn: '2026-12-26' }));
    expect(await seen(db)).toEqual(['edit | Taksi, 25 000 soʻm | Summa: 25 000 soʻm > 30 000 soʻm | Hamyon: Naqd > Karta | Sana: 27-dekabr, 2026 > 26-dekabr, 2026']);
  });

  it('oʻchirilgan yozuv maʼlumoti bilan qoladi', async () => {
    await saveCashEntry(db, draft());
    await saveTransfer(db, { id: null, fromWalletId: ids.cash, toWalletId: ids.card, amountMinor: S(100_000), toAmountMinor: 0, occurredOn: TODAY });
    for (const item of await listHistory(db, 'all', '')) await deleteEntry(db, item.id);
    expect((await seen(db)).sort()).toEqual([
      'delete | Oʻtkazma, 100 000 soʻm | Turi: Oʻtkazma | Hamyon: Naqd | Qayerga: Karta | Sana: 27-dekabr, 2026',
      'delete | Taksi, 25 000 soʻm | Turi: Xarajat | Toifa: Transport | Hamyon: Naqd | Sana: 27-dekabr, 2026',
    ]);
  });

  it('qarz: muddat, qaytarilgan pul va qarzning oʻzi bittadan yozuv qoldiradi', async () => {
    await createDebt(db, { direction: 'lent', personName: 'Ali', amountMinor: S(500_000), currency: 'UZS', walletId: ids.cash, occurredOn: TODAY, dueOn: null });
    const debt = async () => (await listDebts(db))[0]!;
    await setDebtDue(db, (await debt()).id, '2027-01-10');
    await repayDebt(db, { debtId: (await debt()).id, amountMinor: S(200_000), walletId: ids.cash, occurredOn: TODAY });
    await deleteRepayment(db, (await listRepayments(db, await debt()))[0]?.id ?? '');
    await deleteDebt(db, (await debt()).id);
    expect(await seen(db)).toEqual([
      'delete | Ali, berilgan qarz 500 000 soʻm | Olingan kun: 27-dekabr, 2026',
      'delete | Ali, qaytarilgan pul 200 000 soʻm | Hamyon: Naqd | Sana: 27-dekabr, 2026',
      'edit | Ali, berilgan qarz 500 000 soʻm | Qaytarish kuni: Yoʻq > 10-yanvar, 2027',
    ]);
  });

  it('kredit: bank raqami, bekor qilingan toʻlov, oʻchirish', async () => {
    const id = await createLoan(db, {
      name: 'Ipoteka', currency: 'UZS', principalMinor: S(1_200_000), rateMilli: 0, method: 'annuity', compounding: 'month', termMonths: 12, startOn: '2026-12-05', paymentDay: 5, walletId: null, alreadyPaid: 0,
    });
    await setBankTotal(db, id, 1, S(110_000));
    await payLoan(db, { loanId: id, amountMinor: (await getLoan(db, id)).status.next?.totalMinor ?? 0, penaltyMinor: 0, walletId: ids.cash, paidOn: TODAY, isPrepayment: false });
    await undoLastPayment(db, id);
    await deleteLoan(db, id);
    expect(await seen(db)).toEqual([
      'delete | Ipoteka, 1 200 000 soʻm | Qolgan qarz: 1 200 000 soʻm | Boshlangan kun: 5-dekabr, 2026',
      'delete | Ipoteka toʻlovi, 110 000 soʻm | Sana: 27-dekabr, 2026',
      'edit | Ipoteka | 5-yanvar, 2027 toʻlovi: 100 000 soʻm > 110 000 soʻm',
    ]);
  });

  it('hamyon: qoldiqni qoʻlda oʻzgartirish ham koʻrinadi', async () => {
    const [cash, card] = await listWallets(db);
    await saveWallet(db, { ...cash!, balanceMinor: S(5_000_000) });
    await deleteWallet(db, card!.id);
    expect(await seen(db)).toEqual(['delete | Karta hamyoni | Turi: Karta | Qoldiq: 0 soʻm', 'edit | Naqd hamyoni | Qoldiq: 1 000 000 soʻm > 5 000 000 soʻm']);
  });

  it('xato bilan tugagan oʻzgarish tarixga tushmaydi', async () => {
    await expect(saveWallet(db, { id: ids.cash, name: 'Karta', kind: 'cash', currency: 'UZS', balanceMinor: 0 })).rejects.toThrow();
    expect(await seen(db)).toEqual([]);
  });

  it('ikkinchi qurilmada ham bir marta koʻrinadi', async () => {
    const rows = new Map<string, PushedRow & { seq: number }>();
    const server: SyncCall = async ({ cursor, push }) => {
      for (const row of push) if ((rows.get(`${row.tbl}/${row.id}`)?.updatedAt ?? '') < row.updatedAt) rows.set(`${row.tbl}/${row.id}`, { ...row, seq: rows.size + 1000 + cursor });
      const next = [...rows.values()].filter((row) => row.seq > cursor);
      return { cursor: Math.max(cursor, ...next.map((row) => row.seq)), more: false, rows: next };
    };
    await saveCashEntry(db, draft());
    await deleteEntry(db, (await listHistory(db, 'all', ''))[0]?.id ?? '');
    await syncNow(db, server);
    const other = await freshDb();
    await syncNow(other, server);
    await syncNow(other, server);
    expect(await seen(other)).toEqual(await seen(db));
    expect(await seen(other)).toHaveLength(1);
  });
});
