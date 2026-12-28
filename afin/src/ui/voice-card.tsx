import { ActivityIndicator, Pressable, useWindowDimensions, View } from 'react-native';
import type { SpeechState } from '@/hooks/use-speech';
import { Icon } from './icon';
import { InlineError } from './states';
import { card, colors } from './theme';
import { Txt } from './txt';

interface VoiceCardProps {
  speech: SpeechState;
  /** Eshitilgan gapdan keyingi izoh: summa topilmadi, bir nechta summa va hokazo */
  notice: string | null;
}

/** Eshitilgan gap va izohi */
export function VoiceCard({ speech, notice }: VoiceCardProps) {
  const { status, text, error } = speech;
  if (status !== 'idle' || (!text && !error && !notice)) return null;
  return (
    <View style={[card, { padding: 16, gap: 12, marginTop: 14 }]}>
      {text ? (
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
          <Icon name="mic" size={20} color={colors.secondary} />
          <View style={{ flex: 1 }}><Txt size={17}>{text}</Txt></View>
        </View>
      ) : null}
      <InlineError message={error} />
      {notice ? <Txt size={15} color={colors.secondary}>{notice}</Txt> : null}
    </View>
  );
}

/** Tinglash paytida raqamlar o'rnida turadi. "Tayyor" mikrofon bosilgan joyda, bosh barmoq surilmaydi. */
export function VoicePanel({ speech }: { speech: SpeechState }) {
  const { status, text, loading, stop } = speech;
  const { height } = useWindowDimensions();
  const listening = status === 'listening';
  return (
    <View style={[card, { marginHorizontal: 12, height: height < 740 ? 221 : 265, padding: 18, paddingRight: 11, paddingBottom: 8, justifyContent: 'space-between' }]}>
      <View accessibilityLiveRegion="polite" style={{ flexShrink: 1, overflow: 'hidden', paddingRight: 7 }}>
        <Txt size={19} color={text ? colors.label : colors.secondary} lines={5}>{loading !== null ? `Ovoz modeli yuklanmoqda: ${loading}%. Bir marta, 34 MB.` : text || 'Masalan: “Bozorga ellik ming, taksiga yigirma ming”'}</Txt>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {listening ? <Icon name="mic" size={18} color={colors.red} /> : null}
          <Txt size={14} color={colors.secondary} style={{ flexShrink: 1 }}>{listening ? 'Tinglayapman. Jim tursangiz, oʻzi tugaydi' : status === 'finishing' ? 'Yozilyapti' : loading === null ? 'Tayyorlanmoqda' : ''}</Txt>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Tayyor"
          accessibilityState={{ disabled: !listening, busy: !listening }}
          disabled={!listening}
          onPress={stop}
          style={({ pressed }) => ({ width: 64, height: 64, borderRadius: 32, backgroundColor: colors.blue, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
        >
          {listening ? <Icon name="check" size={30} color={colors.surface} stroke={2.6} /> : <ActivityIndicator color={colors.surface} />}
        </Pressable>
      </View>
    </View>
  );
}
