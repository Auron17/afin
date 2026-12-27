import Slider from '@react-native-community/slider';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Platform, View } from 'react-native';
import { dayLabel } from '@/domain/dates';
import { prepaymentEffect } from '@/domain/loan';
import { formatAmount, formatShort } from '@/domain/money';
import type { LoanMethod } from '@/domain/types';
import { useLoan } from '@/hooks/queries';
import { useAction } from '@/hooks/use-action';
import { useToday } from '@/hooks/use-today';
import { useNav, type RootStackParams } from '@/navigation/types';
import { deleteLoan, undoLastPayment, type LoanDetail } from '@/services/loan-service';
import { ConfirmDelete } from '@/ui/confirm-delete';
import { Button, GlassButton } from '@/ui/controls';
import { Header, Screen } from '@/ui/layout';
import { Group, Row } from '@/ui/list';
import { InstallmentBars, Legend, legends } from '@/ui/loan-charts';
import { ErrorState, InlineError, LoadingState } from '@/ui/states';
import { card, colors } from '@/ui/theme';
import { Txt } from '@/ui/txt';

const METHOD_TEXT: Record<LoanMethod, string> = {
  annuity: 'teng toʻlov',
  differential: 'kamayib boruvchi',
  simple: 'oddiy foiz',
  compound: 'murakkab foiz',
};

function EffectTile({ label, value, tone }: { label: string; value: string; tone: 'green' | 'blue' }) {
  const look = tone === 'green' ? { background: '#E4F7E9', label: '#24633A', value: '#12612B' } : { background: '#E4F0FF', label: '#274B7F', value: '#0A4DB0' };
  return (
    <View style={{ flex: 1, backgroundColor: look.background, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 13 }}>
      <Txt size={13} weight="500" color={look.label}>{label}</Txt>
      <Txt size={22} weight="700" color={look.value} fit>{value}</Txt>
    </View>
  );
}

/** Slayder qadami: qoldiqqa qarab yaxlit son */
function sliderStep(balanceMajor: number): number {
  const rough = balanceMajor / 100;
  const power = Math.pow(10, Math.floor(Math.log10(Math.max(1, rough))));
  return [1, 2, 5, 10].map((item) => item * power).find((item) => item >= rough) ?? power;
}

function PrepaymentCard({ detail }: { detail: LoanDetail }) {
  const nav = useNav();
  const today = useToday();
  const { loan, payments, bank, status } = detail;
  const balance = Math.floor(status.remainingPrincipalMinor / 100);
  const step = sliderStep(balance);
  const max = Math.max(step, Math.floor(balance / 2 / step) * step);
  const [extra, setExtra] = useState(() => Math.max(step, Math.round((balance * 0.09) / step) * step));
  const amount = Math.min(extra, max);
  const effect = prepaymentEffect(loan, payments, bank, amount * 100, today);
  return (
    <View style={[card, { paddingHorizontal: 16, paddingTop: 15, paddingBottom: 16 }]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
        <Txt weight="600" heading lines={1} style={{ flexShrink: 1 }}>Muddatidan oldin toʻlasam</Txt>
        <Txt weight="600" color={colors.blue}>{formatShort(amount * 100, loan.currency)}</Txt>
      </View>
      <Slider
        accessibilityLabel="Qoʻshimcha toʻlov"
        style={{ height: 44, marginTop: 2, marginBottom: 4 }}
        minimumValue={step}
        maximumValue={max}
        step={step}
        value={amount}
        onValueChange={setExtra}
        minimumTrackTintColor={colors.blue}
        maximumTrackTintColor="#D9D9DE"
        thumbTintColor={Platform.OS === 'ios' ? colors.surface : colors.blue}
      />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <EffectTile tone="green" label="Foiz tejaladi" value={formatShort(effect.interestSavedMinor, loan.currency)} />
        <EffectTile tone="blue" label="Erta tugaydi" value={effect.monthsSaved > 0 ? `${effect.monthsSaved} oy` : 'Muddat shu'} />
      </View>
      <View style={{ marginTop: 12 }}>
        <Button title="Shuncha toʻladim, yozish" variant="soft" onPress={() => nav.navigate('LoanPayment', { loanId: loan.id, extraMinor: amount * 100 })} />
      </View>
    </View>
  );
}

function LoanBody({ detail, onDeleted }: { detail: LoanDetail; onDeleted: () => void }) {
  const nav = useNav();
  const today = useToday();
  const { run, pending, error } = useAction();
  const { loan, status, payments } = detail;
  const monthly = loan.method === 'annuity' || loan.method === 'differential';
  const last = payments[payments.length - 1];
  const { next } = status;
  return (
    <View style={{ gap: 14, marginTop: 14 }}>
      <View style={[card, { padding: 16 }]}>
        <Txt size={15} color={colors.secondary}>Qolgan asosiy qarz</Txt>
        <Txt size={36} weight="700" fit>
          {formatAmount(status.remainingPrincipalMinor, loan.currency)}
          <Txt size={18} weight="600" color={colors.secondary}>{loan.currency === 'UZS' ? ' soʻm' : ' dollar'}</Txt>
        </Txt>
        <Txt size={15} color={colors.secondary} style={{ marginTop: 2 }}>
          {`${formatShort(loan.principalMinor, loan.currency)} dan, yillik ${String(loan.rateMilli / 1000).replace('.', ',')}%, ${METHOD_TEXT[loan.method]}`}
        </Txt>
        {monthly && status.schedule.length > 0 ? (
          <View style={{ marginTop: 16, gap: 10 }}>
            <InstallmentBars schedule={status.schedule} />
            <Legend items={legends.installments(status.paidPeriods)} />
          </View>
        ) : null}
      </View>

      {next ? (
        <Group>
          <Row title={monthly ? 'Keyingi toʻlov' : 'Oxirida toʻlanadi'} subtitle={next.dueOn < today ? `${dayLabel(next.dueOn, today)}, kechikdi` : dayLabel(next.dueOn, today)} value={formatShort(next.totalMinor, loan.currency)} valueColor={colors.label} valueWeight="700" titleWeight="500" height={58} />
          <Row title="Asosiy qarzga" value={formatShort(next.principalMinor, loan.currency)} height={44} />
          <Row title="Foizga" value={formatShort(next.interestMinor, loan.currency)} height={44} />
          {monthly ? <Row title="Toʻlov jadvali" accessory="forward" height={48} onPress={() => nav.navigate('LoanSchedule', { loanId: loan.id })} /> : null}
        </Group>
      ) : (
        <Group><Row title="Kredit toʻliq yopilgan" titleColor={colors.green} titleWeight="600" /></Group>
      )}

      {next && status.remainingPrincipalMinor >= 1_000_00 ? <PrepaymentCard key={status.remainingPrincipalMinor} detail={detail} /> : null}

      <InlineError message={error} />
      {last ? (
        <ConfirmDelete
          key={last.id}
          title="Oxirgi toʻlovni bekor qilish"
          question={`${dayLabel(last.paidOn, today)} kungi ${formatShort(last.principalMinor + last.interestMinor + last.penaltyMinor, loan.currency)} toʻlov oʻchadi.`}
          pending={pending}
          onConfirm={() => run((db) => undoLastPayment(db, loan.id))}
        />
      ) : null}
      <ConfirmDelete title="Kreditni oʻchirish" question="Kredit va hamma toʻlovi oʻchadi, hamyon qoldigʻi qaytadi." pending={pending} onConfirm={() => run((db) => deleteLoan(db, loan.id), onDeleted)} />
    </View>
  );
}

export function LoanScreen({ navigation, route }: NativeStackScreenProps<RootStackParams, 'Loan'>) {
  const { id } = route.params;
  const loan = useLoan(id);
  return (
    <Screen footer={loan.data?.status.next ? <Button title="Toʻlovni yozish" onPress={() => navigation.navigate('LoanPayment', { loanId: id })} /> : undefined}>
      <Header
        title={loan.data?.loan.name ?? 'Kredit'}
        left={<GlassButton icon="back" label="Orqaga" onPress={() => navigation.goBack()} />}
        right={<GlassButton icon="plus" label="Kredit qoʻshish" color={colors.blue} onPress={() => navigation.navigate('LoanForm')} />}
      />
      {loan.status === 'loading' ? <LoadingState /> : null}
      {loan.status === 'error' ? <ErrorState message={loan.message} onRetry={loan.retry} /> : null}
      {loan.status === 'success' ? <LoanBody detail={loan.data} onDeleted={() => navigation.goBack()} /> : null}
    </Screen>
  );
}
