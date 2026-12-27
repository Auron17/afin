import { write } from '@/db/changes';
import type { Db } from '@/db/driver';
import { CATEGORY_SEEDS, OTHER_CATEGORY_ID } from '@/db/seed';
import { createDebt, listDebts, repayDebt } from '@/services/debt-service';
import { insertEntry } from '@/services/entry-service';
import { createLoan, getLoan, payLoan } from '@/services/loan-service';
import { listWallets, saveWallet } from '@/services/wallet-service';
import { SAMPLE_ROWS } from './sample-rows';

const som = (value: number): number => value * 100;

/** Dizayndagi namuna holatni haqiqiy xizmatlar orqali yozib chiqadi. */
export async function fillSample(db: Db): Promise<void> {
  const [cash, bank] = await listWallets(db);
  if (!cash || !bank) return;
  await write(db, async () => {
    for (const [date, category, item, wallet, amount] of SAMPLE_ROWS) {
      await insertEntry(db, {
        kind: 'expense', flow: 'out', amountMinor: som(amount), currency: 'UZS', walletId: wallet === 'n' ? cash.id : bank.id,
        categoryId: CATEGORY_SEEDS.find((seed) => seed.name === category)?.id ?? OTHER_CATEGORY_ID, item, occurredOn: date,
      });
    }
    for (const month of ['08', '09', '10', '11', '12']) {
      await insertEntry(db, { kind: 'income', flow: 'in', amountMinor: som(12_000_000), currency: 'UZS', walletId: bank.id, item: 'Oylik', occurredOn: `2026-${month}-05` });
    }
    await insertEntry(db, { kind: 'income', flow: 'in', amountMinor: som(2_500_000), currency: 'UZS', walletId: cash.id, item: 'Qoʻshimcha ish', occurredOn: '2026-12-16' });
  });
  const loanId = await createLoan(db, {
    name: 'Kredit', currency: 'UZS', principalMinor: som(30_000_000), rateMilli: 24_000, method: 'annuity', compounding: 'month',
    termMonths: 24, startOn: '2026-05-05', paymentDay: 5, walletId: null, alreadyPaid: 2,
  });
  for (const paidOn of ['2026-08-05', '2026-09-05', '2026-10-05', '2026-11-08', '2026-12-05']) {
    const { status } = await getLoan(db, loanId);
    await payLoan(db, {
      loanId, amountMinor: status.next?.totalMinor ?? 0, penaltyMinor: paidOn === '2026-11-08' ? som(46_000) : 0, walletId: bank.id, paidOn, isPrepayment: false,
    });
  }
  await createDebt(db, { direction: 'lent', personName: 'Dilnoza', amountMinor: som(2_000_000), currency: 'UZS', walletId: bank.id, occurredOn: '2026-10-10', dueOn: '2027-01-10' });
  const dilnoza = (await listDebts(db))[0];
  if (dilnoza) await repayDebt(db, { debtId: dilnoza.id, amountMinor: som(800_000), walletId: bank.id, occurredOn: '2026-12-12' });
  await createDebt(db, { direction: 'borrowed', personName: 'Aziz aka', amountMinor: som(2_000_000), currency: 'UZS', walletId: cash.id, occurredOn: '2026-11-20', dueOn: '2027-01-15' });
  await createDebt(db, { direction: 'lent', personName: 'Akmal', amountMinor: som(500_000), currency: 'UZS', walletId: bank.id, occurredOn: '2026-12-27', dueOn: null });
  await saveWallet(db, { ...cash, balanceMinor: som(1_240_000) });
  await saveWallet(db, { ...bank, balanceMinor: som(6_310_000) });
}

/** Sinov sahifasi birinchi ochilishda namuna bilan to'ladi; #bosh bilan ochilsa bo'sh qoladi. */
export async function prepareSample(db: Db): Promise<void> {
  const done = await db.first("SELECT value FROM settings WHERE key = 'preview'");
  if (done) return;
  if (window.location.hash !== '#bosh') await fillSample(db);
  await db.run("INSERT INTO settings (key, value) VALUES ('preview', '1')");
}
