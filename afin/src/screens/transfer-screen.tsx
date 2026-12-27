import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { View } from 'react-native';
import { amountTextToMinor, minorToAmountText, pressAmountKey } from '@/domain/amount-input';
import { parseExtra } from '@/domain/extra';
import { formatMoney, parseDecimal, toMinor } from '@/domain/money';
import type { WalletWithBalance } from '@/domain/types';
import { useEntry, useWallets } from '@/hooks/queries';
import { useAction } from '@/hooks/use-action';
import { useToday } from '@/hooks/use-today';
import type { RootStackParams } from '@/navigation/types';
import { deleteEntry, saveTransfer, type HistoryItem } from '@/services/entry-service';
import { AmountDisplay } from '@/ui/amount-display';
import { ConfirmDelete } from '@/ui/confirm-delete';
import { ExtraField } from '@/ui/extra-field';
import { Keypad } from '@/ui/keypad';
import { FormScreen } from '@/ui/layout';
import { Field, Footnote, Group } from '@/ui/list';
import { DateRow, PickerRow } from '@/ui/pickers';
import { ErrorState, InlineError, LoadingState } from '@/ui/states';

interface TransferFormProps {
  entry: HistoryItem | null;
  wallets: readonly WalletWithBalance[];
  onClose: () => void;
}

function TransferForm({ entry, wallets, onClose }: TransferFormProps) {
  const today = useToday();
  const { run, pending, error, clearError } = useAction();
  const [amount, setAmount] = useState(entry ? minorToAmountText(entry.amountMinor) : '');
  const [from, setFrom] = useState(entry?.walletId ?? wallets[0]?.id ?? '');
  const [to, setTo] = useState(entry?.toWalletId ?? wallets[1]?.id ?? '');
  const [received, setReceived] = useState(entry ? minorToAmountText(entry.toAmountMinor ?? 0) : '');
  const [fee, setFee] = useState(entry ? minorToAmountText(entry.feeMinor) : '');
  const [date, setDate] = useState(entry?.occurredOn ?? today);
  const source = wallets.find((wallet) => wallet.id === from);
  const target = wallets.find((wallet) => wallet.id === to);
  const differs = source !== undefined && target !== undefined && source.currency !== target.currency;
  const options = wallets.map((wallet) => ({ value: wallet.id, label: wallet.name, hint: formatMoney(wallet.balanceMinor, wallet.currency) }));

  const save = (): void =>
    run(
      (db) =>
        saveTransfer(db, {
          id: entry?.id ?? null, fromWalletId: from, toWalletId: to, amountMinor: amountTextToMinor(amount),
          toAmountMinor: toMinor(parseDecimal(received) ?? 0), feeMinor: parseExtra(fee, amountTextToMinor(amount)) ?? NaN, occurredOn: date,
        }),
      onClose,
    );

  return (
    <FormScreen
      title="Oʻtkazma"
      onClose={onClose}
      footer={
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
      }
    >
      <View style={{ marginBottom: 14 }}>
        <AmountDisplay text={amount} currency={source?.currency ?? 'UZS'} />
      </View>
      <Group>
        <PickerRow title="Qayerdan" value={from} onChange={setFrom} options={options} />
        <PickerRow title="Qayerga" value={to} onChange={setTo} options={options} />
        {differs ? <Field label="Qancha tushdi" value={received} onChange={setReceived} keyboard="decimal-pad" placeholder="0" suffix={target.currency === 'USD' ? 'dollar' : 'soʻm'} /> : null}
        <ExtraField label="Komissiya" value={fee} onChange={setFee} amountMinor={amountTextToMinor(amount)} currency={source?.currency ?? 'UZS'} />
        <DateRow title="Sana" value={date} max={today} onChange={setDate} />
      </Group>
      <View style={{ marginTop: 7 }}>
        <Footnote>Oʻtkazma xarajatga ham, kirimga ham qoʻshilmaydi. Komissiya boʻlsa, faqat u xarajat boʻladi.</Footnote>
      </View>
      {entry ? (
        <View style={{ marginTop: 14 }}>
          <ConfirmDelete title="Oʻtkazmani oʻchirish" question="Ikkala hamyon qoldigʻi avvalgi holiga qaytadi." pending={pending} onConfirm={() => run((db) => deleteEntry(db, entry.id), onClose)} />
        </View>
      ) : null}
    </FormScreen>
  );
}

export function TransferScreen({ navigation, route }: NativeStackScreenProps<RootStackParams, 'Transfer'>) {
  const wallets = useWallets();
  const entry = useEntry(route.params.id);
  const close = (): void => navigation.goBack();
  const failed = [wallets, entry].find((query) => query.status === 'error');
  if (failed?.status === 'error') {
    return <FormScreen title="Oʻtkazma" onClose={close}><ErrorState message={failed.message} onRetry={failed.retry} /></FormScreen>;
  }
  if (wallets.status !== 'success' || entry.status !== 'success') return <FormScreen title="Oʻtkazma" onClose={close}><LoadingState /></FormScreen>;
  return <TransferForm entry={entry.data} wallets={wallets.data} onClose={close} />;
}
