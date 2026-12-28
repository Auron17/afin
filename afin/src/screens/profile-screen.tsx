import { useState } from 'react';
import { Linking, View } from 'react-native';
import { useAction } from '@/hooks/use-action';
import { useNav } from '@/navigation/types';
import { useSync, type SyncState } from '@/sync/provider';
import { isMiniApp, loadKey } from '@/sync/session';
import { linkCode, PRIVACY_URL, type Session } from '@/sync/telegram';
import { copyText } from '@/ui/copy-text';
import { ConfirmDelete } from '@/ui/confirm-delete';
import { Button, GlassButton } from '@/ui/controls';
import { Logo } from '@/ui/icon';
import { Header, Screen } from '@/ui/layout';
import { Field, Footnote, Group, Row } from '@/ui/list';
import { ProfilePhoto } from '@/ui/profile-photo';
import { InlineError, LoadingState } from '@/ui/states';
import { colors } from '@/ui/theme';
import { Txt } from '@/ui/txt';

const SOURCE_URL = 'https://github.com/Auron17/afin';

const clock = (date: Date): string => `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;

function statusText({ status, lastAt }: SyncState): string {
  if (status === 'offline') return 'Internet yoʻq';
  if (status === 'expired') return 'Ulanish eskirgan';
  if (status === 'locked') return 'Kalit topilmadi';
  if (status === 'erased') return 'Oʻchirilgan';
  return lastAt ? `Bugun ${clock(lastAt)}` : 'Tekshirilmoqda';
}

function PhoneLink({ session }: { session: Session }) {
  const [copied, setCopied] = useState<boolean | null>(null);
  return (
    <View style={{ gap: 8, marginTop: 22 }}>
      <Txt size={20} weight="700" heading style={{ paddingHorizontal: 4 }}>Telefondagi Afin</Txt>
      <Footnote>iPhone’dagi Afin’da Profil → “Telegram bilan ulash”ni bosing. Ishlamasa, kodni nusxalab, oʻsha yerga qoʻying.</Footnote>
      <Button title={copied ? 'Nusxalandi' : 'Ulash kodini nusxalash'} variant="soft" onPress={() => void loadKey(session).then((key) => copyText(linkCode(session, key))).then(setCopied, () => setCopied(false))} />
      {copied === false ? <InlineError message="Nusxalab boʻlmadi. Internetni tekshirib, qayta urinib koʻring." /> : null}
      <Footnote>Kodni hech kimga yubormang: u bilan yozuvlaringizni koʻrish mumkin.</Footnote>
    </View>
  );
}

function EraseServer({ erase }: { erase: () => Promise<void> }) {
  const { run, pending, error } = useAction();
  return (
    <View style={{ gap: 8, marginTop: 22 }}>
      <ConfirmDelete
        title="Serverdagi yozuvlarni oʻchirish"
        question="Serverdagi nusxa butunlay oʻchadi va tenglashtirish hamma qurilmada toʻxtaydi. Qurilmalardagi yozuvlar qoladi."
        pending={pending}
        onConfirm={() => run(erase)}
      />
      <InlineError message={error} />
    </View>
  );
}

function Linked({ session, state }: { session: Session; state: SyncState }) {
  const { user } = session;
  const { run, pending } = useAction();
  const erased = state.status === 'erased';
  return (
    <>
      <View style={{ alignItems: 'center', gap: 4, marginTop: 8, marginBottom: 22 }}>
        <ProfilePhoto user={user} size={92} />
        <Txt size={24} weight="700" align="center" heading style={{ marginTop: 8 }}>{user.name}</Txt>
        {user.username ? <Txt size={15} color={colors.secondary}>@{user.username}</Txt> : null}
      </View>
      <Group>
        <Row title="Tenglashtirish" value={statusText(state)} height={52} valueColor={state.status === 'expired' || state.status === 'locked' ? colors.red : colors.secondary} accessory={erased ? undefined : 'forward'} onPress={erased ? undefined : state.sync} />
      </Group>
      <View style={{ marginTop: 8 }}>
        <Footnote>
          {erased
            ? 'Serverdagi yozuvlaringiz oʻchirilgan. Shu qurilmadagilari joyida turibdi va hech qayerga yuborilmaydi.'
            : state.status === 'expired'
            ? isMiniApp ? 'Mini App’ni yopib, botdan qayta oching.' : 'Hisobdan uzib, botdan olingan yangi kod bilan qayta ulang. Yozuvlar oʻchmaydi.'
            : state.status === 'locked'
            ? isMiniApp ? 'Telegram’ni yangilab, Mini App’ni qayta oching. Yozuvlaringiz shu qurilmada turibdi.' : 'Hisobdan uzib, Telegram bilan qayta ulang. Yozuvlar oʻchmaydi.'
            : 'Internet boʻlmasa ham yozavering, ulanganda oʻzi yuboriladi. Serverda yozuvlar shifrlangan, ularni faqat siz ocha olasiz.'}
        </Footnote>
      </View>
      {erased ? <View style={{ marginTop: 22 }}><Button title="Tenglashtirishni qayta yoqish" pending={pending} onPress={() => run(state.resume)} /></View> : null}
      {isMiniApp ? (erased ? null : <PhoneLink session={session} />) : (
        <View style={{ marginTop: 22 }}>
          <ConfirmDelete title="Hisobdan uzish" question="Yozuvlar shu telefonda qoladi, lekin tenglashmaydi." action="Uzish" pending={pending} onConfirm={() => run(state.unlink)} />
        </View>
      )}
      {erased ? null : <EraseServer erase={state.erase} />}
    </>
  );
}

function NotLinked({ link, askLink, linking, linkError, wasLinked, status }: SyncState) {
  const [code, setCode] = useState('');
  const [byCode, setByCode] = useState(false);
  const { run, pending, error, clearError } = useAction();
  return (
    <>
      <View style={{ alignItems: 'center', gap: 10, marginTop: 12, marginBottom: 22 }}>
        <Logo size={84} />
        <Txt size={24} weight="700" align="center" heading>Telegram bilan ulang</Txt>
        <Txt size={15} color={colors.secondary} align="center" style={{ lineHeight: 21 }}>
          {status === 'erased'
            ? 'Serverdagi yozuvlaringiz oʻchirilgan, shu telefondagilari joyida turibdi. Qayta ulasangiz, ular yana serverda ham saqlanadi.'
            : wasLinked
            ? 'Yozuvlaringiz shu telefonda joyida turibdi. Tenglashtirish davom etishi uchun bir marta qayta ulang.'
            : 'Yozuvlaringiz botda ham ochiladi. Telefon almashsa, qayta ulab, hammasini qaytarasiz.'}
        </Txt>
      </View>
      <View style={{ gap: 12 }}>
        <Button title="Telegram bilan ulash" pending={linking || (pending && !byCode)} onPress={() => run(askLink)} />
        <InlineError message={linkError ?? error} />
        <Footnote>Telegram ochiladi, “Ulash”ni bossangiz, shu yerga qaytasiz.</Footnote>
        <Footnote>Ulansangiz, yozuvlar shifrlanib, Telegram serverida ham saqlanadi. Ularni faqat siz ocha olasiz.</Footnote>
        {byCode ? (
          <>
            <Group>
              <Field
                label="Kod"
                value={code}
                placeholder="Shu yerga qoʻying"
                onChange={(text) => {
                  clearError();
                  setCode(text);
                }}
              />
            </Group>
            <Button title="Kod bilan ulash" variant="soft" disabled={!code.trim()} pending={pending} onPress={() => run(() => link(code))} />
          </>
        ) : (
          <Button title="Boshqa usul: kod bilan" variant="plain" onPress={() => setByCode(true)} />
        )}
      </View>
    </>
  );
}

export function ProfileScreen() {
  const nav = useNav();
  const state = useSync();
  return (
    <Screen>
      <Header title="Profil" left={<GlassButton icon="back" label="Orqaga" onPress={() => nav.goBack()} />} />
      {state.session === undefined ? <LoadingState /> : state.session ? <Linked session={state.session} state={state} /> : <NotLinked {...state} />}
      <View style={{ marginTop: 28, gap: 8 }}>
        <Group>
          <Row title="Toifalar va oylik chegara" height={52} accessory="forward" onPress={() => nav.navigate('Categories')} />
          <Row title="Oʻzgarishlar tarixi" height={52} accessory="forward" onPress={() => nav.navigate('Changes')} />
        </Group>
        <Footnote>Oʻchirilgan va oʻzgartirilgan yozuvlar oʻzgarishlar tarixida saqlanadi.</Footnote>
      </View>
      <View style={{ marginTop: 22, gap: 8 }}>
        <Group>
          <Row title="Maxfiylik siyosati" height={52} accessory="forward" onPress={() => void Linking.openURL(PRIVACY_URL)} />
          <Row title="Ochiq kod" value="GPL-3.0" height={52} valueColor={colors.secondary} accessory="forward" onPress={() => void Linking.openURL(SOURCE_URL)} />
        </Group>
        <Footnote>Ovozni TinyASR modeli matnga aylantiradi (GPL-3.0). U qurilmangizning oʻzida ishlaydi, ovoz hech qayerga yuborilmaydi.</Footnote>
      </View>
    </Screen>
  );
}
