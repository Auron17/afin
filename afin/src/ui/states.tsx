import { ActivityIndicator, View } from 'react-native';
import { Button } from './controls';
import { Icon, Logo } from './icon';
import type { IconName } from './icon-paths';
import { colors } from './theme';
import { Txt } from './txt';

export function LoadingState() {
  return (
    <View accessibilityLabel="Yuklanmoqda" style={{ flex: 1, minHeight: 200, alignItems: 'center', justifyContent: 'center' }}>
      <ActivityIndicator color={colors.secondary} />
    </View>
  );
}

/** Ilova ochilayotganda, baza tayyor bo'lguncha */
export function StartState() {
  return (
    <View accessibilityLabel="Ilova ochilmoqda" style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}>
      <Logo size={96} />
    </View>
  );
}

interface ErrorStateProps {
  message: string;
  onRetry?: () => void;
}

export function ErrorState({ message, onRetry }: ErrorStateProps) {
  return (
    <View style={{ flex: 1, minHeight: 200, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24 }}>
      <Icon name="alert" size={36} color={colors.red} />
      <Txt align="center" selectable>{message}</Txt>
      {onRetry ? <Button title="Qayta urinish" variant="soft" onPress={onRetry} /> : null}
    </View>
  );
}

interface EmptyStateProps {
  icon: IconName;
  title: string;
  text: string;
}

export function EmptyState({ icon, title, text }: EmptyStateProps) {
  return (
    <View style={{ alignItems: 'center', gap: 8, paddingVertical: 48, paddingHorizontal: 28 }}>
      <Icon name={icon} size={40} color={colors.chevron} />
      <Txt weight="600" align="center">{title}</Txt>
      <Txt size={15} color={colors.secondary} align="center" style={{ lineHeight: 21 }}>{text}</Txt>
    </View>
  );
}

export function InlineError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <View accessibilityRole="alert" style={{ flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name="alert" size={18} color={colors.red} />
      <Txt size={15} color="#C40D23" style={{ flexShrink: 1 }}>{message}</Txt>
    </View>
  );
}
