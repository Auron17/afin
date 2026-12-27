import { View } from 'react-native';
import { colors } from './theme';

interface ProgressProps {
  /** 0 dan 1 gacha */
  share: number;
  color?: string;
}

export function Progress({ share, color = '#34C759' }: ProgressProps) {
  return (
    <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.track, overflow: 'hidden' }}>
      <View style={{ width: `${Math.max(0, Math.min(1, share)) * 100}%`, height: 6, borderRadius: 3, backgroundColor: color }} />
    </View>
  );
}
