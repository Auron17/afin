import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { View } from 'react-native';
import { amountTextToMinor, minorToAmountText, pressAmountKey } from '@/domain/amount-input';
import { splitPayment } from '@/domain/loan';
import { formatShort, groupTyped, parseDecimal, toMinor } from '@/domain/money';
import type { WalletWithBalance } from '@/domain/types';
import { useLoan, useWallets } from '@/hooks/queries';
import { useAction } from '@/hooks/use-action';
import { useToday } from '@/hooks/use-today';
import type { RootStackParams } from '@/navigation/types';
import { payLoan, type LoanDetail } from '@/services/loan-service';
import { AmountDisplay } from '@/ui/amount-display';
import { Segmented } from '@/ui/controls';
import { Keypad } from '@/ui/keypad';
import { FormScreen } from '@/ui/layout';
import { Field, Footnote, Group } from '@/ui/list';
import { DateRow, PickerRow } from '@/ui/pickers';
import { ErrorState, InlineError, LoadingState } from '@/ui/states';

type PaymentKind = 'regular' | 'extra';

const KINDS: readonly { value: PaymentKind; label: string }[] = [
  { value: 'regular', label: 'Oylik toʻlov' },
  { value: 'extra', label: 'Muddatidan oldin' },
];

interface PaymentFormProps {
  detail: LoanDetail;
  wallets: readonly WalletWithBalance[];
  extraMinor: number | undefined;
  onClose: () => void;
}

function PaymentForm({ detail, wallets, extraMinor, onClose }: PaymentFormProps) {
  const today = useToday();
  const { run, pending, error, clearError } = useAction();
  const { loan, payments, bank, status } = detail;
  const monthly = loan.method === 'annuity' || loan.method === 'differential';
  const due = status.next?.totalMinor ?? 0;
  // Ekranda butun son turadi, tegilmasa tiyinigacha aniq summa yoziladi
  const [kind, setKind] = useState<PaymentKind>(extraMinor === undefined ? 'regular' : 'extra');
  const [amount, setAmount] = useState(minorToAmountText(extraMinor ?? Math.round(due / 100) * 100));
  const [touched, setTouched] = useState(extraMinor !== undefined);
  const [fresh, setFresh] = useState(true);
  const [penalty, setPenalty] = useState('');
  const suitable = wallets.filter((wallet) => wallet.currency === loan.currency);
  const [walletId, setWalletId] = useState((suitable.find((wallet) => wallet.kind === 'card') ?? suitable[0])?.id ?? '');
  const [date, setDate] = useState(today);
  const isPrepayment = kind === 'extra';
  const amountMinor = !touched && !isPrepayment ? due : amountTextToMinor(amount);
  const split = splitPayment(loan, payments, bank, amountMinor, date, isPrepayment);

  const changeKind = (next: PaymentKind): void => {
    setKind(next);
    setTouched(next === 'extra');
    setFresh(true);
    setAmount(next === 'extra' ? minorToAmountText(extraMinor ?? 0) : minorToAmountText(Math.round(due / 100) * 100));
  };

  return (
    <FormScreen
      title="Kredit toʻlovi"
      onClose={onClose}
      footer={
        <>
          <InlineError message={error} />
          <Keypad
            pending={pending}
            onSave={() =>
              run((db) => payLoan(db, { loanId: loan.id, amountMinor, penaltyMinor: toMinor(parseDecimal(penalty) ?? 0), walletId, paidOn: date, isPrepayment }), onClose)
            }
            onKey={(key) => {
              clearError();
              setTouched(true);
              setAmount((text) => pressAmountKey(fresh && key !== 'delete' ? '' : text, key));
              setFresh(false);
            }}
          />
        </>
      }
    >
      {monthly ? <Segmented options={KINDS} value={kind} onChange={changeKind} /> : null}
      <View style={{ marginVertical: 10 }}><AmountDisplay text={amount} currency={loan.currency} /></View>
      <Group>
        <PickerRow title="Hamyon" value={walletId} onChange={setWalletId} placeholder={loan.currency === 'USD' ? 'Dollar hamyoni yoʻq' : 'Tanlanmagan'} options={suitable.map((wallet) => ({ value: wallet.id, label: wallet.name }))} />
        <DateRow title="Sana" value={date} max={today} onChange={setDate} />
        <Field label="Jarima" value={penalty} onChange={(text) => setPenalty(groupTyped(text))} keyboard="decimal-pad" placeholder="yoʻq" />
      </Group>
      <View style={{ marginTop: 7 }}>
        <Footnote>
          {amountMinor > 0
            ? `Foizga ${formatShort(split.interestMinor, loan.currency)}, asosiy qarzga ${formatShort(split.principalMinor, loan.currency)}. Faqat foiz va jarima xarajat boʻladi.`
            : 'Faqat foiz va jarima xarajat boʻladi.'}
        </Footnote>
      </View>
    </FormScreen>
  );
}

export function LoanPaymentScreen({ navigation, route }: NativeStackScreenProps<RootStackParams, 'LoanPayment'>) {
  const loan = useLoan(route.params.loanId);
  const wallets = useWallets();
  const close = (): void => navigation.goBack();
  const failed = [loan, wallets].find((query) => query.status === 'error');
  if (failed?.status === 'error') return <FormScreen title="Kredit toʻlovi" onClose={close}><ErrorState message={failed.message} onRetry={failed.retry} /></FormScreen>;
  if (loan.status !== 'success' || wallets.status !== 'success') return <FormScreen title="Kredit toʻlovi" onClose={close}><LoadingState /></FormScreen>;
  return <PaymentForm detail={loan.data} wallets={wallets.data} extraMinor={route.params.extraMinor} onClose={close} />;
}
