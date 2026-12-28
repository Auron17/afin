import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, useWindowDimensions, View } from 'react-native';
import type { AmountKey } from '@/domain/amount-input';
import { Icon } from './icon';
import { colors, radius } from './theme';
import { Txt } from './txt';

interface KeypadProps {
  onKey: (key: AmountKey) => void;
  onSave: () => void;
  /** Berilsa, saqlash o'rnida mikrofon turadi: summa hali yo'q, saqlaydigan narsa ham yo'q */
  onMic?: () => void;
  pending: boolean;
}

interface KeyProps {
  label: string;
  onPress: () => void;
  background?: string;
  color?: string;
  size?: number;
  children?: ReactNode;
}

const ROWS: readonly (readonly AmountKey[])[] = [
  ['1', '2', '3', 'delete'],
  ['4', '5', '6', 'ming'],
  ['7', '8', '9', 'mln'],
];

function Key({ label, onPress, background = colors.surface, color = colors.label, size = 26, children }: KeyProps) {
  const { height } = useWindowDimensions();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1, height: height < 740 ? 50 : 61, borderRadius: radius.key, borderCurve: 'continuous', backgroundColor: background,
        alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1, boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
      })}
    >
      {children ?? <Txt size={size} weight="500" color={color}>{label}</Txt>}
    </Pressable>
  );
}

export function Keypad({ onKey, onSave, onMic, pending }: KeypadProps) {
  const keyFor = (key: AmountKey): ReactNode => {
    if (key === 'delete') {
      return (
        <Key key={key} label="Oʻchirish" background="#DFE0E6" onPress={() => onKey(key)}>
          <Icon name="delb" size={26} stroke={1.8} />
        </Key>
      );
    }
    if (key === 'ming' || key === 'mln') return <Key key={key} label={key} background={colors.blueSoft} color={colors.blueDeep} size={18} onPress={() => onKey(key)} />;
    return <Key key={key} label={key} size={key === '000' ? 21 : 26} onPress={() => onKey(key)} />;
  };
  return (
    <View style={{ paddingHorizontal: 12, gap: 7 }}>
      {ROWS.map((row) => (
        <View key={row[0]} style={{ flexDirection: 'row', gap: 7 }}>{row.map(keyFor)}</View>
      ))}
      <View style={{ flexDirection: 'row', gap: 7 }}>
        {(['000', '0', ','] as const).map(keyFor)}
        <Key label={onMic ? 'Ovoz bilan yozish' : 'Saqlash'} background={colors.blue} onPress={onMic ?? onSave}>
          {pending ? <ActivityIndicator color={colors.surface} /> : <Icon name={onMic ? 'mic' : 'check'} size={26} color={colors.surface} stroke={2.6} />}
        </Key>
      </View>
    </View>
  );
}
