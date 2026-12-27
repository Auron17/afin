import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { amountTextToMinor, minorToAmountText, pressAmountKey } from '@/domain/amount-input';
import { capitalize } from '@/domain/dates';
import { parseExtra } from '@/domain/extra';
import { formatMoney, formatShort, toMinor } from '@/domain/money';
import { parseSpeech } from '@/domain/speech';
import type { Category, Currency, DebtDirection, WalletWithBalance } from '@/domain/types';
import { useCategories, useEntry, useLoans, usePeople, useWallets } from '@/hooks/queries';
import { useAction } from '@/hooks/use-action';
import { useSpeech } from '@/hooks/use-speech';
import { useToday } from '@/hooks/use-today';
import type { EntryMode, RootStackParams } from '@/navigation/types';
import { isPickable, seedCategoryId } from '@/services/category-service';
import { createDebt } from '@/services/debt-service';
import { deleteEntry, saveCashEntry, type HistoryItem } from '@/services/entry-service';
import type { LoanDetail } from '@/services/loan-service';
import { AmountDisplay } from '@/ui/amount-display';
import { CategoryPicker } from '@/ui/category-picker';
import { ConfirmDelete } from '@/ui/confirm-delete';
import { ExtraField } from '@/ui/extra-field';
import { Button, GlassButton, Segmented } from '@/ui/controls';
import { Avatar, Tile } from '@/ui/icon';
import { Keypad } from '@/ui/keypad';
import { FormScreen } from '@/ui/layout';
import { Field, Footnote, Group, Row } from '@/ui/list';
import { DateRow, PickerRow } from '@/ui/pickers';
import { ErrorState, InlineError, LoadingState } from '@/ui/states';
import { colors } from '@/ui/theme';
import { Txt } from '@/ui/txt';
import { VoiceCard } from '@/ui/voice-card';

const CASH_MODES: readonly { value: EntryMode; label: string }[] = [
  { value: 'expense', label: 'Xarajat' },
  { value: 'income', label: 'Kirim' },
];
const MODES: readonly { value: EntryMode; label: string }[] = [...CASH_MODES, { value: 'debt', label: 'Qarz' }, { value: 'loan', label: 'Kredit' }];

const DIRECTIONS: readonly { value: DebtDirection; label: string }[] = [
  { value: 'lent', label: 'Qarz berdim' },
  { value: 'borrowed', label: 'Qarz oldim' },
];

type DebtAge = 'now' | 'before';
const CURRENCIES: readonly { value: Currency; label: string }[] = [
  { value: 'UZS', label: 'Soʻm' },
  { value: 'USD', label: 'Dollar' },
];

interface PeopleChipsProps {
  people: readonly { id: string; name: string }[];
  onPick: (name: string) => void;
}

function PeopleChips({ people, onPick }: PeopleChipsProps) {
  if (people.length === 0) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -20, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
      {people.map((person) => (
        <Pressable key={person.id} accessibilityRole="button" onPress={() => onPick(person.name)} style={{ height: 44, borderRadius: 22, backgroundColor: colors.fill, flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 7, paddingRight: 14 }}>
          <Avatar name={person.name} size={30} />
          <Txt size={15} weight="500">{person.name}</Txt>
        </Pressable>
      ))}
    </ScrollView>
  );
}

function LoanChoices({ loans, onPay, onCreate }: { loans: readonly LoanDetail[]; onPay: (id: string) => void; onCreate: () => void }) {
  const open = loans.filter((item) => item.status.next !== null);
  return (
    <View style={{ gap: 14, marginTop: 18 }}>
      {open.length > 0 ? (
        <View style={{ gap: 7 }}>
          <Txt size={15} weight="600" color={colors.secondary} heading style={{ paddingHorizontal: 16 }}>Toʻlovni yozish</Txt>
          <Group inset={66}>
            {open.map(({ loan, status }) => (
              <Row key={loan.id} title={loan.name} subtitle="Keyingi toʻlov" value={formatShort(status.next?.totalMinor ?? 0, loan.currency)} valueColor={colors.label} valueWeight="600" height={60}
                icon={<Tile icon="percent" from="#8A80FA" to="#5B4FE0" />} accessory="forward" onPress={() => onPay(loan.id)} />
            ))}
          </Group>
        </View>
      ) : (
        <Footnote>Kreditingiz boʻlsa, hozir qancha qolganini bir marta kiriting. Oylik toʻlov va foizni ilova oʻzi hisoblaydi.</Footnote>
      )}
      <Button title="Kredit qoʻshish" variant={open.length > 0 ? 'soft' : 'primary'} onPress={onCreate} />
    </View>
  );
}

interface EntryFormProps {
  entry: HistoryItem | null;
  initialMode: EntryMode;
  wallets: readonly WalletWithBalance[];
  categories: readonly Category[];
  people: readonly { id: string; name: string }[];
  loans: readonly LoanDetail[];
  onClose: () => void;
  onPayLoan: (id: string) => void;
  onCreateLoan: () => void;
}

function EntryForm({ entry, initialMode, wallets, categories, people, loans, onClose, onPayLoan, onCreateLoan }: EntryFormProps) {
  const today = useToday();
  const { run, pending, error, clearError } = useAction();
  const [mode, setMode] = useState<EntryMode>(entry ? (entry.kind === 'income' ? 'income' : 'expense') : initialMode);
  const [amount, setAmount] = useState(entry ? minorToAmountText(entry.amountMinor) : '');
  const [item, setItem] = useState(entry?.item ?? '');
  const [categoryId, setCategoryId] = useState<string | null>(entry?.categoryId ?? null);
  const [walletId, setWalletId] = useState(entry?.walletId ?? wallets[0]?.id ?? '');
  const [date, setDate] = useState(entry?.occurredOn ?? today);
  const [direction, setDirection] = useState<DebtDirection>('lent');
  const [person, setPerson] = useState('');
  const [outside, setOutside] = useState(false);
  const [dueOn, setDueOn] = useState<string | null>(null);
  const [oldCurrency, setOldCurrency] = useState<Currency>('UZS');
  const walletCurrency = wallets.find((wallet) => wallet.id === walletId)?.currency ?? 'UZS';
  const currency = mode === 'debt' && outside ? oldCurrency : walletCurrency;
  const [fee, setFee] = useState(entry ? minorToAmountText(entry.feeMinor) : '');
  const [cashback, setCashback] = useState(entry ? minorToAmountText(entry.cashbackMinor) : '');
  const amountMinor = amountTextToMinor(amount);
  const byCard = wallets.find((wallet) => wallet.id === walletId)?.kind === 'card';
  // Naqd pulda komissiya ham, keshbek ham bo'lmaydi, shuning uchun qatorlar kartada chiqadi
  const showExtras = byCard || fee !== '' || cashback !== '';
  const feeMinor = parseExtra(fee, amountMinor);
  const cashbackMinor = parseExtra(cashback, amountMinor);
  const extrasNote = feeMinor || cashbackMinor
    ? [
        `Hamyondan ${formatMoney(amountMinor + (feeMinor ?? 0), currency)} yechiladi`,
        cashbackMinor ? `${formatMoney(cashbackMinor, currency)} keshbek qaytadi` : null,
      ].filter(Boolean).join(', ') + '.'
    : null;
  const walletOptions = wallets.map((wallet) => ({ value: wallet.id, label: wallet.name }));

  const [notice, setNotice] = useState<string | null>(null);

  // Ovoz faqat formani to'ldiradi, saqlashni odam o'zi bosadi.
  const fillFrom = (heard: string): void => {
    clearError();
    if (!heard) {
      setNotice('Hech narsa eshitilmadi. Qayta urinib koʻring.');
      return;
    }
    const spoken = parseSpeech(heard, today, people.map((one) => one.name), wallets);
    // Har bir gap yangi yozuv: oldingi gapdan qolgan summa, ism yoki sana unga qo'shilib ketmasin
    const next = spoken.mode === 'repay' || spoken.mode === 'transfer' ? mode : (spoken.mode ?? (initialMode === 'loan' ? 'expense' : initialMode));
    // Aytilgan hamyon yoki valyuta yo'q bo'lsa, pul boshqa hamyonga yozilib qolmasin
    const missing = !spoken.old && spoken.walletId === null && (spoken.walletKind !== null || spoken.currency !== null);
    const wanted = [spoken.currency === 'USD' ? 'dollar' : null, spoken.walletKind === 'card' ? 'karta' : spoken.walletKind === 'cash' ? 'naqd pul' : null];
    const problem = spoken.mode === 'repay' ? 'Qaytarilgan qarz “Qarz” boʻlimida, oʻsha qarzning ichida yoziladi.'
      : spoken.mode === 'transfer' ? 'Hamyondan hamyonga oʻtgan pul xarajat emas, uni Hamyonlar oynasida oʻtkazma qilib yozing.'
      : missing ? `${capitalize(wanted.filter(Boolean).join(' ') || 'soʻm')} hamyoni yoʻq. Avval uni Hamyonlar oynasida oching.`
      : null;
    // Hamyon aytilmasa va valyuta mos bo'lsa, tanlab qo'yilgani qoladi
    const chosen = (spoken.walletKind !== null || (spoken.currency !== null && spoken.currency !== walletCurrency) ? spoken.walletId : null) ?? walletId;
    const spokenMinor = toMinor(spoken.amount);
    const said = (label: string, text: string): string => (text ? `${label} ${formatShort(parseExtra(text, spokenMinor) ?? 0, spoken.currency ?? walletCurrency)}. ` : '');
    setMode(next);
    setAmount(problem === null && spoken.amount > 0 ? minorToAmountText(toMinor(spoken.amount)) : '');
    setItem(next === 'debt' ? '' : spoken.item);
    setCategoryId(next === 'expense' ? seedCategoryId(spoken.category) : null);
    setWalletId(chosen);
    setDate(spoken.date ?? today);
    setDirection(spoken.direction ?? 'lent');
    setPerson(spoken.person);
    setOutside(spoken.old);
    setOldCurrency(spoken.currency ?? 'UZS');
    setDueOn(null);
    setFee(spoken.fee);
    setCashback(spoken.cashback);
    setNotice(
      problem ? problem
        : next === 'loan' ? null
        : spoken.amount === 0 ? 'Summa eshitilmadi, uni qoʻlda yozing.'
        : spoken.several ? 'Bir nechta summa aytildi, birinchisi yozildi. Qolganini alohida ayting.'
        : spoken.old ? 'Oldingi qarz, hamyonga qoʻshilmaydi. Summani tekshirib, saqlang.'
        : `${spoken.unknownWallet ? `“${spoken.unknownWallet}” nomli hamyon yoʻq. ` : ''}Hamyon: ${wallets.find((one) => one.id === chosen)?.name ?? ''}. ${said('Komissiya', spoken.fee)}${said('Keshbek', spoken.cashback)}${spoken.extraUnheard ? `${spoken.extraUnheard} qanchaligi eshitilmadi, pastda yozing.` : 'Summani tekshirib, saqlang.'}`,
    );
  };
  const speech = useSpeech(fillFrom);

  const save = (): void => {
    // NaN: matni tushunarsiz, xizmat buni odamga aytadi
    const extras = { feeMinor: feeMinor ?? NaN, cashbackMinor: cashbackMinor ?? NaN };
    run(
      (db) =>
        mode === 'debt'
          ? createDebt(db, { direction, personName: person, amountMinor, currency, walletId: outside ? null : walletId, feeMinor: extras.feeMinor, occurredOn: date, dueOn })
          : saveCashEntry(db, { id: entry?.id ?? null, kind: mode === 'income' ? 'income' : 'expense', amountMinor, walletId, categoryId, item, ...extras, occurredOn: date }),
      onClose,
    );
  };

  const keypad = (
    <>
      <InlineError message={error} />
      <Keypad
        pending={pending}
        onSave={save}
        onKey={(key) => {
          clearError();
          setAmount((text) => pressAmountKey(text, key));
        }}
      />
    </>
  );

  return (
    <FormScreen
      title={entry ? 'Yozuvni tuzatish' : speech.available ? 'Yangi yozuv' : 'Qoʻlda yozish'}
      onClose={onClose}
      right={
        !entry && speech.available ? (
          <GlassButton
            icon="mic"
            label="Ovoz bilan yozish"
            color={colors.blue}
            disabled={speech.status !== 'idle' || pending}
            onPress={() => {
              setNotice(null);
              speech.start();
            }}
          />
        ) : undefined
      }
      footer={mode === 'loan' || speech.status !== 'idle' ? undefined : keypad}
    >
      <Segmented
        options={entry ? CASH_MODES : MODES}
        value={mode}
        onChange={(next) => {
          clearError();
          setMode(next);
        }}
      />
      <VoiceCard speech={speech} notice={notice} />
      {mode === 'loan' ? (
        <LoanChoices loans={loans} onPay={onPayLoan} onCreate={onCreateLoan} />
      ) : (
        <View style={{ marginVertical: 14 }}><AmountDisplay text={amount} currency={currency} /></View>
      )}
      {mode === 'expense' ? (
        <View style={{ marginBottom: 12 }}>
          <CategoryPicker
            categories={categories}
            value={categoryId}
            onChange={(id) => {
              clearError();
              setCategoryId(id);
            }}
          />
        </View>
      ) : null}
      {mode === 'expense' || mode === 'income' ? (
        <Group>
          <Field label={mode === 'expense' ? 'Nima uchun' : 'Qayerdan'} value={item} onChange={setItem} placeholder={mode === 'expense' ? 'Bozorlik' : 'Oylik'} />
          <PickerRow title="Hamyon" value={walletId} onChange={setWalletId} options={walletOptions} />
          {mode === 'expense' && showExtras ? <ExtraField label="Komissiya" value={fee} onChange={setFee} amountMinor={amountMinor} currency={currency} /> : null}
          {mode === 'expense' && showExtras ? <ExtraField label="Keshbek" value={cashback} onChange={setCashback} amountMinor={amountMinor} currency={currency} /> : null}
          <DateRow title="Sana" value={date} max={today} onChange={setDate} />
        </Group>
      ) : null}
      {mode === 'expense' && extrasNote ? <View style={{ marginTop: 7 }}><Footnote>{extrasNote}</Footnote></View> : null}
      {mode === 'debt' ? (
        <View style={{ gap: 10 }}>
          <Segmented options={DIRECTIONS} value={direction} onChange={setDirection} />
          <Segmented<DebtAge>
            options={[{ value: 'now', label: direction === 'lent' ? 'Hozir berdim' : 'Hozir oldim' }, { value: 'before', label: 'Oldindan bor' }]}
            value={outside ? 'before' : 'now'}
            onChange={(value) => setOutside(value === 'before')}
          />
          <Group>
            <Field label={direction === 'lent' ? 'Kimga' : 'Kimdan'} value={person} onChange={setPerson} placeholder="Ism" />
            {outside ? (
              <PickerRow title="Valyuta" value={oldCurrency} onChange={(value) => setOldCurrency(value === 'USD' ? 'USD' : 'UZS')} options={CURRENCIES} />
            ) : (
              <PickerRow title={direction === 'lent' ? 'Qaysi hamyondan' : 'Qaysi hamyonga'} value={walletId} onChange={setWalletId} options={walletOptions} />
            )}
            {direction === 'lent' && !outside && showExtras ? <ExtraField label="Komissiya" value={fee} onChange={setFee} amountMinor={amountMinor} currency={currency} /> : null}
            <DateRow title={outside ? (direction === 'lent' ? 'Berilgan kun' : 'Olingan kun') : 'Sana'} value={date} max={today} onChange={setDate} />
            <DateRow title="Qachongacha" value={dueOn} min={date} onChange={setDueOn} onClear={() => setDueOn(null)} />
          </Group>
          {person ? null : <PeopleChips people={people} onPick={setPerson} />}
          <Footnote>
            {outside
              ? 'Hozir qancha qolganini yozing. Hamyondagi pulingiz oʻzgarmaydi.'
              : direction === 'lent' ? 'Pul hamyondan chiqadi. Xarajatga qoʻshilmaydi, “Menga qaytadi”da turadi.' : 'Pul hamyonga tushadi. Kirimga qoʻshilmaydi, “Men qaytaraman”da turadi.'}
          </Footnote>
        </View>
      ) : null}
      {entry ? (
        <View style={{ marginTop: 14 }}>
          <ConfirmDelete title="Yozuvni oʻchirish" question="Yozuv oʻchadi, hamyon qoldigʻi qaytadi." pending={pending} onConfirm={() => run((db) => deleteEntry(db, entry.id), onClose)} />
        </View>
      ) : null}
    </FormScreen>
  );
}

export function EntryScreen({ navigation, route }: NativeStackScreenProps<RootStackParams, 'Entry'>) {
  const wallets = useWallets();
  const categories = useCategories();
  const people = usePeople();
  const loans = useLoans();
  const entry = useEntry(route.params.id);
  const close = (): void => navigation.goBack();
  const failed = [wallets, categories, people, loans, entry].find((query) => query.status === 'error');
  if (failed?.status === 'error') {
    return <FormScreen title="Yozuv" onClose={close}><ErrorState message={failed.message} onRetry={failed.retry} /></FormScreen>;
  }
  if (wallets.status !== 'success' || categories.status !== 'success' || people.status !== 'success' || loans.status !== 'success' || entry.status !== 'success') {
    return <FormScreen title="Yozuv" onClose={close}><LoadingState /></FormScreen>;
  }
  return (
    <EntryForm
      entry={entry.data}
      initialMode={route.params.mode ?? 'expense'}
      wallets={wallets.data}
      categories={categories.data.filter(isPickable)}
      people={people.data}
      loans={loans.data}
      onClose={close}
      onPayLoan={(loanId) => navigation.replace('LoanPayment', { loanId })}
      onCreateLoan={() => navigation.replace('LoanForm')}
    />
  );
}
