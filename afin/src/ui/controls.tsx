import { ActivityIndicator, Pressable, View, type ViewStyle } from 'react-native';
import { Glass } from './glass';
import { Icon } from './icon';
import type { IconName } from './icon-paths';
import { colors } from './theme';
import { Txt } from './txt';

const center: ViewStyle = { flex: 1, alignItems: 'center', justifyContent: 'center' };

interface GlassButtonProps {
  icon: IconName;
  label: string;
  onPress: () => void;
  color?: string;
  tinted?: boolean;
  size?: number;
  disabled?: boolean;
}

export function GlassButton({ icon, label, onPress, color = colors.label, tinted, size = 44, disabled }: GlassButtonProps) {
  const glyph = <Icon name={icon} size={Math.round(size * 0.5)} color={tinted ? colors.surface : disabled ? colors.chevron : color} stroke={2.2} />;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      // Haqiqiy shisha ustida shaffoflik ishlatilmaydi, iOS'da effekt yo'qoladi
      style={({ pressed }) => ({ width: size, height: size, transform: [{ scale: pressed ? 0.94 : 1 }] })}
    >
      <Glass corner={size / 2} tint={tinted ? colors.blue : undefined} interactive={!disabled} style={{ flex: 1 }}>
        <View style={center}>{glyph}</View>
      </Glass>
    </Pressable>
  );
}

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'soft' | 'plain' | 'danger';
  pending?: boolean;
  disabled?: boolean;
}

const BUTTON: Record<NonNullable<ButtonProps['variant']>, { background: string; text: string }> = {
  primary: { background: colors.blue, text: colors.surface },
  soft: { background: colors.blueSoft, text: colors.blueDeep },
  plain: { background: colors.fill, text: colors.label },
  danger: { background: '#FFE3E6', text: '#C40D23' },
};

export function Button({ title, onPress, variant = 'primary', pending, disabled }: ButtonProps) {
  const look = BUTTON[variant];
  const content = pending ? <ActivityIndicator color={look.text} /> : <Txt weight="600" color={look.text}>{title}</Txt>;
  const body: ViewStyle = { minHeight: 52, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || pending, busy: pending }}
      disabled={disabled || pending}
      onPress={onPress}
      style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.98 : 1 }] })}
    >
      {variant === 'primary' && !disabled ? (
        <Glass corner={26} tint={look.background} interactive>
          <View style={body}>{content}</View>
        </Glass>
      ) : (
        <View style={[body, { borderRadius: 26, backgroundColor: look.background, opacity: disabled ? 0.45 : 1 }]}>{content}</View>
      )}
    </Pressable>
  );
}

interface SegmentedProps<T extends string> {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

export function Segmented<T extends string>({ options, value, onChange }: SegmentedProps<T>) {
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: colors.fill, borderRadius: 18, padding: 3 }}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(option.value)}
            style={{
              flex: 1, height: 38, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
              backgroundColor: active ? colors.surface : 'transparent', boxShadow: active ? '0 2px 8px rgba(0,0,0,0.10)' : undefined,
            }}
          >
            <Txt size={14} weight={active ? '600' : '500'} lines={1}>{option.label}</Txt>
          </Pressable>
        );
      })}
    </View>
  );
}
