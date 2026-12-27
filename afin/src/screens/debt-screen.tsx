import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { View } from 'react-native';
import { dayLabel } from '@/domain/dates';
import { formatAmount, formatShort } from '@/domain/money';
import type { DebtSummary } from '@/domain/types';
import { useDebt } from '@/hooks/queries';
import { useAction } from '@/hooks/use-action';
import { useToday } from '@/hooks/use-today';
import type { RootStackParams } from '@/navigation/types';
import { deleteDebt, deleteRepayment, setDebtDue, type RepaymentRow } from '@/services/debt-service';
import { ConfirmDelete } from '@/ui/confirm-delete';
import { Button, GlassButton } from '@/ui/controls';
import { Avatar } from '@/ui/icon';
import { Header, Screen } from '@/ui/layout';
import { Group, Row, SectionTitle } from '@/ui/list';
import { DateRow } from '@/ui/pickers';
import { Progress } from '@/ui/progress';
import { ErrorState, InlineError, LoadingState } from '@/ui/states';
import { card, colors } from '@/ui/theme';
import { Txt } from '@/ui/txt';

interface DebtBodyProps {
  debt: DebtSummary;
  repayments: readonly RepaymentRow[];
  onDeleted: () => void;
}

function DebtBody({ debt, repayments, onDeleted }: DebtBodyProps) {
  const today = useToday();
  const { run, pending, error } = useAction();
  const lent = debt.direction === 'lent';
  const latest = repayments[0];
  return (
    <View style={{ gap: 14, marginTop: 14 }}>
      <View style={[card, { padding: 16, gap: 4 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Avatar name={debt.personName} size={48} />
          <View style={{ flex: 1 }}>
            <Txt size={15} color={colors.secondary}>{lent ? 'Menga qaytadi' : 'Men qaytaraman'}</Txt>
            <Txt size={30} weight="700" fit>
              {formatAmount(debt.remainingMinor, debt.currency)}
              <Txt size={16} weight="600" color={colors.secondary}>{debt.currency === 'UZS' ? ' soʻm' : ' dollar'}</Txt>
            </Txt>
          </View>
        </View>
        {debt.returnedMinor > 0 ? (
          <View style={{ gap: 7, marginTop: 8 }}>
            <Progress share={debt.returnedMinor / debt.amountMinor} />
            <Txt size={13} color={colors.secondary}>{`${formatShort(debt.amountMinor, debt.currency)} dan ${formatShort(debt.returnedMinor, debt.currency)} qaytdi`}</Txt>
          </View>
        ) : null}
      </View>
      <Group>
        <Row title={lent ? 'Berilgan kun' : 'Olingan kun'} value={dayLabel(debt.openedOn, today)} height={48} />
        <DateRow title="Qachongacha" value={debt.dueOn} min={debt.openedOn} onChange={(iso) => run((db) => setDebtDue(db, debt.id, iso))} onClear={() => run((db) => setDebtDue(db, debt.id, null))} />
      </Group>
      <InlineError message={error} />
      {repayments.length > 0 ? (
        <View style={{ gap: 8 }}>
          <SectionTitle title="Qaytarilgan pul" />
          <Group>
            {repayments.map((row) => (
              <Row key={row.id} title={dayLabel(row.occurredOn, today)} subtitle={row.walletName ?? undefined} value={formatShort(row.amountMinor, debt.currency)} valueColor={colors.label} valueWeight="600" height={56} />
            ))}
          </Group>
          {latest ? (
            <ConfirmDelete key={latest.id} title="Oxirgi qaytarishni bekor qilish" question={`${formatShort(latest.amountMinor, debt.currency)} qaytarilgani oʻchadi.`} pending={pending} onConfirm={() => run((db) => deleteRepayment(db, latest.id))} />
          ) : null}
        </View>
      ) : null}
      <ConfirmDelete title="Qarzni oʻchirish" question="Qarz va unga bogʻliq hamma yozuv oʻchadi, hamyon qoldigʻi qaytadi." pending={pending} onConfirm={() => run((db) => deleteDebt(db, debt.id), onDeleted)} />
    </View>
  );
}

export function DebtScreen({ navigation, route }: NativeStackScreenProps<RootStackParams, 'Debt'>) {
  const query = useDebt(route.params.id);
  const open = query.status === 'success' && query.data.debt.remainingMinor > 0 ? query.data.debt : null;
  return (
    <Screen footer={open ? <Button title={open.direction === 'lent' ? 'Pul qaytdi' : 'Pul qaytardim'} onPress={() => navigation.navigate('Repay', { debtId: open.id })} /> : undefined}>
      <Header title={query.data?.debt.personName ?? 'Qarz'} left={<GlassButton icon="back" label="Orqaga" onPress={() => navigation.goBack()} />} />
      {query.status === 'loading' ? <LoadingState /> : null}
      {query.status === 'error' ? <ErrorState message={query.message} onRetry={query.retry} /> : null}
      {query.status === 'success' ? <DebtBody debt={query.data.debt} repayments={query.data.repayments} onDeleted={() => navigation.goBack()} /> : null}
    </Screen>
  );
}
