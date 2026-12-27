import { ActivityIndicator, View } from 'react-native';
import type { SpeechState } from '@/hooks/use-speech';
import { Button } from './controls';
import { Icon } from './icon';
import { InlineError } from './states';
import { card, colors } from './theme';
import { Txt } from './txt';

interface VoiceCardProps {
  speech: SpeechState;
  /** Eshitilgan gapdan keyingi izoh: summa topilmadi, bir nechta summa va hokazo */
  notice: string | null;
}

export function VoiceCard({ speech, notice }: VoiceCardProps) {
  const { status, text, loading, error, stop } = speech;
  if (status === 'idle' && !text && !error && !notice) return null;
  const active = status !== 'idle';
  return (
    <View style={[card, { padding: 16, gap: 12, marginTop: 14 }]}>
      {active || text ? (
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
          {status === 'starting' || status === 'finishing' ? <ActivityIndicator color={colors.blue} /> : <Icon name="mic" size={20} color={active ? colors.red : colors.secondary} />}
          <View accessibilityLiveRegion="polite" style={{ flex: 1 }}>
            <Txt size={17} color={text ? colors.label : colors.secondary}>{loading !== null ? `Ovoz modeli yuklanmoqda: ${loading}%. Bir marta, 34 MB.` : text || 'Masalan: “Bozorlikka ellik ming soʻm ketdi”'}</Txt>
          </View>
        </View>
      ) : null}
      {status === 'listening' ? <Button title="Tayyor" onPress={stop} /> : null}
      <InlineError message={error} />
      {notice && !active ? <Txt size={15} color={colors.secondary}>{notice}</Txt> : null}
    </View>
  );
}
