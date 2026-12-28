import type { ReportPeriod } from '@/domain/report';
import { listCategories, listLearned, listLimits } from '@/services/category-service';
import { listChanges } from '@/services/change-service';
import { getDebt, listDebts, listPeople, listRepayments } from '@/services/debt-service';
import { getEntry, listHistory, type HistoryFilter } from '@/services/entry-service';
import { getLoan, listLoans } from '@/services/loan-service';
import { loadOverview } from '@/services/overview-service';
import { loadMonthReview, loadReport } from '@/services/report-service';
import { getHideAmounts } from '@/services/settings-service';
import { listWallets } from '@/services/wallet-service';
import { useQuery } from './use-query';
import { useToday } from './use-today';

export const useWallets = () => useQuery('wallets', listWallets);
export const useCategories = () => useQuery('categories', listCategories);
export const useLearned = () => useQuery('learned', listLearned);
export const useHideAmounts = () => useQuery('hide-amounts', getHideAmounts);

export function useOverview() {
  const today = useToday();
  return useQuery(`overview:${today}`, (db) => loadOverview(db, today));
}

export function useLimits() {
  const today = useToday();
  return useQuery(`limits:${today}`, (db) => listLimits(db, today));
}

export const useHistory = (filter: HistoryFilter, search: string) =>
  useQuery(`history:${filter}:${search}`, (db) => listHistory(db, filter, search));

export const useEntry = (id: string | undefined) => useQuery(`entry:${id ?? ''}`, async (db) => (id ? getEntry(db, id) : null));

export const useChanges = () => useQuery('changes', listChanges);
export const useDebts = () => useQuery('debts', listDebts);
export const usePeople = () => useQuery('people', listPeople);
export const useLoans = () => useQuery('loans', listLoans);
export const useLoan = (id: string) => useQuery(`loan:${id}`, (db) => getLoan(db, id));

export const useDebt = (id: string) =>
  useQuery(`debt:${id}`, async (db) => {
    const debt = await getDebt(db, id);
    return { debt, repayments: await listRepayments(db, debt) };
  });

export function useReport(period: ReportPeriod) {
  const today = useToday();
  return useQuery(`report:${period}:${today}`, (db) => loadReport(db, period, today));
}

export function useMonthReview(month: string) {
  const today = useToday();
  return useQuery(`review:${month}:${today}`, (db) => loadMonthReview(db, month, today));
}
