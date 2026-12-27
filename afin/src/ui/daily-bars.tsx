import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Line, Path, Text as SvgText } from 'react-native-svg';
import { colors, fontFamily } from './theme';

export interface Bar {
  label: string;
  value: number;
}

interface BarsProps {
  bars: readonly Bar[];
  highlight?: number;
  /** Oxirgi to'ldirilgan ustun; o'rtacha shungacha hisoblanadi */
  average?: number;
  height?: number;
  labels: readonly number[];
  description: string;
}

const AXIS = 34;

/** O'qning yuqori chegarasi: 1, 2, 4, 5 yoki 8 ga karrali yaxlit son */
function niceMax(value: number): number {
  if (value <= 0) return 100_000;
  const power = Math.pow(10, Math.floor(Math.log10(value)));
  const step = [1, 2, 4, 5, 8, 10].find((item) => item * power >= value) ?? 10;
  return step * power;
}

const axisLabel = (som: number): string => String(som / 1000).replace('.', ',');

function column(x: number, y: number, width: number, height: number): string {
  const r = Math.min(3.2, width / 2, height);
  return `M${x} ${y + height}v${-(height - r)}a${r} ${r} 0 0 1 ${r} ${-r}h${width - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${height - r}z`;
}

/** Qiymatlar so'mda, o'q ming so'mda. */
export function DailyBars({ bars, highlight, average, height = 138, labels, description }: BarsProps) {
  const [width, setWidth] = useState(0);
  const base = height - 20;
  const plot = base - 8;
  const max = niceMax(Math.max(0, ...bars.map((bar) => bar.value)));
  const inner = Math.max(0, width - AXIS);
  const step = inner / Math.max(1, bars.length);
  const gap = Math.min(1.3, step * 0.2) + (step > 24 ? step * 0.2 : 0);
  const y = (value: number): number => base - (plot * value) / max;
  const path = (test: (index: number) => boolean): string =>
    bars.map((bar, index) => (bar.value > 0 && test(index) ? column(index * step + gap, y(bar.value), step - 2 * gap, Math.max(1, (plot * bar.value) / max)) : '')).join('');
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={description} style={{ height }} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {width > 0 ? (
        <Svg width={width} height={height}>
          {[0, max / 2, max].map((value) => (
            <Line key={value} x1={0} x2={inner} y1={y(value)} y2={y(value)} stroke="rgba(60,60,67,0.14)" strokeDasharray={value === 0 ? undefined : '2 3'} />
          ))}
          {[0, max / 2, max].map((value) => (
            <SvgText key={value} x={width} y={y(value) + 4} textAnchor="end" fontSize={12} fontFamily={fontFamily} fill={colors.secondary}>{axisLabel(value)}</SvgText>
          ))}
          <Path d={path((index) => index !== highlight)} fill="#8FC3FF" />
          <Path d={path((index) => index === highlight)} fill={colors.blue} />
          {average ? <Line x1={0} x2={inner} y1={y(average)} y2={y(average)} stroke={colors.green} strokeWidth={1.5} strokeDasharray="5 4" /> : null}
          {labels.map((index) => (
            <SvgText
              key={index}
              x={(index + 0.5) * step}
              y={height - 3}
              textAnchor="middle"
              fontSize={12}
              fontFamily={fontFamily}
              fontWeight={index === highlight ? '600' : '400'}
              fill={index === highlight ? colors.label : colors.secondary}
            >
              {bars[index]?.label ?? ''}
            </SvgText>
          ))}
        </Svg>
      ) : null}
    </View>
  );
}

/** Oy grafigining o'qidagi kunlar: 1, 7, 14, 21, 28 va bugun. Bugunga yaqin kun tashlab ketiladi. */
export function monthTicks(days: number, today: number): number[] {
  const fixed = [1, 7, 14, 21, 28].filter((day) => day <= days && Math.abs(day - today) >= 3);
  return [...fixed, today].sort((a, b) => a - b).map((day) => day - 1);
}
