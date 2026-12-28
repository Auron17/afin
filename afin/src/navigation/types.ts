import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useNavigation, type NavigatorScreenParams } from '@react-navigation/native';

export type EntryMode = 'expense' | 'income' | 'debt' | 'loan';

export type RootStackParams = {
  Tabs: NavigatorScreenParams<TabParams> | undefined;
  Entry: { id?: string; mode?: EntryMode };
  Transfer: { id?: string };
  Wallets: undefined;
  Profile: undefined;
  Changes: undefined;
  WalletForm: { id?: string };
  Categories: undefined;
  CategoryForm: { id?: string };
  Debt: { id: string };
  Repay: { debtId: string };
  Loan: { id: string };
  LoanForm: undefined;
  LoanPayment: { loanId: string; extraMinor?: number };
  LoanSchedule: { loanId: string };
  BankTotal: { loanId: string; period: number };
  MonthReview: { month: string };
};

export type TabParams = {
  Overview: undefined;
  History: undefined;
  Report: undefined;
  Debts: undefined;
};

export const useNav = () => useNavigation<NativeStackNavigationProp<RootStackParams>>();
