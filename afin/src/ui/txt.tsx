import type { ReactNode } from 'react';
import { Platform, Text, type TextStyle } from 'react-native';
import { colors, fontFamily } from './theme';

interface TxtProps {
  children: ReactNode;
  size?: number;
  weight?: '400' | '500' | '600' | '700';
  color?: string;
  align?: 'left' | 'center' | 'right';
  lines?: number;
  /** Uzun summalar kesilmasin, kichrayib sig'sin */
  fit?: boolean;
  heading?: boolean;
  selectable?: boolean;
  style?: TextStyle;
}

// Brauzerdagi Inter shriftida bu sozlama chiziqchani ham kengaytirib yuboradi
const DIGITS: TextStyle['fontVariant'] = Platform.OS === 'web' ? undefined : ['tabular-nums'];

const tracking = (size: number): number => size * (size >= 28 ? -0.022 : size >= 20 ? -0.018 : -0.012);

export function Txt({ children, size = 17, weight = '400', color = colors.label, align, lines, fit, heading, selectable, style }: TxtProps) {
  return (
    <Text
      accessibilityRole={heading ? 'header' : undefined}
      numberOfLines={fit ? 1 : lines}
      adjustsFontSizeToFit={fit}
      minimumFontScale={0.6}
      maxFontSizeMultiplier={1.4}
      selectable={selectable}
      style={[{ fontFamily, fontSize: size, fontWeight: weight, color, textAlign: align, letterSpacing: tracking(size), fontVariant: DIGITS }, style]}
    >
      {children}
    </Text>
  );
}
