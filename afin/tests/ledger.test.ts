import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db/driver';
import { CATEGORY_SEEDS } from '@/db/seed';
import { parseExtra } from '@/domain/extra';
import { createDebt, deleteDebt, listDebts, repayDebt } from '@/services/debt-service';
import { deleteEntry, listHistory, saveCashEntry, saveTransfer } from '@/services/entry-service';
import { createLoan, getLoan, payLoan, setBankTotal, undoLastPayment } from '@/services/loan-service';
import { loadOverview } from '@/services/overview-service';
import { deleteWallet, listWallets, saveWallet } from '@/services/wallet-service';
import { freshDb, S, setBalances } from './helpers';

const TODAY = '2026-12-27';
const FOOD = CATEGORY_SEEDS[0]!.id;
let db: Db;
let ids: { cash: string; card: string };
const balances = async (): Promise<number[]> => (await listWallets(db)).map((w) => w.balanceMinor / 100);

beforeEach(async () => {
  db = await freshDb();
  ids = await setBalances(db, 1_000_000, 5_000_000);
});

describe('kirim, chiqim, oʻtkazma', () => {
  it('yozish, tuzatish, oʻchirish qoldiqni toʻgʻri siljitadi', async () => {
    await saveCashEntry(db, { id: null, kind: 'expense', amountMinor: S(186_000), walletId: ids.cash, categoryId: FOOD, item: 'Bozorlik', occurredOn: TODAY });
    expect(await balances()).toEqual([814_000, 5_000_000]);
    const [row] = await listHistory(db, 'all', '');
    await saveCashEntry(db, { id: row!.id, kind: 'expense', amountMinor: S(200_000), walletId: ids.card, categoryId: FOOD, item: 'Bozorlik', occurredOn: TODAY });
    expect(await balances()).toEqual([1_000_000, 4_800_000]);
    await deleteEntry(db, row!.id);
    expect(await balances()).toEqual([1_000_000, 5_000_000]);
    expect(await listHistory(db, 'all', '')).toHaveLength(0);
  });
  it('komissiya ustiga yechiladi, keshbek qaytadi va xarajatni kamaytiradi', async () => {
    const db = await freshDb();
    const ids = await setBalances(db, 0, 1_000_000);
    const base = { id: null, kind: 'expense' as const, amountMinor: S(100_000), walletId: ids.card, categoryId: CATEGORY_SEEDS[0]?.id ?? null, item: 'Bozorlik', occurredOn: TODAY };
    await saveCashEntry(db, { ...base, feeMinor: S(1_000), cashbackMinor: S(500) });
    await createDebt(db, { direction: 'lent', personName: 'Ali', amountMinor: S(200_000), currency: 'UZS', walletId: ids.card, feeMinor: S(2_000), occurredOn: TODAY, dueOn: null });
    await saveTransfer(db, { id: null, fromWalletId: ids.card, toWalletId: ids.cash, amountMinor: S(50_000), toAmountMinor: 0, feeMinor: S(100), occurredOn: TODAY });
    const { wallets, spentMinor, incomeMinor, totals } = await loadOverview(db, TODAY);
    expect(wallets.map((wallet) => wallet.balanceMinor)).toEqual([S(50_000), S(1_000_000 - 100_000 - 1_000 + 500 - 200_000 - 2_000 - 50_000 - 100)]);
    // 99 500 bozorlik + 3 100 komissiya. Qarz va o'tkazmaning o'zi xarajat emas
    expect([spentMinor, incomeMinor]).toEqual([S(99_500 + 3_100), 0]);
    expect(totals.UZS.netMinor).toBe(S(1_000_000 - 99_500 - 3_100));
    const id = (await listHistory(db, 'expense', ''))[0]?.id ?? '';
    await saveCashEntry(db, { ...base, id });
    expect((await loadOverview(db, TODAY)).spentMinor).toBe(S(100_000 + 2_100));
    await expect(saveCashEntry(db, { ...base, cashbackMinor: S(100_001) })).rejects.toThrow('Keshbek');
    await expect(saveCashEntry(db, { ...base, feeMinor: NaN })).rejects.toThrow('Komissiyani');
  });
  it.each([
    ['1%', 1_000], ['0,2%', 200], ['0,5 %', 500], ['1 500', 1_500], ['', 0], ['bir', null], ['%', null],
  ])('komissiya matni %s', (text, som) => expect(parseExtra(text, S(100_000))).toBe(som === null ? null : S(som)));
  it('oʻtkazma xarajat ham, kirim ham emas', async () => {
    await saveTransfer(db, { id: null, fromWalletId: ids.card, toWalletId: ids.cash, amountMinor: S(700_000), toAmountMinor: 0, occurredOn: TODAY });
    expect(await balances()).toEqual([1_700_000, 4_300_000]);
    const o = await loadOverview(db, TODAY);
    expect([o.incomeMinor, o.spentMinor, o.totals.UZS.netMinor]).toEqual([0, 0, S(6_000_000)]);
  });
  it('dollarga almashtirish ikki summa bilan yoziladi', async () => {
    await saveWallet(db, { id: null, name: 'Dollar', kind: 'cash', currency: 'USD', balanceMinor: 0 });
    const usd = (await listWallets(db))[2]!;
    await expect(saveTransfer(db, { id: null, fromWalletId: ids.card, toWalletId: usd.id, amountMinor: S(1_200_000), toAmountMinor: 0, occurredOn: TODAY })).rejects.toThrow('qancha tushganini');
    await saveTransfer(db, { id: null, fromWalletId: ids.card, toWalletId: usd.id, amountMinor: S(1_200_000), toAmountMinor: 100_00, occurredOn: TODAY });
    expect(await balances()).toEqual([1_000_000, 3_800_000, 100]);
  });
  it('notoʻgʻri kiritish rad etiladi va hech narsa yozilmaydi', async () => {
    const base = { id: null, kind: 'expense' as const, walletId: ids.cash, categoryId: FOOD, item: '', occurredOn: TODAY };
    await expect(saveCashEntry(db, { ...base, amountMinor: 0 })).rejects.toThrow('Summani');
    await expect(saveCashEntry(db, { ...base, amountMinor: S(1), categoryId: null })).rejects.toThrow('Toifani');
    await expect(saveTransfer(db, { id: null, fromWalletId: ids.cash, toWalletId: ids.cash, amountMinor: S(1), toAmountMinor: 0, occurredOn: TODAY })).rejects.toThrow('Ikki xil');
    expect(await listHistory(db, 'all', '')).toHaveLength(0);
  });
  it('yozuvi bor hamyon oʻchmaydi, qoldiqni tuzatsa boʻladi', async () => {
    await saveCashEntry(db, { id: null, kind: 'income', amountMinor: S(500_000), walletId: ids.cash, categoryId: null, item: 'Oylik', occurredOn: TODAY });
    await expect(deleteWallet(db, ids.cash)).rejects.toThrow('yozuvlar bor');
    await saveWallet(db, { id: ids.cash, name: 'Naqd', kind: 'cash', currency: 'UZS', balanceMinor: S(900_000) });
    expect((await balances())[0]).toBe(900_000);
  });
  it('qidiruv nom, toifa va summadan topadi', async () => {
    await saveCashEntry(db, { id: null, kind: 'expense', amountMinor: S(186_000), walletId: ids.cash, categoryId: FOOD, item: 'Goʻsht', occurredOn: TODAY });
    for (const text of ["go'sht", 'oziq', '186 000', 'naqd']) expect(await listHistory(db, 'all', text)).toHaveLength(1);
    expect(await listHistory(db, 'all', 'taksi')).toHaveLength(0);
  });
});

describe('qarz', () => {
  it('berilgan qarz xarajat emas, sof holat oʻzgarmaydi', async () => {
    await createDebt(db, { direction: 'lent', personName: 'Akmal', amountMinor: S(500_000), currency: 'UZS', walletId: ids.card, occurredOn: TODAY, dueOn: null });
    let o = await loadOverview(db, TODAY);
    expect([o.spentMinor, o.totals.UZS.walletsMinor, o.totals.UZS.owedToMeMinor, o.totals.UZS.netMinor]).toEqual([0, S(5_500_000), S(500_000), S(6_000_000)]);
    const [debt] = await listDebts(db);
    await repayDebt(db, { debtId: debt!.id, amountMinor: S(200_000), walletId: ids.cash, occurredOn: TODAY });
    expect((await listDebts(db))[0]!.remainingMinor).toBe(S(300_000));
    await expect(repayDebt(db, { debtId: debt!.id, amountMinor: S(300_001), walletId: ids.cash, occurredOn: TODAY })).rejects.toThrow('koʻp');
    o = await loadOverview(db, TODAY);
    expect([o.incomeMinor, o.totals.UZS.netMinor]).toEqual([0, S(6_000_000)]);
    await deleteDebt(db, debt!.id);
    expect(await balances()).toEqual([1_000_000, 5_000_000]);
  });
  it('olingan qarz daromad emas; ilovadan oldingi qarz hamyonga tegmaydi', async () => {
    await createDebt(db, { direction: 'borrowed', personName: 'Aziz aka', amountMinor: S(2_000_000), currency: 'UZS', walletId: ids.cash, occurredOn: TODAY, dueOn: '2027-01-15' });
    await createDebt(db, { direction: 'borrowed', personName: 'Aziz aka', amountMinor: S(100_000), currency: 'UZS', walletId: null, occurredOn: TODAY, dueOn: null });
    const o = await loadOverview(db, TODAY);
    expect([o.incomeMinor, o.totals.UZS.walletsMinor, o.totals.UZS.iOweMinor, o.totals.UZS.netMinor]).toEqual([0, S(8_000_000), S(2_100_000), S(5_900_000)]);
    const debts = await listDebts(db);
    expect(debts[0]!.personId).toBe(debts[1]!.personId);
  });
});

describe('kredit', () => {
  const draft = { name: 'Bank', currency: 'UZS' as const, principalMinor: S(30_000_000), rateMilli: 24_000, method: 'annuity' as const, compounding: 'month' as const, termMonths: 24, startOn: '2026-05-05', paymentDay: 5 };
  it('toʻlovning faqat foizi va jarimasi xarajat', async () => {
    const id = await createLoan(db, { ...draft, walletId: null, alreadyPaid: 6 });
    const before = await getLoan(db, id);
    await payLoan(db, { loanId: id, amountMinor: before.status.next!.totalMinor, penaltyMinor: S(46_000), walletId: ids.card, paidOn: '2026-12-08', isPrepayment: false });
    const after = await getLoan(db, id);
    expect(Math.round(after.status.remainingPrincipalMinor / 100)).toBe(22_668_808);
    const o = await loadOverview(db, TODAY);
    expect(Math.round(o.spentMinor / 100)).toBe(475_587 + 46_000);
    expect(o.totals.UZS.walletsMinor).toBe(S(6_000_000) - before.status.next!.totalMinor - S(46_000));
    await undoLastPayment(db, id);
    expect((await getLoan(db, id)).status.paidPeriods).toBe(6);
    expect(await balances()).toEqual([1_000_000, 5_000_000]);
  });
  it('kredit olish daromad emas', async () => {
    await createLoan(db, { ...draft, startOn: '2026-12-10', walletId: ids.card, alreadyPaid: 0 });
    const o = await loadOverview(db, TODAY);
    expect([o.incomeMinor, o.totals.UZS.walletsMinor, o.totals.UZS.netMinor]).toEqual([0, S(36_000_000), S(6_000_000)]);
  });
  it('bank raqami yoziladi va qaytariladi', async () => {
    const id = await createLoan(db, { ...draft, walletId: null, alreadyPaid: 7 });
    await setBankTotal(db, id, 8, S(1_600_000));
    expect((await getLoan(db, id)).status.next!.totalMinor).toBe(S(1_600_000));
    await setBankTotal(db, id, 8, null);
    expect(Math.round((await getLoan(db, id)).status.next!.totalMinor / 100)).toBe(1_586_133);
  });
});
