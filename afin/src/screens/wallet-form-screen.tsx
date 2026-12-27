import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { View } from 'react-native';
import { amountTextToMinor, minorToAmountText, pressAmountKey } from '@/domain/amount-input';
import type { Currency, WalletKind, WalletWithBalance } from '@/domain/types';
import { useWallets } from '@/hooks/queries';
import { useAction } from '@/hooks/use-action';
import type { RootStackParams } from '@/navigation/types';
import { deleteWallet, saveWallet } from '@/services/wallet-service';
import { AmountDisplay } from '@/ui/amount-display';
import { ConfirmDelete } from '@/ui/confirm-delete';
import { Keypad } from '@/ui/keypad';
import { FormScreen } from '@/ui/layout';
import { Field, Group } from '@/ui/list';
import { PickerRow } from '@/ui/pickers';
import { ErrorState, InlineError, LoadingState } from '@/ui/states';
import { colors } from '@/ui/theme';
import { Txt } from '@/ui/txt';

const isKind = (value: string): value is WalletKind => value === 'cash' || value === 'card';
const isCurrency = (value: string): value is Currency => value === 'UZS' || value === 'USD';

interface WalletFormProps {
  wallet: WalletWithBalance | null;
  onClose: () => void;
}

function WalletForm({ wallet, onClose }: WalletFormProps) {
  const { run, pending, error, clearError } = useAction();
  const [name, setName] = useState(wallet?.name ?? '');
  const [kind, setKind] = useState<WalletKind>(wallet?.kind ?? 'card');
  const [currency, setCurrency] = useState<Currency>(wallet?.currency ?? 'UZS');
  const [amount, setAmount] = useState(wallet ? minorToAmountText(Math.max(0, wallet.balanceMinor)) : '');
  const [touched, setTouched] = useState(false);
  const balance = wallet && !touched ? wallet.balanceMinor : amountTextToMinor(amount);
  return (
    <FormScreen
      title={wallet ? wallet.name : 'Yangi hamyon'}
      onClose={onClose}
      footer={
        <>
          <InlineError message={error} />
          <Keypad
            pending={pending}
            onSave={() => run((db) => saveWallet(db, { id: wallet?.id ?? null, name, kind, currency, balanceMinor: balance }), onClose)}
            onKey={(key) => {
              clearError();
              setTouched(true);
              setAmount((text) => pressAmountKey(text, key));
            }}
          />
        </>
      }
    >
      <Txt size={15} color={colors.secondary} align="center">Hozir shu hamyonda</Txt>
      <View style={{ marginBottom: 14 }}>
        <AmountDisplay text={amount} currency={currency} />
      </View>
      <Group>
        <Field label="Nomi" value={name} onChange={setName} placeholder="Humo karta" />
        <PickerRow title="Turi" value={kind} onChange={(value) => isKind(value) && setKind(value)} options={[{ value: 'cash', label: 'Naqd' }, { value: 'card', label: 'Karta' }]} />
        <PickerRow title="Valyuta" value={currency} onChange={(value) => isCurrency(value) && setCurrency(value)} options={[{ value: 'UZS', label: 'Soʻm' }, { value: 'USD', label: 'Dollar' }]} />
      </Group>
      {wallet && !wallet.hasEntries ? (
        <View style={{ marginTop: 14 }}>
          <ConfirmDelete title="Hamyonni oʻchirish" question="Hamyon roʻyxatdan olib tashlanadi." pending={pending} onConfirm={() => run((db) => deleteWallet(db, wallet.id), onClose)} />
        </View>
      ) : null}
    </FormScreen>
  );
}

export function WalletFormScreen({ navigation, route }: NativeStackScreenProps<RootStackParams, 'WalletForm'>) {
  const wallets = useWallets();
  const { id } = route.params;
  const close = (): void => navigation.goBack();
  if (wallets.status === 'loading') return <FormScreen title="Hamyon" onClose={close}><LoadingState /></FormScreen>;
  if (wallets.status === 'error') return <FormScreen title="Hamyon" onClose={close}><ErrorState message={wallets.message} onRetry={wallets.retry} /></FormScreen>;
  return <WalletForm wallet={wallets.data.find((wallet) => wallet.id === id) ?? null} onClose={close} />;
}
