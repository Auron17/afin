import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { View } from 'react-native';
import { dayLabel } from '@/domain/dates';
import { formatShort } from '@/domain/money';
import { useLoan } from '@/hooks/queries';
import { useToday } from '@/hooks/use-today';
import type { RootStackParams } from '@/navigation/types';
import { GlassButton } from '@/ui/controls';
import { Icon } from '@/ui/icon';
import { Header, Screen } from '@/ui/layout';
import { Footnote, Group, Row } from '@/ui/list';
import { ErrorState, LoadingState } from '@/ui/states';
import { colors } from '@/ui/theme';
import { Txt } from '@/ui/txt';

export function LoanScheduleScreen({ navigation, route }: NativeStackScreenProps<RootStackParams, 'LoanSchedule'>) {
  const { loanId } = route.params;
  const today = useToday();
  const loan = useLoan(loanId);
  return (
    <Screen>
      <Header title="Toʻlov jadvali" left={<GlassButton icon="back" label="Orqaga" onPress={() => navigation.goBack()} />} />
      {loan.status === 'loading' ? <LoadingState /> : null}
      {loan.status === 'error' ? <ErrorState message={loan.message} onRetry={loan.retry} /> : null}
      {loan.status === 'success' ? (
        <View style={{ gap: 10, marginTop: 14 }}>
          <Footnote>Bank jadvalidagi raqam boshqacha boʻlsa, oyni bosib almashtiring. Qolgan oylar qayta hisoblanadi.</Footnote>
          <Group inset={58}>
            {loan.data.status.schedule.map((row) => {
              const paid = row.state === 'paid';
              const { currency } = loan.data.loan;
              return (
                <Row
                  key={row.period}
                  title={dayLabel(row.dueOn, today)}
                  subtitle={`shundan foiz ${formatShort(row.interestMinor, currency)}`}
                  value={formatShort(row.totalMinor, currency)}
                  valueColor={paid ? colors.secondary : row.state === 'bank' ? colors.blue : colors.label}
                  valueWeight="600"
                  height={58}
                  icon={
                    <View style={{ width: 30, alignItems: 'center' }}>
                      {paid ? <Icon name="ok" size={22} color="#34C759" /> : <Txt size={15} color={colors.secondary}>{String(row.period)}</Txt>}
                    </View>
                  }
                  onPress={paid ? undefined : () => navigation.navigate('BankTotal', { loanId, period: row.period })}
                />
              );
            })}
          </Group>
          <Footnote>Koʻk raqam bank jadvalidan kiritilgan.</Footnote>
        </View>
      ) : null}
    </Screen>
  );
}
