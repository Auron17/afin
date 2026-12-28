import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { amountTextToMinor, minorToAmountText, pressAmountKey } from '@/domain/amount-input';
import { guessCategory, type Learned } from '@/domain/category-guess';
import { capitalize, monthOf } from '@/domain/dates';
import { parseExtra } from '@/domain/extra';
import { isNearLimit, isOverLimit, limitLeft, type LimitState } from '@/domain/limit';
import { formatAmount, formatMoney, formatShort, toMinor } from '@/domain/money';
import { parseSpeechAll } from '@/domain/speech';
import type { Category, Currency, DebtDirection, WalletWithBalance } from '@/domain/types';
import { useCategories, useEntry, useLearned, useLimits, useLoans, usePeople, useWallets } from '@/hooks/queries';
import { useAction } from '@/hooks/use-action';
import { useSpeech } from '@/hooks/use-speech';
import { useToday } from '@/hooks/use-today';
import type { EntryMode, RootStackParams } from '@/navigation/types';
import { isPickable, seedCategoryId } from '@/services/category-service';
import { createDebt } from '@/services/debt-service';
import { deleteEntry, saveCashEntries, saveCashEntry, type CashEntryDraft, type HistoryItem } from '@/services/entry-service';
import type { LoanDetail } from '@/services/loan-service';
import { AmountDisplay } from '@/ui/amount-display';
import { CategoryPicker } from '@/ui/category-picker';
import { ConfirmDelete } from '@/ui/confirm-delete';
import { ExtraField } from '@/ui/extra-field';
import { Button, GlassButton, Segmented } from '@/ui/controls';
import { Avatar, Icon, Tile } from '@/ui/icon';
import { Keypad } from '@/ui/keypad';
import { FormScreen } from '@/ui/layout';
import { Field, Footnote, Group, Row } from '@/ui/list';
import { DateRow, PickerRow } from '@/ui/pickers';
import { SpokenList } from '@/ui/spoken-list';
import { ErrorState, InlineError, LoadingState } from '@/ui/states';
import { colors } from '@/ui/theme';
import { Txt } from '@/ui/txt';
import { VoiceCard, VoicePanel } from '@/ui/voice-card';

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

/** Formadagi bitta yozuv. Ovozda bitta gapdan bir nechtasi chiqishi mumkin. */
interface Draft {
  mode: EntryMode;
  amount: string;
  item: string;
  categoryId: string | null;
  /** Toifani odam o'zi tanlagan: izoh o'zgarsa ham almashtirilmaydi */
  picked: boolean;
  walletId: string;
  date: string;
  direction: DebtDirection;
  person: string;
  outside: boolean;
  dueOn: string | null;
  oldCurrency: Currency;
  fee: string;
  cashback: string;
}

interface EntryFormProps {
  entry: HistoryItem | null;
  initialMode: EntryMode;
  wallets: readonly WalletWithBalance[];
  categories: readonly Category[];
  learned: readonly Learned[];
  limits: readonly LimitState[];
  people: readonly { id: string; name: string }[];
  loans: readonly LoanDetail[];
  onClose: () => void;
  onPayLoan: (id: string) => void;
  onCreateLoan: () => void;
  onCreateCategory: () => void;
}

function EntryForm({ entry, initialMode, wallets, categories, learned, limits, people, loans, onClose, onPayLoan, onCreateLoan, onCreateCategory }: EntryFormProps) {
  const today = useToday();
  const { run, pending, error, clearError } = useAction();
  const [drafts, setDrafts] = useState<readonly [Draft, ...Draft[]]>(() => [{
    mode: entry ? (entry.kind === 'income' ? 'income' : 'expense') : initialMode,
    amount: entry ? minorToAmountText(entry.amountMinor) : '',
    item: entry?.item ?? '',
    categoryId: entry?.categoryId ?? null,
    picked: entry !== null,
    walletId: entry?.walletId ?? wallets[0]?.id ?? '',
    date: entry?.occurredOn ?? today,
    direction: 'lent',
    person: '',
    outside: false,
    dueOn: null,
    oldCurrency: 'UZS',
    fee: entry ? minorToAmountText(entry.feeMinor) : '',
    cashback: entry ? minorToAmountText(entry.cashbackMinor) : '',
  }]);
  const [at, setAt] = useState(0);
  const several = drafts.length > 1;
  /** Bir nechta yozuvda raqamlar summa bosilganda chiqadi, aks holda ular formani yopib qo'yadi */
  const [typing, setTyping] = useState(false);
  const draft = drafts[at] ?? drafts[0];
  const { mode, amount, item, categoryId, walletId, date, direction, person, outside, dueOn, oldCurrency, fee, cashback } = draft;
  const change = (patch: Partial<Draft>): void => {
    clearError();
    setDrafts((all) => all.map((one, index) => (index === at ? { ...one, ...patch } : one)) as [Draft, ...Draft[]]);
  };
  const currencyOf = (id: string): Currency => wallets.find((wallet) => wallet.id === id)?.currency ?? 'UZS';
  const guess = (text: string): string | null => guessCategory(text, categories, learned, seedCategoryId);
  const walletCurrency = currencyOf(walletId);
  const currency = mode === 'debt' && outside ? oldCurrency : walletCurrency;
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

  // Shu yozuv (va birga aytilganlari) saqlansa, toifa oylik chegaradan qancha qoladi
  const inMonth = (iso: string): boolean => monthOf(iso) === monthOf(today);
  const limit = mode === 'expense' && currency === 'UZS' && inMonth(date) ? limits.find((one) => one.categoryId === categoryId) : undefined;
  const already = entry && entry.kind === 'expense' && entry.categoryId === categoryId && entry.currency === 'UZS' && inMonth(entry.occurredOn) ? entry.amountMinor - entry.cashbackMinor : 0;
  const adding = drafts
    .filter((one) => one.mode === 'expense' && one.categoryId === categoryId && currencyOf(one.walletId) === 'UZS' && inMonth(one.date))
    .reduce((sum, one) => sum + amountTextToMinor(one.amount) - (parseExtra(one.cashback, amountTextToMinor(one.amount)) ?? 0), 0);
  const after = limit ? { limitMinor: limit.limitMinor, spentMinor: limit.spentMinor - already + adding } : null;

  const [notice, setNotice] = useState<string | null>(null);

  // Ovoz faqat formani to'ldiradi, saqlashni odam o'zi bosadi.
  const fillFrom = (heard: string): void => {
    clearError();
    if (!heard) {
      setNotice('Hech narsa eshitilmadi. Qayta urinib koʻring.');
      return;
    }
    const filled = parseSpeechAll(heard, today, people.map((one) => one.name), wallets).map((spoken) => {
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
      const heardDraft: Draft = {
        mode: next,
        amount: problem === null && spoken.amount > 0 ? minorToAmountText(toMinor(spoken.amount)) : '',
        item: next === 'debt' ? '' : spoken.item,
        categoryId: next === 'expense' ? guess(spoken.item) : null,
        picked: false,
        walletId: chosen,
        date: spoken.date ?? today,
        direction: spoken.direction ?? 'lent',
        person: spoken.person,
        outside: spoken.old,
        oldCurrency: spoken.currency ?? 'UZS',
        dueOn: null,
        fee: spoken.fee,
        cashback: spoken.cashback,
      };
      return { spoken, draft: heardDraft, problem };
    });
    const [head, ...others] = filled;
    if (!head) return;
    setDrafts([head.draft, ...others.map((one) => one.draft)]);
    setAt(0);
    setTyping(false);
    const walletNote = ({ spoken, draft: one }: typeof head): string => `${spoken.unknownWallet ? `“${spoken.unknownWallet}” nomli hamyon yoʻq. ` : ''}Hamyon: ${wallets.find((wallet) => wallet.id === one.walletId)?.name ?? ''}.`;
    if (others.length > 0) {
      setNotice(filled.find((one) => one.problem)?.problem ?? `${filled.length} ta yozuv topildi. Har birini bosib tekshiring, keyin hammasini birga saqlang.`);
      return;
    }
    const { spoken, problem } = head;
    const spokenMinor = toMinor(spoken.amount);
    const said = (label: string, text: string): string => (text ? `${label} ${formatShort(parseExtra(text, spokenMinor) ?? 0, spoken.currency ?? walletCurrency)}. ` : '');
    setNotice(
      problem ? problem
        : head.draft.mode === 'loan' ? null
        : spoken.amount === 0 ? 'Summa eshitilmadi, uni qoʻlda yozing.'
        : spoken.several ? 'Bir nechta summa aytildi, bittasi yozildi. Qolganini alohida ayting.'
        : spoken.old ? 'Oldingi qarz, hamyonga qoʻshilmaydi. Summani tekshirib, saqlang.'
        : `${walletNote(head)} ${said('Komissiya', spoken.fee)}${said('Keshbek', spoken.cashback)}${spoken.extraUnheard ? `${spoken.extraUnheard} qanchaligi eshitilmadi, pastda yozing.` : 'Summani tekshirib, saqlang.'}`,
    );
  };
  const speech = useSpeech(fillFrom);

  const remove = (index: number): void => {
    const [head, ...others] = drafts.filter((_, i) => i !== index);
    if (!head) return;
    clearError();
    setDrafts([head, ...others]);
    setAt((now) => Math.min(now > index ? now - 1 : now, others.length));
    if (others.length === 0) setNotice(null);
  };
  const isIncomplete = (one: Draft): boolean => amountTextToMinor(one.amount) <= 0 || (one.mode === 'expense' && one.categoryId === null);
  const spokenRows = drafts.map((one) => {
    const category = one.mode === 'expense' ? categories.find((found) => found.id === one.categoryId) : undefined;
    const wallet = wallets.find((found) => found.id === one.walletId)?.name ?? '';
    return {
      title: one.item || category?.name || (one.mode === 'income' ? 'Kirim' : 'Xarajat'),
      subtitle: amountTextToMinor(one.amount) <= 0 ? 'Summani kiriting' : one.mode === 'income' ? `Kirim, ${wallet}` : category ? `${category.name}, ${wallet}` : 'Toifani tanlang',
      value: formatShort(amountTextToMinor(one.amount), currencyOf(one.walletId), { signed: one.mode === 'income' }),
      icon: one.mode === 'income' ? 'gift' : (category?.icon ?? 'dots'),
      from: one.mode === 'income' ? '#5AD07A' : (category?.colorFrom ?? '#A9A9B0'),
      to: one.mode === 'income' ? '#1FA34A' : (category?.colorTo ?? '#7C7C82'),
      incomplete: isIncomplete(one),
    };
  });
  const toEntry = (one: Draft): CashEntryDraft => {
    const minor = amountTextToMinor(one.amount);
    // NaN: matni tushunarsiz, xizmat buni odamga aytadi
    return {
      id: entry?.id ?? null, kind: one.mode === 'income' ? 'income' : 'expense', amountMinor: minor, walletId: one.walletId, categoryId: one.categoryId, item: one.item,
      feeMinor: parseExtra(one.fee, minor) ?? NaN, cashbackMinor: parseExtra(one.cashback, minor) ?? NaN, occurredOn: one.date,
    };
  };

  const save = (): void => {
    // Kamchiligi bor yozuv ochiladi, xizmat esa nima yetishmasligini aytadi
    const incomplete = several ? drafts.findIndex(isIncomplete) : -1;
    if (incomplete >= 0) setAt(incomplete);
    setTyping(false);
    run(
      (db) =>
        several ? saveCashEntries(db, drafts.map(toEntry))
          : mode === 'debt'
          ? createDebt(db, { direction, personName: person, amountMinor, currency, walletId: outside ? null : walletId, feeMinor: feeMinor ?? NaN, occurredOn: date, dueOn })
          : saveCashEntry(db, toEntry(draft)),
      onClose,
    );
  };

  const speak = (): void => {
    setNotice(null);
    speech.start();
  };
  const canSpeak = entry === null && speech.available;

  const keypad = several && !typing ? (
    <>
      <InlineError message={error} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20 }}>
        <GlassButton icon="mic" label="Qayta aytish" size={52} color={colors.blue} disabled={pending} onPress={speak} />
        <View style={{ flex: 1 }}><Button title={`Hammasini saqlash, ${drafts.length} ta`} pending={pending} onPress={save} /></View>
      </View>
    </>
  ) : (
    <>
      <InlineError message={error} />
      {canSpeak && !several && speech.text !== '' && amount !== '' ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Qayta aytish"
          disabled={pending}
          onPress={speak}
          style={({ pressed }) => ({ alignSelf: 'flex-end', marginRight: 12, height: 44, borderRadius: 22, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: colors.blueSoft, opacity: pressed ? 0.6 : 1 })}
        >
          <Icon name="mic" size={18} color={colors.blueDeep} />
          <Txt size={15} weight="600" color={colors.blueDeep}>Qayta aytish</Txt>
        </Pressable>
      ) : null}
      <Keypad
        pending={pending}
        onMic={canSpeak && !several && amount === '' ? speak : undefined}
        onSave={several ? () => setTyping(false) : save}
        onKey={(key) => {
          clearError();
          setDrafts((all) => all.map((one, index) => (index === at ? { ...one, amount: pressAmountKey(one.amount, key) } : one)) as [Draft, ...Draft[]]);
        }}
      />
    </>
  );

  return (
    <FormScreen
      title={entry ? 'Yozuvni tuzatish' : speech.available ? 'Yangi yozuv' : 'Qoʻlda yozish'}
      onClose={onClose}
      footer={speech.status !== 'idle' ? <VoicePanel speech={speech} /> : mode === 'loan' ? undefined : keypad}
    >
      <Segmented options={entry || several ? CASH_MODES : MODES} value={mode} onChange={(next) => change({ mode: next })} />
      <VoiceCard speech={speech} notice={notice} />
      {several && speech.status === 'idle' ? (
        <SpokenList
          rows={spokenRows}
          current={at}
          onPick={(index) => {
            clearError();
            setTyping(false);
            setAt(index);
          }}
          onRemove={remove}
        />
      ) : null}
      {mode === 'loan' ? (
        <LoanChoices loans={loans} onPay={onPayLoan} onCreate={onCreateLoan} />
      ) : (
        <Pressable disabled={!several} accessibilityRole={several ? 'button' : undefined} accessibilityLabel={several ? 'Summani oʻzgartirish' : undefined} onPress={() => setTyping(true)} style={{ marginVertical: 14 }}>
          <AmountDisplay text={amount} currency={currency} />
          {several && !typing ? <Txt size={13} weight="500" color={colors.blue} align="center">Summani oʻzgartirish</Txt> : null}
        </Pressable>
      )}
      {mode === 'expense' ? (
        <View style={{ marginBottom: 12 }}>
          <CategoryPicker
            categories={categories}
            value={categoryId}
            onChange={(id) => change({ categoryId: id, picked: true })}
            onCreate={onCreateCategory}
          />
        </View>
      ) : null}
      {mode === 'expense' || mode === 'income' ? (
        <Group>
          <Field label={mode === 'expense' ? 'Nima uchun' : 'Qayerdan'} value={item} placeholder={mode === 'expense' ? 'Bozorlik' : 'Oylik'}
            onChange={(text) => change(mode === 'expense' && !draft.picked ? { item: text, categoryId: guess(text) } : { item: text })} />
          <PickerRow title="Hamyon" value={walletId} onChange={(id) => change({ walletId: id })} options={walletOptions} />
          {mode === 'expense' && showExtras ? <ExtraField label="Komissiya" value={fee} onChange={(text) => change({ fee: text })} amountMinor={amountMinor} currency={currency} /> : null}
          {mode === 'expense' && showExtras ? <ExtraField label="Keshbek" value={cashback} onChange={(text) => change({ cashback: text })} amountMinor={amountMinor} currency={currency} /> : null}
          <DateRow title="Sana" value={date} max={today} onChange={(iso) => change({ date: iso })} />
        </Group>
      ) : null}
      {mode === 'expense' && extrasNote ? <View style={{ marginTop: 7 }}><Footnote>{extrasNote}</Footnote></View> : null}
      {after && isNearLimit(after) ? <View style={{ marginTop: 7 }}><Footnote color={isOverLimit(after) ? colors.red : undefined}>{`${categories.find((one) => one.id === categoryId)?.name ?? ''} uchun oylik ${formatAmount(after.limitMinor)} chegaradan ${limitLeft(after)}.`}</Footnote></View> : null}
      {mode === 'debt' ? (
        <View style={{ gap: 10 }}>
          <Segmented options={DIRECTIONS} value={direction} onChange={(next) => change({ direction: next })} />
          <Segmented<DebtAge>
            options={[{ value: 'now', label: direction === 'lent' ? 'Hozir berdim' : 'Hozir oldim' }, { value: 'before', label: 'Oldindan bor' }]}
            value={outside ? 'before' : 'now'}
            onChange={(value) => change({ outside: value === 'before' })}
          />
          <Group>
            <Field label={direction === 'lent' ? 'Kimga' : 'Kimdan'} value={person} onChange={(text) => change({ person: text })} placeholder="Ism" />
            {outside ? (
              <PickerRow title="Valyuta" value={oldCurrency} onChange={(value) => change({ oldCurrency: value === 'USD' ? 'USD' : 'UZS' })} options={CURRENCIES} />
            ) : (
              <PickerRow title={direction === 'lent' ? 'Qaysi hamyondan' : 'Qaysi hamyonga'} value={walletId} onChange={(id) => change({ walletId: id })} options={walletOptions} />
            )}
            {direction === 'lent' && !outside && showExtras ? <ExtraField label="Komissiya" value={fee} onChange={(text) => change({ fee: text })} amountMinor={amountMinor} currency={currency} /> : null}
            <DateRow title={outside ? (direction === 'lent' ? 'Berilgan kun' : 'Olingan kun') : 'Sana'} value={date} max={today} onChange={(iso) => change({ date: iso })} />
            <DateRow title="Qachongacha" value={dueOn} min={date} onChange={(iso) => change({ dueOn: iso })} onClear={() => change({ dueOn: null })} />
          </Group>
          {person ? null : <PeopleChips people={people} onPick={(name) => change({ person: name })} />}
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
  const learned = useLearned();
  const limits = useLimits();
  const close = (): void => navigation.goBack();
  const failed = [wallets, categories, people, loans, entry, learned, limits].find((query) => query.status === 'error');
  if (failed?.status === 'error') {
    return <FormScreen title="Yozuv" onClose={close}><ErrorState message={failed.message} onRetry={failed.retry} /></FormScreen>;
  }
  if (wallets.status !== 'success' || categories.status !== 'success' || people.status !== 'success' || loans.status !== 'success' || entry.status !== 'success' || learned.status !== 'success' || limits.status !== 'success') {
    return <FormScreen title="Yozuv" onClose={close}><LoadingState /></FormScreen>;
  }
  return (
    <EntryForm
      entry={entry.data}
      initialMode={route.params.mode ?? 'expense'}
      wallets={wallets.data}
      categories={categories.data.filter(isPickable)}
      learned={learned.data}
      limits={limits.data}
      people={people.data}
      loans={loans.data}
      onClose={close}
      onPayLoan={(loanId) => navigation.replace('LoanPayment', { loanId })}
      onCreateLoan={() => navigation.replace('LoanForm')}
      onCreateCategory={() => navigation.navigate('CategoryForm', {})}
    />
  );
}
