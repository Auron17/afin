import { Pressable, View } from 'react-native';
import { dayLabel } from '@/domain/dates';
import { formatAmount, formatShort } from '@/domain/money';
import type { Currency, DebtDirection, DebtSummary } from '@/domain/types';
import { useDebts, useLoans } from '@/hooks/queries';
import { useToday } from '@/hooks/use-today';
import { useNav } from '@/navigation/types';
import type { LoanDetail } from '@/services/loan-service';
import { GlassButton } from '@/ui/controls';
import { Avatar } from '@/ui/icon';
import { Header, Screen } from '@/ui/layout';
import { Footnote, Group, Row, SectionTitle } from '@/ui/list';
import { Progress } from '@/ui/progress';
import { ErrorState, LoadingState } from '@/ui/states';
import { card, colors } from '@/ui/theme';
import { Txt } from '@/ui/txt';

const totalText = (debts: readonly DebtSummary[]): string =>
  (['UZS', 'USD'] satisfies Currency[])
    .map((currency) => ({ currency, sum: debts.filter((debt) => debt.currency === currency).reduce((sum, debt) => sum + debt.remainingMinor, 0) }))
    .filter((row) => row.sum > 0)
    .map((row) => formatShort(row.sum, row.currency))
    .join(' va ');

function dueText(debt: DebtSummary, today: string): string {
  if (!debt.dueOn) return `${dayLabel(debt.openedOn, today)}, muddatsiz`;
  if (debt.dueOn < today) return `${dayLabel(debt.dueOn, today)} edi, muddati oʻtgan`;
  return debt.dueOn === today ? 'Bugun qaytarilishi kerak' : `${dayLabel(debt.dueOn, today)}gacha`;
}

interface DebtSectionProps {
  title: string;
  direction: DebtDirection;
  debts: readonly DebtSummary[];
  today: string;
}

function DebtSection({ title, direction, debts, today }: DebtSectionProps) {
  const nav = useNav();
  const open = debts.filter((debt) => debt.direction === direction && debt.remainingMinor > 0);
  return (
    <View style={{ gap: 8 }}>
      <SectionTitle title={title} trailing={open.length > 0 ? <Txt size={20} weight="700" color={direction === 'lent' ? colors.green : colors.label}>{totalText(open)}</Txt> : undefined} />
      {open.length === 0 ? (
        <Group><Row title={direction === 'lent' ? 'Hech kimda qarzingiz yoʻq' : 'Hech kimdan qarz emassiz'} titleColor={colors.secondary} /></Group>
      ) : (
        <Group inset={70}>
          {open.map((debt) => (
            <View key={debt.id}>
              <Row
                title={debt.personName}
                titleWeight="500"
                subtitle={dueText(debt, today)}
                value={formatShort(debt.remainingMinor, debt.currency)}
                valueColor={colors.label}
                valueWeight="600"
                height={66}
                icon={<Avatar name={debt.personName} size={42} />}
                onPress={() => nav.navigate('Debt', { id: debt.id })}
              />
              {debt.returnedMinor > 0 ? <View style={{ marginLeft: 70, marginRight: 16, marginBottom: 14 }}><Progress share={debt.returnedMinor / debt.amountMinor} /></View> : null}
            </View>
          ))}
        </Group>
      )}
    </View>
  );
}

function LoanCard({ detail, today }: { detail: LoanDetail; today: string }) {
  const nav = useNav();
  const { loan, status } = detail;
  const monthly = loan.method === 'annuity' || loan.method === 'differential';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${loan.name}, qolgan asosiy qarz ${formatShort(status.remainingPrincipalMinor, loan.currency)}`}
      onPress={() => nav.navigate('Loan', { id: loan.id })}
      style={({ pressed }) => [card, { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16, opacity: pressed ? 0.8 : 1 }]}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
        <Txt size={15} color={colors.secondary} lines={1} style={{ flexShrink: 1 }}>{loan.name === 'Kredit' ? 'Qolgan asosiy qarz' : `${loan.name}, asosiy qarz`}</Txt>
        <Txt size={15} color={colors.secondary}>{monthly ? `${loan.termMonths} oydan ${status.paidPeriods} tasi` : `${loan.termMonths} oy`}</Txt>
      </View>
      <Txt size={28} weight="700" fit style={{ marginTop: 2 }}>
        {formatAmount(status.remainingPrincipalMinor, loan.currency)}
        <Txt size={15} weight="600" color={colors.secondary}>{loan.currency === 'UZS' ? ' soʻm' : ' dollar'}</Txt>
      </Txt>
      {monthly && loan.termMonths <= 60 ? (
        <View style={{ flexDirection: 'row', gap: loan.termMonths > 30 ? 1.5 : 3, marginTop: 11 }}>
          {Array.from({ length: loan.termMonths }, (_, index) => (
            <View key={index} style={{ flex: 1, height: 10, borderRadius: 3, backgroundColor: index < status.paidPeriods ? colors.blue : '#D5E6FF' }} />
          ))}
        </View>
      ) : null}
      {monthly && loan.termMonths > 60 ? <View style={{ marginTop: 11 }}><Progress share={status.paidPeriods / loan.termMonths} color={colors.blue} /></View> : null}
      {status.next ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10, marginTop: 11 }}>
          <Txt size={15} color={status.next.dueOn < today ? '#C40D23' : colors.label}>{`${status.next.dueOn < today ? 'Kechikkan toʻlov' : 'Keyingi toʻlov'} ${dayLabel(status.next.dueOn, today)}`}</Txt>
          <Txt size={15} weight="600">{formatShort(status.next.totalMinor, loan.currency)}</Txt>
        </View>
      ) : (
        <Txt size={15} color={colors.green} style={{ marginTop: 11 }}>Toʻliq yopilgan</Txt>
      )}
    </Pressable>
  );
}

export function DebtsScreen() {
  const nav = useNav();
  const today = useToday();
  const debts = useDebts();
  const loans = useLoans();
  const failed = [debts, loans].find((query) => query.status === 'error');
  const closed = debts.data?.filter((debt) => debt.remainingMinor <= 0) ?? [];
  return (
    <Screen tabs>
      <Header right={<GlassButton icon="plus" label="Qarz qoʻshish" color={colors.blue} onPress={() => nav.navigate('Entry', { mode: 'debt' })} />} />
      <Txt size={34} weight="700" heading style={{ marginTop: 2, marginHorizontal: 4, marginBottom: 14 }}>Qarz</Txt>
      {failed?.status === 'error' ? <ErrorState message={failed.message} onRetry={failed.retry} /> : null}
      {debts.status === 'loading' || loans.status === 'loading' ? <LoadingState /> : null}
      {debts.status === 'success' && loans.status === 'success' ? (
        <View style={{ gap: 20 }}>
          <DebtSection title="Menga qaytadi" direction="lent" debts={debts.data} today={today} />
          <DebtSection title="Men qaytaraman" direction="borrowed" debts={debts.data} today={today} />
          <View style={{ gap: 8 }}>
            <SectionTitle
              title="Kredit"
              trailing={
                <Pressable accessibilityRole="button" hitSlop={12} onPress={() => nav.navigate('LoanForm')}>
                  <Txt weight="500" color={colors.blue}>Qoʻshish</Txt>
                </Pressable>
              }
            />
            {loans.data.length === 0 ? <Group><Row title="Kredit qoʻshilmagan" titleColor={colors.secondary} /></Group> : null}
            {loans.data.map((detail) => <LoanCard key={detail.loan.id} detail={detail} today={today} />)}
          </View>
          {closed.length > 0 ? (
            <View style={{ gap: 8 }}>
              <SectionTitle title="Yopilgan qarzlar" />
              <Group inset={66}>
                {closed.map((debt) => (
                  <Row key={debt.id} title={debt.personName} subtitle={debt.direction === 'lent' ? 'Sizga qaytardi' : 'Siz qaytardingiz'} value={formatShort(debt.amountMinor, debt.currency)} height={58}
                    icon={<Avatar name={debt.personName} />} onPress={() => nav.navigate('Debt', { id: debt.id })} />
                ))}
              </Group>
              <Footnote>Yopilgan qarz sof holatga kirmaydi.</Footnote>
            </View>
          ) : null}
        </View>
      ) : null}
    </Screen>
  );
}
