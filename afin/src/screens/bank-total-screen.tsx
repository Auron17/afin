import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { View } from 'react-native';
import { amountTextToMinor, minorToAmountText, pressAmountKey } from '@/domain/amount-input';
import { dayLabel } from '@/domain/dates';
import type { Installment } from '@/domain/loan';
import type { Loan } from '@/domain/types';
import { useLoan } from '@/hooks/queries';
import { useAction } from '@/hooks/use-action';
import { useToday } from '@/hooks/use-today';
import type { RootStackParams } from '@/navigation/types';
import { setBankTotal } from '@/services/loan-service';
import { AmountDisplay } from '@/ui/amount-display';
import { Button } from '@/ui/controls';
import { Keypad } from '@/ui/keypad';
import { FormScreen } from '@/ui/layout';
import { Footnote } from '@/ui/list';
import { ErrorState, InlineError, LoadingState } from '@/ui/states';
import { colors } from '@/ui/theme';
import { Txt } from '@/ui/txt';

interface BankTotalFormProps {
  loan: Loan;
  row: Installment;
  onClose: () => void;
}

function BankTotalForm({ loan, row, onClose }: BankTotalFormProps) {
  const today = useToday();
  const { run, pending, error, clearError } = useAction();
  const [amount, setAmount] = useState(minorToAmountText(Math.round(row.totalMinor / 100) * 100));
  const [fresh, setFresh] = useState(true);
  return (
    <FormScreen
      title="Bank raqami"
      onClose={onClose}
      footer={
        <>
          <InlineError message={error} />
          <Keypad
            pending={pending}
            onSave={() => run((db) => setBankTotal(db, loan.id, row.period, amountTextToMinor(amount)), onClose)}
            onKey={(key) => {
              clearError();
              setAmount((text) => pressAmountKey(fresh && key !== 'delete' ? '' : text, key));
              setFresh(false);
            }}
          />
        </>
      }
    >
      <Txt size={15} color={colors.secondary} align="center">{`${dayLabel(row.dueOn, today)} toʻlovi`}</Txt>
      <View style={{ marginBottom: 12 }}><AmountDisplay text={amount} currency={loan.currency} /></View>
      <Footnote>Bankning toʻlov jadvalidagi shu oyning jami summasini yozing.</Footnote>
      {row.state === 'bank' ? (
        <View style={{ marginTop: 14 }}><Button title="Oʻzimizning hisobga qaytarish" variant="plain" pending={pending} onPress={() => run((db) => setBankTotal(db, loan.id, row.period, null), onClose)} /></View>
      ) : null}
    </FormScreen>
  );
}

export function BankTotalScreen({ navigation, route }: NativeStackScreenProps<RootStackParams, 'BankTotal'>) {
  const loan = useLoan(route.params.loanId);
  const close = (): void => navigation.goBack();
  if (loan.status === 'loading') return <FormScreen title="Bank raqami" onClose={close}><LoadingState /></FormScreen>;
  if (loan.status === 'error') return <FormScreen title="Bank raqami" onClose={close}><ErrorState message={loan.message} onRetry={loan.retry} /></FormScreen>;
  const row = loan.data.status.schedule.find((item) => item.period === route.params.period);
  if (!row) return <FormScreen title="Bank raqami" onClose={close}><ErrorState message="Bu oy jadvalda yoʻq." /></FormScreen>;
  return <BankTotalForm loan={loan.data.loan} row={row} onClose={close} />;
}
