import { Pressable, View } from 'react-native';
import { GlassButton } from './controls';
import { Tile } from './icon';
import { card, colors } from './theme';
import { Txt } from './txt';

export interface SpokenRow {
  title: string;
  subtitle: string;
  value: string;
  icon: string;
  from: string;
  to: string;
  /** Summa yoki toifa yetishmaydi */
  incomplete: boolean;
}

interface SpokenListProps {
  rows: readonly SpokenRow[];
  current: number;
  onPick: (index: number) => void;
  onRemove: (index: number) => void;
}

/** Bitta gapdan chiqqan yozuvlar: bosilgani pastdagi formada ochiladi. */
export function SpokenList({ rows, current, onPick, onRemove }: SpokenListProps) {
  return (
    <View style={[card, { padding: 6, gap: 2, marginTop: 10 }]}>
      {rows.map((row, index) => (
        <View key={index} style={{ flexDirection: 'row', alignItems: 'center', borderRadius: 20, backgroundColor: index === current ? colors.blueSoft : 'transparent' }}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: index === current }}
            accessibilityLabel={`${row.title}, ${row.value}`}
            onPress={() => onPick(index)}
            style={{ flex: 1, minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 10, paddingVertical: 6 }}
          >
            <Tile icon={row.icon} from={row.from} to={row.to} size={34} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt weight="500" lines={1}>{row.title}</Txt>
              <Txt size={13} color={row.incomplete ? colors.red : colors.secondary} lines={1}>{row.subtitle}</Txt>
            </View>
            <Txt weight="600">{row.value}</Txt>
          </Pressable>
          <View style={{ paddingHorizontal: 8 }}><GlassButton icon="x" label={`${row.title}ni olib tashlash`} size={34} onPress={() => onRemove(index)} /></View>
        </View>
      ))}
    </View>
  );
}
