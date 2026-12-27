import { View } from 'react-native';
import { returnUrl, type Session } from '@/sync/telegram';
import { Button } from '@/ui/controls';
import { ProfilePhoto } from '@/ui/profile-photo';
import { colors } from '@/ui/theme';
import { Txt } from '@/ui/txt';

interface LinkPhoneScreenProps {
  session: Session;
  nonce: string;
  onOpen: (url: string) => void;
  onDone: () => void;
}

/** Mini App: telefondagi Afin "Telegram bilan ulash" deb ochganda birinchi chiqadi. */
export function LinkPhoneScreen({ session, nonce, onOpen, onDone }: LinkPhoneScreenProps) {
  return (
    <View style={{ flex: 1, backgroundColor: colors.background, justifyContent: 'center', padding: 24, gap: 12 }}>
      <View style={{ alignItems: 'center', gap: 10, marginBottom: 20 }}>
        <ProfilePhoto user={session.user} size={92} />
        <Txt size={24} weight="700" align="center" heading>Telefondagi Afin’ni ulaysizmi?</Txt>
        <Txt size={15} color={colors.secondary} align="center" style={{ lineHeight: 21 }}>
          {`Yozuvlar ${session.user.name} hisobiga bogʻlanadi va ikkala joyda bir xil boʻladi.`}
        </Txt>
      </View>
      <Button
        title="Ulash"
        onPress={() => {
          onOpen(returnUrl(nonce, session));
          onDone();
        }}
      />
      <Button title="Hozir emas" variant="plain" onPress={onDone} />
    </View>
  );
}
