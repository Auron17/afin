import type { Db } from '@/db/driver';
import { monthOf, monthStart } from '@/domain/dates';
import type { Currency, WalletWithBalance } from '@/domain/types';
import { listDebts } from './debt-service';
import { listLoans } from './loan-service';
import { listWallets } from './wallet-service';

export interface Totals {
  walletsMinor: number;
  owedToMeMinor: number;
  iOweMinor: number;
  loansMinor: number;
  netMinor: number;
}

export interface Overview {
  wallets: WalletWithBalance[];
  totals: Record<Currency, Totals>;
  incomeMinor: number;
  spentMinor: number;
  todayMinor: number;
  daily: { date: string; amountMinor: number }[];
  hasEntries: boolean;
}

const sum = <T>(items: readonly T[], pick: (item: T) => number): number => items.reduce((total, item) => total + pick(item), 0);

/** Sof holat = hamyonlar + menga qarzlar − mening qarzlarim − kredit qoldig'i. Har valyuta alohida. */
export async function loadTotals(db: Db): Promise<Pick<Overview, 'wallets' | 'totals'>> {
  const [wallets, debts, loans] = [await listWallets(db), await listDebts(db), await listLoans(db)];
  const totalsFor = (currency: Currency): Totals => {
    const own = debts.filter((debt) => debt.currency === currency);
    const walletsMinor = sum(wallets.filter((wallet) => wallet.currency === currency), (wallet) => wallet.balanceMinor);
    const owedToMeMinor = sum(own.filter((debt) => debt.direction === 'lent'), (debt) => debt.remainingMinor);
    const iOweMinor = sum(own.filter((debt) => debt.direction === 'borrowed'), (debt) => debt.remainingMinor);
    const loansMinor = sum(loans.filter((item) => item.loan.currency === currency), (item) => item.status.remainingPrincipalMinor);
    return { walletsMinor, owedToMeMinor, iOweMinor, loansMinor, netMinor: walletsMinor + owedToMeMinor - iOweMinor - loansMinor };
  };
  return { wallets, totals: { UZS: totalsFor('UZS'), USD: totalsFor('USD') } };
}

export async function loadOverview(db: Db, today: string): Promise<Overview> {
  const base = await loadTotals(db);
  const from = monthStart(monthOf(today));
  const income = await db.first<{ total: number }>(
    "SELECT COALESCE(SUM(amount_minor), 0) AS total FROM entries WHERE kind = 'income' AND currency = 'UZS' AND deleted_at IS NULL AND occurred_on BETWEEN ? AND ?",
    [from, today],
  );
  const daily = await db.all<{ date: string; amountMinor: number }>(
    "SELECT occurred_on AS date, SUM(amount_minor) AS amountMinor FROM spending WHERE currency = 'UZS' AND occurred_on BETWEEN ? AND ? GROUP BY occurred_on ORDER BY occurred_on",
    [from, today],
  );
  const any = await db.first<{ found: number }>('SELECT EXISTS (SELECT 1 FROM entries WHERE deleted_at IS NULL) AS found');
  return {
    ...base,
    incomeMinor: income?.total ?? 0,
    spentMinor: sum(daily, (day) => day.amountMinor),
    todayMinor: daily.find((day) => day.date === today)?.amountMinor ?? 0,
    daily,
    hasEntries: (any?.found ?? 0) > 0,
  };
}
