import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { View } from 'react-native';
import { partsOf } from '@/domain/dates';
import { interestGrowth, loanStatus, startForRemaining } from '@/domain/loan';
import { formatShort, groupTyped, parseDecimal, toMinor } from '@/domain/money';
import type { Compounding, Currency, LoanMethod, LoanTerms, WalletWithBalance } from '@/domain/types';
import { useWallets } from '@/hooks/queries';
import { useAction } from '@/hooks/use-action';
import { useToday } from '@/hooks/use-today';
import type { RootStackParams } from '@/navigation/types';
import { createLoan } from '@/services/loan-service';
import { GlassButton, Segmented } from '@/ui/controls';
import { FormScreen } from '@/ui/layout';
import { Field, Footnote, Group, Row } from '@/ui/list';
import { GrowthBars, InstallmentBars, Legend, legends } from '@/ui/loan-charts';
import { DateRow, PickerRow } from '@/ui/pickers';
import { ErrorState, InlineError, LoadingState } from '@/ui/states';
import { card, colors } from '@/ui/theme';
import { Txt } from '@/ui/txt';

const METHODS: readonly { value: LoanMethod; label: string; hint: string }[] = [
  { value: 'annuity', label: 'Teng toʻlov', hint: 'Har oy bir xil summa' },
  { value: 'differential', label: 'Kamayib boruvchi', hint: 'Toʻlov oyma-oy kamayadi' },
  { value: 'simple', label: 'Oddiy foiz', hint: 'Oxirida bir marta toʻlanadi' },
  { value: 'compound', label: 'Murakkab foiz', hint: 'Foiz ham qarzga qoʻshiladi' },
];

const PERIODS: readonly { value: Compounding; label: string }[] = [
  { value: 'day', label: 'Har kuni' },
  { value: 'month', label: 'Har oy' },
  { value: 'year', label: 'Har yil' },
];

type LoanAge = 'before' | 'now';
const isCurrency = (value: string): value is Currency => value === 'UZS' || value === 'USD';
const wholeNumber = (text: string): string => text.replace(/\D/g, '').slice(0, 3);

function Preview({ terms, currency }: { terms: LoanTerms; currency: Currency }) {
  const { schedule, futureInterestMinor } = loanStatus(terms);
  const first = schedule[0];
  const last = schedule[schedule.length - 1];
  if (!first || !last) return null;
  const monthly = terms.method === 'annuity' || terms.method === 'differential';
  const main = monthly
    ? { label: terms.method === 'annuity' ? 'Har oy' : 'Birinchi oy', value: first.totalMinor }
    : { label: `${terms.termMonths} oydan keyin`, value: last.totalMinor };
  return (
    <View style={[card, { paddingVertical: 14, paddingHorizontal: 16 }]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginBottom: 10 }}>
        <View style={{ flexShrink: 1 }}>
          <Txt size={14} color={colors.secondary}>{main.label}</Txt>
          <Txt size={24} weight="700" fit>{formatShort(main.value, currency)}</Txt>
        </View>
        <View style={{ flexShrink: 1, alignItems: 'flex-end' }}>
          <Txt size={14} color={colors.secondary}>{monthly ? 'jami foiz' : 'shundan foiz'}</Txt>
          <Txt size={24} weight="700" fit>{formatShort(futureInterestMinor, currency)}</Txt>
        </View>
      </View>
      {monthly ? <InstallmentBars schedule={schedule} height={84} /> : <GrowthBars rows={interestGrowth(terms)} />}
      <View style={{ marginTop: 9 }}><Legend items={monthly ? legends.installments(0) : legends.growth(terms.method === 'compound')} /></View>
      {terms.method === 'differential' ? <Txt size={13} color={colors.secondary} style={{ marginTop: 6 }}>{`Oxirgi oy ${formatShort(last.totalMinor, currency)}`}</Txt> : null}
    </View>
  );
}

interface LoanFormProps {
  wallets: readonly WalletWithBalance[];
  onClose: () => void;
}

function LoanForm({ wallets, onClose }: LoanFormProps) {
  const today = useToday();
  const { run, pending, error, clearError } = useAction();
  const [name, setName] = useState('Kredit');
  const [amount, setAmount] = useState('');
  const [rate, setRate] = useState('');
  const [months, setMonths] = useState('');
  const [method, setMethod] = useState<LoanMethod>('annuity');
  const [compounding, setCompounding] = useState<Compounding>('month');
  const [startOn, setStartOn] = useState(today);
  const [paymentDay, setPaymentDay] = useState('');
  const [age, setAge] = useState<LoanAge>('before');
  const [walletId, setWalletId] = useState(wallets[0]?.id ?? '');
  const [outsideCurrency, setOutsideCurrency] = useState<Currency>('UZS');
  const old = age === 'before';
  const currency = old ? outsideCurrency : (wallets.find((wallet) => wallet.id === walletId)?.currency ?? 'UZS');
  const monthly = method === 'annuity' || method === 'differential';
  const day = Number(paymentDay) || 0;
  // Oldingi kreditda qolgan qarz va qolgan oylar yoziladi, hisob shu kundan boshlanadi
  const from = !old ? startOn : monthly && day >= 1 && day <= 31 ? startForRemaining(today, day) : today;
  const terms: LoanTerms = {
    principalMinor: toMinor(parseDecimal(amount) ?? 0),
    rateMilli: Math.round((parseDecimal(rate) ?? -1) * 1000),
    method,
    compounding,
    termMonths: Number(months) || 0,
    startOn: from,
    paymentDay: monthly ? day : partsOf(from).day,
  };
  const ready = terms.principalMinor > 0 && terms.rateMilli >= 0 && terms.rateMilli <= 1_000_000 && terms.termMonths > 0 && terms.termMonths <= 600 && terms.paymentDay >= 1 && terms.paymentDay <= 31;
  const edit = (setter: (value: string) => void, clean: (text: string) => string) => (text: string): void => {
    clearError();
    setter(clean(text));
  };

  const save = (): void =>
    run(
      (db) => createLoan(db, { ...terms, name, currency, walletId: old ? null : walletId, alreadyPaid: 0 }),
      onClose,
    );

  return (
    <FormScreen title="Kredit qoʻshish" onClose={onClose} right={<GlassButton icon="check" label="Saqlash" tinted disabled={pending} onPress={save} />}>
      <View style={{ gap: 14 }}>
        <Segmented<LoanAge> options={[{ value: 'before', label: 'Oldindan bor' }, { value: 'now', label: 'Hozir oldim' }]} value={age} onChange={setAge} />
        <InlineError message={error} />
        <Group>
          <Field label="Nomi" value={name} onChange={setName} placeholder="Ipoteka" />
          <Field label={`${old ? 'Qolgan qarz' : 'Summa'}, ${currency === 'UZS' ? 'soʻm' : 'dollar'}`} value={amount} onChange={edit(setAmount, groupTyped)} keyboard="decimal-pad" placeholder="12 000 000" />
          <Field label="Yillik foiz, %" value={rate} onChange={edit(setRate, groupTyped)} keyboard="decimal-pad" placeholder="24" />
          <Field label={old ? 'Qolgan oylar' : 'Muddat, oy'} value={months} onChange={edit(setMonths, wholeNumber)} keyboard="number-pad" placeholder="12" />
        </Group>
        <View style={{ gap: 7 }}>
          <Txt size={15} weight="600" color={colors.secondary} heading style={{ paddingHorizontal: 16 }}>Foiz turi</Txt>
          <Group>
            {METHODS.map((item) => (
              <Row key={item.value} title={item.label} subtitle={item.hint} titleWeight={item.value === method ? '600' : '400'} accessory={item.value === method ? 'check' : undefined} onPress={() => setMethod(item.value)} />
            ))}
          </Group>
        </View>
        {method === 'compound' ? <Segmented options={PERIODS} value={compounding} onChange={setCompounding} /> : null}
        {ready ? <Preview terms={terms} currency={currency} /> : null}
        <Group>
          {old ? null : <DateRow title="Olingan kun" value={startOn} max={today} onChange={setStartOn} />}
          {monthly ? <Field label="Toʻlov kuni" value={paymentDay} onChange={edit(setPaymentDay, (text) => wholeNumber(text).slice(0, 2))} keyboard="number-pad" placeholder="5" /> : null}
          {old ? null : <PickerRow title="Qaysi hamyonga tushdi" value={walletId} onChange={setWalletId} options={wallets.map((wallet) => ({ value: wallet.id, label: wallet.name }))} />}
          {old ? (
            <PickerRow title="Valyuta" value={outsideCurrency} onChange={(value) => isCurrency(value) && setOutsideCurrency(value)} options={[{ value: 'UZS', label: 'Soʻm' }, { value: 'USD', label: 'Dollar' }]} />
          ) : null}
        </Group>
        <Footnote>{old ? 'Bankdagi hozirgi qoldiqni yozing, foizini qoʻshmang. Hamyondagi pulingiz oʻzgarmaydi.' : 'Pul hamyonga tushadi, lekin kirimga qoʻshilmaydi.'}</Footnote>
        <Footnote>Bank kunlarni boshqacha sanashi mumkin, keyin har oy raqamini jadvalda almashtirsangiz boʻladi.</Footnote>
      </View>
    </FormScreen>
  );
}

export function LoanFormScreen({ navigation }: NativeStackScreenProps<RootStackParams, 'LoanForm'>) {
  const wallets = useWallets();
  const close = (): void => navigation.goBack();
  if (wallets.status === 'loading') return <FormScreen title="Kredit qoʻshish" onClose={close}><LoadingState /></FormScreen>;
  if (wallets.status === 'error') return <FormScreen title="Kredit qoʻshish" onClose={close}><ErrorState message={wallets.message} onRetry={wallets.retry} /></FormScreen>;
  return <LoanForm wallets={wallets.data} onClose={close} />;
}
