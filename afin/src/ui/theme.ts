import { Platform, type TextStyle, type ViewStyle } from 'react-native';

export const colors = {
  blue: '#1E6EF4',
  blueDeep: '#0757CC',
  blueSoft: '#DCEBFF',
  green: '#008932',
  greenSoft: '#DDF5E3',
  orange: '#FF8D28',
  red: '#E9152D',
  label: '#000000',
  secondary: '#66666B',
  chevron: '#B9B9BE',
  separator: 'rgba(60,60,67,0.18)',
  background: '#F2F2F7',
  surface: '#FFFFFF',
  fill: 'rgba(118,118,128,0.12)',
  track: 'rgba(118,118,128,0.14)',
} as const;

export const radius = { card: 26, control: 22, key: 18 } as const;

export const fontFamily: TextStyle['fontFamily'] = Platform.select({
  web: "-apple-system, 'SF Pro Text', 'SF Pro Display', Inter, system-ui, sans-serif",
  default: undefined,
});

export const card: ViewStyle = { backgroundColor: colors.surface, borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' };

export const AVATAR_COLORS: readonly [string, string][] = [
  ['#FFB05C', '#F47A0B'],
  ['#7FD6C8', '#148F83'],
  ['#8A80FA', '#5B4FE0'],
  ['#FF8FA3', '#E0365C'],
  ['#7DB8FF', '#1E6EF4'],
];
