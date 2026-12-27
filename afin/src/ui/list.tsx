import { Children, isValidElement, type ReactNode } from 'react';
import { Pressable, TextInput, View, type KeyboardTypeOptions, type ViewStyle } from 'react-native';
import { Icon } from './icon';
import { card, colors, fontFamily } from './theme';
import { Txt } from './txt';

interface GroupProps {
  children: ReactNode;
  /** Ajratuvchi chiziq chapdan qayerda boshlanadi */
  inset?: number;
  style?: ViewStyle;
}

export function Group({ children, inset = 16, style }: GroupProps) {
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View style={[card, style]}>
      {rows.map((row, index) => (
        <View key={row.key}>
          {index > 0 ? <View style={{ height: 1, backgroundColor: colors.separator, marginLeft: inset, marginRight: 16 }} /> : null}
          {row}
        </View>
      ))}
    </View>
  );
}

interface RowProps {
  title: string;
  subtitle?: string;
  value?: string;
  valueColor?: string;
  valueWeight?: '400' | '500' | '600' | '700';
  titleWeight?: '400' | '500' | '600';
  titleColor?: string;
  icon?: ReactNode;
  height?: number;
  accessory?: 'forward' | 'picker' | 'check';
  onPress?: () => void;
}

export function Row({
  title, subtitle, value, valueColor = colors.secondary, valueWeight = '400', titleWeight = '400', titleColor, icon, height = 52, accessory, onPress,
}: RowProps) {
  const content = (
    <>
      {icon}
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <Txt weight={titleWeight} color={titleColor} lines={1}>{title}</Txt>
        {subtitle ? <Txt size={14} color={colors.secondary} lines={1}>{subtitle}</Txt> : null}
      </View>
      {value ? <Txt weight={valueWeight} color={valueColor} lines={1} style={{ flexShrink: 0, maxWidth: '62%' }}>{value}</Txt> : null}
      {accessory === 'forward' ? <Icon name="fwd" size={14} color={colors.chevron} stroke={2.6} /> : null}
      {accessory === 'picker' ? <Icon name="ud" size={16} color={colors.secondary} stroke={2.2} /> : null}
      {accessory === 'check' ? <Icon name="check" size={20} color={colors.blue} stroke={2.8} /> : null}
    </>
  );
  const frame: ViewStyle = { minHeight: height, paddingHorizontal: 16, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: accessory ? 8 : 12 };
  const spaced: ViewStyle = icon ? { gap: 12 } : {};
  if (!onPress) return <View style={[frame, spaced]}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, subtitle, value].filter(Boolean).join(', ')}
      onPress={onPress}
      style={({ pressed }) => [frame, spaced, { backgroundColor: pressed ? 'rgba(118,118,128,0.10)' : 'transparent' }]}
    >
      {content}
    </Pressable>
  );
}

interface FieldProps {
  label: string;
  value: string;
  onChange: (text: string) => void;
  placeholder?: string;
  keyboard?: KeyboardTypeOptions;
  suffix?: string;
}

export function Field({ label, value, onChange, placeholder, keyboard, suffix }: FieldProps) {
  return (
    <View style={{ minHeight: 50, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Txt>{label}</Txt>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor="#9A9AA0"
        keyboardType={keyboard}
        returnKeyType="done"
        style={{ flex: 1, minWidth: 0, height: 48, padding: 0, textAlign: 'right', fontFamily, fontSize: 17, fontWeight: '500', color: colors.label }}
      />
      {suffix ? <Txt color={colors.secondary}>{suffix}</Txt> : null}
    </View>
  );
}

export function SectionTitle({ title, trailing }: { title: string; trailing?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 4, gap: 10 }}>
      <Txt size={20} weight="700" heading>{title}</Txt>
      {trailing}
    </View>
  );
}

export function Footnote({ children, color = colors.secondary }: { children: ReactNode; color?: string }) {
  return <Txt size={13} color={color} style={{ paddingHorizontal: 16, lineHeight: 18 }}>{children}</Txt>;
}
