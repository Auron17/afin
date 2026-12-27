import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Path, Rect, Text as SvgText } from 'react-native-svg';
import type { Installment } from '@/domain/loan';
import { colors, fontFamily } from './theme';
import { Txt } from './txt';

const PAID_INTEREST = '#FFD9B5';
const PAID_PRINCIPAL = '#C4DEFF';
const SIMPLE = '#7DB8FF';

interface LegendItem {
  color: string;
  label: string;
}

export function Legend({ items }: { items: readonly LegendItem[] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 14, rowGap: 4 }}>
      {items.map((item) => (
        <View key={item.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: item.color }} />
          <Txt size={13} color={colors.secondary}>{item.label}</Txt>
        </View>
      ))}
    </View>
  );
}

/** Har oylik to'lov: tepasi foiz, pasti asosiy qarz. To'langan oylar xira. */
export function InstallmentBars({ schedule, height = 128 }: { schedule: readonly Installment[]; height?: number }) {
  const [width, setWidth] = useState(0);
  const max = Math.max(1, ...schedule.map((row) => row.totalMinor));
  const step = width / Math.max(1, schedule.length);
  const gap = Math.min(1.6, step * 0.18);
  const paid = schedule.filter((row) => row.state === 'paid').length;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`${schedule.length} ta oylik toʻlov, ${paid} tasi toʻlangan`} style={{ height }} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {width > 0 ? (
        <Svg width={width} height={height}>
          {schedule.map((row, index) => {
            const interest = (row.interestMinor / max) * (height - 2);
            const principal = (row.principalMinor / max) * (height - 2);
            const done = row.state === 'paid';
            const x = index * step + gap;
            const w = Math.max(1, step - 2 * gap);
            return [
              <Rect key={`i${row.period}`} x={x} y={height - principal - interest - 2} width={w} height={Math.max(0, interest)} rx={Math.min(2.5, w / 3)} fill={done ? PAID_INTEREST : colors.orange} />,
              <Rect key={`p${row.period}`} x={x} y={height - principal} width={w} height={Math.max(0, principal)} rx={Math.min(2.5, w / 3)} fill={done ? PAID_PRINCIPAL : colors.blue} />,
            ];
          })}
        </Svg>
      ) : null}
    </View>
  );
}

interface GrowthBarsProps {
  rows: readonly { simpleMinor: number; compoundMinor: number }[];
  height?: number;
}

/** Oyma-oy yig'iladigan foiz: oddiy foiz va ustiga foizning foizi. */
export function GrowthBars({ rows, height = 84 }: GrowthBarsProps) {
  const [width, setWidth] = useState(0);
  const max = Math.max(1, ...rows.map((row) => row.simpleMinor + row.compoundMinor));
  const step = width / Math.max(1, rows.length);
  const gap = Math.min(3, step * 0.16);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`${rows.length} oyda yigʻiladigan foiz`} style={{ height }} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {width > 0 ? (
        <Svg width={width} height={height}>
          {rows.map((row, index) => {
            const simple = (row.simpleMinor / max) * (height - 1);
            const extra = (row.compoundMinor / max) * (height - 1);
            const x = index * step + gap;
            const w = Math.max(1, step - 2 * gap);
            return [
              <Path key={`s${index}`} d={`M${x} ${height}v${-simple}h${w}v${simple}z`} fill={SIMPLE} />,
              extra > 0.5 ? <Path key={`c${index}`} d={`M${x} ${height - simple - 1}v${-extra}h${w}v${extra}z`} fill={colors.orange} /> : null,
            ];
          })}
        </Svg>
      ) : null}
    </View>
  );
}

export const legends = {
  installments: (paid: number): LegendItem[] => [
    { color: colors.blue, label: 'asosiy qarz' },
    { color: colors.orange, label: 'foiz' },
    ...(paid > 0 ? [{ color: PAID_PRINCIPAL, label: `${paid} oy toʻlangan` }] : []),
  ],
  growth: (compound: boolean): LegendItem[] => [{ color: SIMPLE, label: 'oddiy foiz' }, ...(compound ? [{ color: colors.orange, label: 'foizga foiz' }] : [])],
};

/** Oy yakunidagi halqa: xarajatning qancha qismi ortiqcha */
export function ExcessRing({ share }: { share: number }) {
  const radius = 58;
  const around = 2 * Math.PI * radius;
  const percent = Math.round(share * 100);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`Xarajatning ${percent} foizi ortiqcha`}>
      <Svg width={120} height={120} viewBox="0 0 144 144">
        <Circle cx={72} cy={72} r={radius} fill="none" stroke="#34C759" strokeWidth={18} />
        {share > 0 ? (
          <>
            <Circle cx={72} cy={72} r={radius} fill="none" stroke={colors.surface} strokeWidth={22} strokeDasharray={`${around * Math.min(1, share + 0.022)} ${around}`} transform="rotate(-94 72 72)" />
            <Circle cx={72} cy={72} r={radius} fill="none" stroke={colors.orange} strokeWidth={18} strokeDasharray={`${around * share} ${around}`} transform="rotate(-90 72 72)" />
          </>
        ) : null}
        <SvgText x={72} y={70} textAnchor="middle" fontSize={26} fontWeight="700" fontFamily={fontFamily}>{`${percent}%`}</SvgText>
        <SvgText x={72} y={89} textAnchor="middle" fontSize={13} fontFamily={fontFamily} fill={colors.secondary}>ortiqcha</SvgText>
      </Svg>
    </View>
  );
}
