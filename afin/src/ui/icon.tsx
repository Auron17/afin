import { useId } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { filledIcons, strokedIcons, type IconName, type Shape } from './icon-paths';
import { AVATAR_COLORS, colors } from './theme';
import { Txt } from './txt';

const shapeOf = (shape: Shape, index: number) => {
  if (shape.t === 'path') return <Path key={index} d={shape.d} fillRule={shape.evenodd ? 'evenodd' : 'nonzero'} />;
  if (shape.t === 'circle') return <Circle key={index} cx={shape.cx} cy={shape.cy} r={shape.r} />;
  return <Rect key={index} x={shape.x} y={shape.y} width={shape.width} height={shape.height} rx={shape.rx} />;
};

const isFilled = (name: IconName): name is keyof typeof filledIcons => name in filledIcons;
export const isIconName = (name: string): name is IconName => name in filledIcons || name in strokedIcons;

interface IconProps {
  name: IconName;
  size?: number;
  color?: string;
  stroke?: number;
}

export function Icon({ name, size = 22, color = colors.label, stroke = 2 }: IconProps) {
  const filled = isFilled(name);
  const shapes = filled ? filledIcons[name] : strokedIcons[name as keyof typeof strokedIcons];
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <G fill={filled ? color : 'none'} stroke={filled ? 'none' : color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round">
        {shapes.map(shapeOf)}
      </G>
    </Svg>
  );
}

interface GradientProps {
  from: string;
  to: string;
  size: number;
  corner: number;
}

function GradientBox({ from, to, size, corner }: GradientProps) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <Svg width={size} height={size} style={{ position: 'absolute' }} aria-hidden>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={from} />
          <Stop offset="1" stopColor={to} />
        </LinearGradient>
      </Defs>
      <Rect width={size} height={size} rx={corner} fill={`url(#${id})`} />
    </Svg>
  );
}

interface TileProps {
  icon: string;
  from: string;
  to: string;
  size?: number;
}

export function Tile({ icon, from, to, size = 38 }: TileProps) {
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <GradientBox from={from} to={to} size={size} corner={size * 0.29} />
      <View>
        <Icon name={isIconName(icon) ? icon : 'dots'} size={Math.round(size * 0.58)} color={colors.surface} stroke={2.4} />
      </View>
    </View>
  );
}

export function Avatar({ name, size = 38 }: { name: string; size?: number }) {
  const code = Array.from(name).reduce((sum, char) => sum + (char.codePointAt(0) ?? 0), 0);
  const [from, to] = AVATAR_COLORS[code % AVATAR_COLORS.length] ?? ['#FFB05C', '#F47A0B'];
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <GradientBox from={from} to={to} size={size} corner={size / 2} />
      <Txt size={size * 0.42} weight="600" color={colors.surface}>
        {name.trim().charAt(0).toUpperCase() || '?'}
      </Txt>
    </View>
  );
}

/** Ilova belgisi: dizayn/afin-logo/afin-belgi-rangli.svg */
export function Logo({ size = 72 }: { size?: number }) {
  return (
    <Svg width={size} height={(size * 76) / 79} viewBox="-6 -6 79 76" aria-hidden>
      <Path
        fill="#2FD8AE"
        d="M53.5 32C53.5 43.87 43.87 53.5 32 53.5C22.64 53.5 14.67 47.52 11.72 39.16C19.56 40.86 25.78 37.43 32 34C38.49 30.42 44.98 26.85 53.3 29.09C53.43 30.04 53.5 31.01 53.5 32Z"
      />
      <Path
        fill={colors.blue}
        d="M67 57.5C67 61.09 64.09 64 60.5 64C56.91 64 54 61.09 54 57.5L54 55.24C48.27 60.67 40.52 64 32 64C14.33 64 0 49.67 0 32C0 14.33 14.33 0 32 0C40.52 0 48.27 3.33 54 8.76L54 6.5C54 2.91 56.91 0 60.5 0C64.09 0 67 2.91 67 6.5ZM51.5 32C51.5 21.23 42.77 12.5 32 12.5C21.23 12.5 12.5 21.23 12.5 32C12.5 42.77 21.23 51.5 32 51.5C42.77 51.5 51.5 42.77 51.5 32Z"
      />
    </Svg>
  );
}
