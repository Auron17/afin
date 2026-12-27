import { View } from 'react-native';
import { formatMoney } from '@/domain/money';
import type { WalletWithBalance } from '@/domain/types';
import { useWallets } from '@/hooks/queries';
import { useNav } from '@/navigation/types';
import { Button, GlassButton } from '@/ui/controls';
import { Tile } from '@/ui/icon';
import { Header, Screen } from '@/ui/layout';
import { Footnote, Group, Row } from '@/ui/list';
import { ErrorState, LoadingState } from '@/ui/states';
import { colors } from '@/ui/theme';
import { Txt } from '@/ui/txt';

export function WalletIcon({ wallet }: { wallet: Pick<WalletWithBalance, 'kind' | 'currency'> }) {
  if (wallet.currency === 'USD') return <Tile icon="dollar" from="#5AD07A" to="#1FA34A" />;
  return wallet.kind === 'card' ? <Tile icon="card" from="#4DB1FF" to="#0A6CF5" /> : <Tile icon="card" from="#FFB05C" to="#F47A0B" />;
}

export function WalletsScreen() {
  const nav = useNav();
  const wallets = useWallets();
  return (
    <Screen
      footer={
        wallets.status === 'success' && wallets.data.length > 1 ? (
          <Button title="Hamyonlar orasida oʻtkazish" onPress={() => nav.navigate('Transfer', {})} />
        ) : undefined
      }
    >
      <Header
        left={<GlassButton icon="back" label="Orqaga" onPress={() => nav.goBack()} />}
        right={<GlassButton icon="plus" label="Hamyon qoʻshish" color={colors.blue} onPress={() => nav.navigate('WalletForm', {})} />}
      />
      <Txt size={34} weight="700" heading style={{ marginTop: 2, marginBottom: 14, marginHorizontal: 4 }}>Hamyonlar</Txt>
      {wallets.status === 'loading' ? <LoadingState /> : null}
      {wallets.status === 'error' ? <ErrorState message={wallets.message} onRetry={wallets.retry} /> : null}
      {wallets.status === 'success' ? (
        <View style={{ gap: 7 }}>
          <Group inset={66}>
            {wallets.data.map((wallet) => (
              <Row
                key={wallet.id}
                title={wallet.name}
                subtitle={wallet.name === 'Karta' || wallet.name === 'Naqd' ? undefined : wallet.kind === 'card' ? 'Karta' : 'Naqd'}
                value={formatMoney(wallet.balanceMinor, wallet.currency)}
                valueColor={wallet.balanceMinor < 0 ? colors.red : colors.label}
                valueWeight="600"
                height={62}
                icon={<WalletIcon wallet={wallet} />}
                accessory="forward"
                onPress={() => nav.navigate('WalletForm', { id: wallet.id })}
              />
            ))}
          </Group>
          <Footnote>Qoldiq haqiqiy pulga toʻgʻri kelmasa, hamyonni bosib tuzating.</Footnote>
        </View>
      ) : null}
    </Screen>
  );
}
