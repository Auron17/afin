import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { View } from 'react-native';
import { amountTextToMinor, minorToAmountText, pressAmountKey } from '@/domain/amount-input';
import type { DebtSummary, WalletWithBalance } from '@/domain/types';
import { useDebt, useWallets } from '@/hooks/queries';
import { useAction } from '@/hooks/use-action';
import { useToday } from '@/hooks/use-today';
import type { RootStackParams } from '@/navigation/types';
import { repayDebt } from '@/services/debt-service';
import { AmountDisplay } from '@/ui/amount-display';
import { Keypad } from '@/ui/keypad';
import { FormScreen } from '@/ui/layout';
import { Footnote, Group } from '@/ui/list';
import { DateRow, PickerRow } from '@/ui/pickers';
import { ErrorState, InlineError, LoadingState } from '@/ui/states';

interface RepayFormProps {
  debt: DebtSummary;
  wallets: readonly WalletWithBalance[];
  onClose: () => void;
}

function RepayForm({ debt, wallets, onClose }: RepayFormProps) {
  const today = useToday();
  const { run, pending, error, clearError } = useAction();
  const suitable = wallets.filter((wallet) => wallet.currency === debt.currency);
  // Qolgan qarz oldindan yozilib turadi, birinchi bosilgan raqam uni almashtiradi
  const [amount, setAmount] = useState(minorToAmountText(debt.remainingMinor));
  const [fresh, setFresh] = useState(true);
  const [walletId, setWalletId] = useState(suitable[0]?.id ?? '');
  const [date, setDate] = useState(today);
  const lent = debt.direction === 'lent';
  return (
    <FormScreen
      title={lent ? `${debt.personName} qaytardi` : 'Qarzimni qaytardim'}
      onClose={onClose}
      footer={
        <>
          <InlineError message={error} />
          <Keypad
            pending={pending}
            onSave={() => run((db) => repayDebt(db, { debtId: debt.id, amountMinor: amountTextToMinor(amount), walletId, occurredOn: date }), onClose)}
            onKey={(key) => {
              clearError();
              setAmount((text) => pressAmountKey(fresh && key !== 'delete' ? '' : text, key));
              setFresh(false);
            }}
          />
        </>
      }
    >
      <View style={{ marginBottom: 14 }}><AmountDisplay text={amount} currency={debt.currency} /></View>
      <Group>
        <PickerRow title={lent ? 'Qaysi hamyonga' : 'Qaysi hamyondan'} value={walletId} onChange={setWalletId} placeholder={debt.currency === 'USD' ? 'Dollar hamyoni yoʻq' : 'Tanlanmagan'} options={suitable.map((wallet) => ({ value: wallet.id, label: wallet.name }))} />
        <DateRow title="Sana" value={date} min={debt.openedOn} max={today} onChange={setDate} />
      </Group>
      <View style={{ marginTop: 7 }}><Footnote>{lent ? 'Kirimga qoʻshilmaydi, bu oʻz pulingiz.' : 'Xarajatga qoʻshilmaydi, qarzingiz kamayadi.'}</Footnote></View>
    </FormScreen>
  );
}

export function RepayScreen({ navigation, route }: NativeStackScreenProps<RootStackParams, 'Repay'>) {
  const debt = useDebt(route.params.debtId);
  const wallets = useWallets();
  const close = (): void => navigation.goBack();
  const failed = [debt, wallets].find((query) => query.status === 'error');
  if (failed?.status === 'error') return <FormScreen title="Qarz" onClose={close}><ErrorState message={failed.message} onRetry={failed.retry} /></FormScreen>;
  if (debt.status !== 'success' || wallets.status !== 'success') return <FormScreen title="Qarz" onClose={close}><LoadingState /></FormScreen>;
  return <RepayForm debt={debt.data.debt} wallets={wallets.data} onClose={close} />;
}
