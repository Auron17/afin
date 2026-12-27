import { useState } from 'react';
import { View } from 'react-native';
import { sealLink } from '@/sync/cipher';
import { loadKey } from '@/sync/session';
import { linkCode, returnUrl, type Session } from '@/sync/telegram';
import { Button } from '@/ui/controls';
import { ProfilePhoto } from '@/ui/profile-photo';
import { InlineError } from '@/ui/states';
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
  const [state, setState] = useState<'idle' | 'pending' | 'failed'>('idle');
  const link = (): void => {
    setState('pending');
    loadKey(session).then((key) => sealLink(nonce, linkCode(session, key))).then(
      (sealed) => {
        onOpen(returnUrl(sealed));
        onDone();
      },
      () => setState('failed'),
    );
  };
  return (
    <View style={{ flex: 1, backgroundColor: colors.background, justifyContent: 'center', padding: 24, gap: 12 }}>
      <View style={{ alignItems: 'center', gap: 10, marginBottom: 20 }}>
        <ProfilePhoto user={session.user} size={92} />
        <Txt size={24} weight="700" align="center" heading>Telefondagi Afin’ni ulaysizmi?</Txt>
        <Txt size={15} color={colors.secondary} align="center" style={{ lineHeight: 21 }}>
          {`Yozuvlar ${session.user.name} hisobiga bogʻlanadi va ikkala joyda bir xil boʻladi.`}
        </Txt>
      </View>
      <InlineError message={state === 'failed' ? 'Ulab boʻlmadi. Internetni tekshirib, qayta bosing.' : null} />
      <Button title="Ulash" pending={state === 'pending'} onPress={link} />
      <Button title="Hozir emas" variant="plain" onPress={onDone} />
    </View>
  );
}
