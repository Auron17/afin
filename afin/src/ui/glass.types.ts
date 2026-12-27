import type { ReactNode } from 'react';
import type { ViewStyle } from 'react-native';

export interface GlassProps {
  children: ReactNode;
  corner: number;
  /** Asosiy tugmalar uchun rangli shisha */
  tint?: string;
  /** Barmoq tegganda shisha javob beradi */
  interactive?: boolean;
  style?: ViewStyle;
}

export interface GlassGroupProps {
  children: ReactNode;
  spacing?: number;
  style?: ViewStyle;
}
