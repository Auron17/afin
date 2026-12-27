import { BlurView } from 'expo-blur';
import { GlassContainer, GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { Platform, View, type ViewStyle } from 'react-native';
import type { GlassGroupProps, GlassProps } from './glass.types';

const liquid = Platform.OS === 'ios' && isLiquidGlassAvailable() && isGlassEffectAPIAvailable();

/**
 * iOS 26 va undan yangisida Apple'ning haqiqiy Liquid Glass'i (UIGlassEffect).
 * Eski iPhone'da xira shisha, Android'da deyarli oq fon: xiralik u yerda sekin ishlaydi.
 */
export function Glass({ children, corner, tint, interactive, style }: GlassProps) {
  const shape: ViewStyle = { borderRadius: corner, borderCurve: 'continuous' };
  if (liquid) {
    return (
      <GlassView glassEffectStyle="regular" colorScheme="light" tintColor={tint} isInteractive={interactive} style={[shape, style]}>
        {children}
      </GlassView>
    );
  }
  const shadow: ViewStyle = { boxShadow: tint ? '0 6px 20px rgba(10,108,245,0.28)' : '0 6px 24px rgba(0,0,0,0.10), 0 0 0 0.5px rgba(0,0,0,0.05)' };
  if (tint || Platform.OS !== 'ios') {
    return <View style={[shape, shadow, { backgroundColor: tint ?? 'rgba(255,255,255,0.95)' }, style]}>{children}</View>;
  }
  return (
    <View style={[shape, shadow, style]}>
      <BlurView intensity={36} tint="light" style={[shape, { flex: 1, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.4)' }]}>
        {children}
      </BlurView>
    </View>
  );
}

/** Yonma-yon shishalar bitta yorug'likni bo'lishadi, iOS ularni birga chizadi. */
export function GlassGroup({ children, spacing = 6, style }: GlassGroupProps) {
  if (!liquid) return <View style={style}>{children}</View>;
  return <GlassContainer spacing={spacing} style={style}>{children}</GlassContainer>;
}
