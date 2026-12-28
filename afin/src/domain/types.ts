export type Currency = 'UZS' | 'USD';
export type WalletKind = 'cash' | 'card';

export interface Wallet {
  id: string;
  name: string;
  kind: WalletKind;
  currency: Currency;
  openingMinor: number;
}

export interface WalletWithBalance extends Wallet {
  balanceMinor: number;
  hasEntries: boolean;
}

/** need: zarur toifa, want: xohish toifasi (oy yakuni qoidalari shunga qaraydi) */
export type CategoryNature = 'need' | 'want';

export interface Category {
  id: string;
  name: string;
  icon: string;
  colorFrom: string;
  colorTo: string;
  nature: CategoryNature;
  monthlyLimitMinor: number | null;
  /** Tanlovdan olingan, lekin eski yozuvlarda ko'rinadi */
  deleted: boolean;
}

export type EntryKind = 'income' | 'expense' | 'transfer' | 'debt' | 'loan';
export type Flow = 'in' | 'out' | 'move';

export interface Entry {
  id: string;
  kind: EntryKind;
  flow: Flow;
  amountMinor: number;
  currency: Currency;
  /** null: pul ilovadagi hamyondan o'tmagan (ilovadan oldingi qarz yoki kredit) */
  walletId: string | null;
  toWalletId: string | null;
  toAmountMinor: number | null;
  categoryId: string | null;
  item: string;
  /** Hamyondan summaga qo'shimcha yechilgan komissiya */
  feeMinor: number;
  /** Hamyonga qaytgan keshbek, xarajatni kamaytiradi */
  cashbackMinor: number;
  occurredOn: string;
  debtId: string | null;
  loanId: string | null;
}

export type DebtDirection = 'lent' | 'borrowed';

export interface DebtSummary {
  id: string;
  personId: string;
  personName: string;
  direction: DebtDirection;
  currency: Currency;
  amountMinor: number;
  returnedMinor: number;
  remainingMinor: number;
  openedOn: string;
  dueOn: string | null;
}

export type LoanMethod = 'annuity' | 'differential' | 'simple' | 'compound';
export type Compounding = 'day' | 'month' | 'year';

export interface LoanTerms {
  principalMinor: number;
  /** Yillik foizning mingdan biri: 24% = 24000 */
  rateMilli: number;
  method: LoanMethod;
  compounding: Compounding;
  termMonths: number;
  startOn: string;
  paymentDay: number;
}

export interface Loan extends LoanTerms {
  id: string;
  name: string;
  currency: Currency;
}

export interface LoanPayment {
  id: string;
  /** null: muddatidan oldin to'langan qo'shimcha pul */
  period: number | null;
  paidOn: string;
  principalMinor: number;
  interestMinor: number;
  penaltyMinor: number;
}
