import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { capitalize, monthName, monthStart, partsOf } from '@/domain/dates';
import { isOverLimit, limitLeft } from '@/domain/limit';
import { formatAmount, formatMoney, formatShort } from '@/domain/money';
import type { CategoryTotal, ReportPeriod } from '@/domain/report';
import { useReport } from '@/hooks/queries';
import { useToday } from '@/hooks/use-today';
import { useNav } from '@/navigation/types';
import { isPickable } from '@/services/category-service';
import type { ReportData } from '@/services/report-service';
import { Segmented } from '@/ui/controls';
import { DailyBars, monthTicks } from '@/ui/daily-bars';
import { Icon, Tile } from '@/ui/icon';
import { Screen } from '@/ui/layout';
import { Group, SectionTitle } from '@/ui/list';
import { Progress } from '@/ui/progress';
import { EmptyState, ErrorState, LoadingState } from '@/ui/states';
import { card, colors } from '@/ui/theme';
import { Txt } from '@/ui/txt';

const PERIODS: readonly { value: ReportPeriod; label: string }[] = [
  { value: 'week', label: 'Hafta' },
  { value: 'month', label: 'Oy' },
  { value: 'year', label: 'Yil' },
];

interface CategoryRowProps {
  row: CategoryTotal;
  max: number;
  compare: boolean;
  /** Oylik chegara faqat oy hisobotida solishtiriladi */
  limitMinor: number | null;
}

function CategoryRow({ row, max, compare, limitMinor }: CategoryRowProps) {
  const nav = useNav();
  const { category, amountMinor, previousMinor } = row;
  const state = limitMinor === null ? null : { spentMinor: amountMinor, limitMinor };
  const over = state !== null && isOverLimit(state);
  const note = state ? limitLeft(state) : compare ? formatAmount(amountMinor - previousMinor, 'UZS', { signed: true }) : null;
  const editable = isPickable(category);
  return (
    <Pressable
      accessibilityRole={editable ? 'button' : undefined}
      accessibilityLabel={[category.name, formatAmount(amountMinor), note].filter(Boolean).join(', ')}
      disabled={!editable}
      onPress={() => nav.navigate('CategoryForm', { id: category.id })}
      style={({ pressed }) => ({ paddingHorizontal: 16, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: pressed ? 'rgba(118,118,128,0.10)' : 'transparent' })}
    >
      <Tile icon={category.icon} from={category.colorFrom} to={category.colorTo} size={34} />
      <View style={{ flex: 1, gap: 5 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
          <Txt size={16} weight="500" lines={1}>{category.name}</Txt>
          <Txt size={16} weight="600">{formatAmount(amountMinor)}</Txt>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1 }}><Progress share={amountMinor / (limitMinor ?? max)} color={over ? colors.red : category.colorTo} /></View>
          {note ? <Txt size={13} weight="500" color={over ? colors.red : colors.secondary} align="right" style={{ minWidth: 66 }}>{note}</Txt> : null}
        </View>
      </View>
    </Pressable>
  );
}

function ClosedMonthBanner({ closed }: { closed: NonNullable<ReportData['closed']> }) {
  const nav = useNav();
  const name = capitalize(monthName(monthStart(closed.month)));
  const { excessMinor } = closed.review;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => nav.navigate('MonthReview', { month: closed.month })}
      style={({ pressed }) => ({ borderRadius: 26, backgroundColor: colors.blue, paddingVertical: 13, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12, opacity: pressed ? 0.85 : 1 })}
    >
      <Icon name="bulb" size={28} color={colors.surface} />
      <View style={{ flex: 1 }}>
        <Txt weight="600" color={colors.surface}>{`${name} yakuni tayyor`}</Txt>
        <Txt size={15} weight="500" color={colors.surface}>{excessMinor > 0 ? `${formatMoney(excessMinor, 'UZS')} ortiqcha ketgan` : 'Ortiqcha xarajat topilmadi'}</Txt>
      </View>
      <Icon name="fwd" size={16} color={colors.surface} stroke={2.6} />
    </Pressable>
  );
}

function ReportBody({ data, period, today }: { data: ReportData; period: ReportPeriod; today: string }) {
  const { report, range } = data;
  const max = Math.max(1, ...report.categories.flatMap((row) => [row.amountMinor, row.previousMinor]));
  const { day } = partsOf(today);
  const labels = period === 'month' ? monthTicks(range.buckets.length, day) : range.buckets.map((_, index) => index);
  return (
    <View style={{ gap: 10, marginTop: 12 }}>
      <View style={[card, { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10 }]}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Txt size={15} color={colors.secondary}>{range.title}</Txt>
          <Txt size={13} color={colors.secondary}>ming soʻm</Txt>
        </View>
        <Txt size={30} weight="700" fit style={{ marginTop: 1, marginBottom: 10 }}>
          {formatAmount(report.totalMinor)}
          <Txt size={16} weight="600" color={colors.secondary}> soʻm</Txt>
        </Txt>
        <DailyBars
          bars={report.bars}
          highlight={range.currentBucket}
          average={report.averageMinor / 100}
          labels={labels}
          height={150}
          description={`${range.title} xarajati ${formatMoney(report.totalMinor, 'UZS')}`}
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 6 }}>
          <View style={{ width: 18, borderTopWidth: 2, borderStyle: 'dashed', borderColor: colors.green }} />
          <Txt size={13} color={colors.secondary}>{`${period === 'year' ? 'Oyiga' : 'Kuniga'} oʻrtacha ${formatAmount(Math.round(report.averageMinor / 100_000) * 100_000)}`}</Txt>
        </View>
        {data.dollarMinor > 0 ? <Txt size={13} color={colors.secondary} style={{ marginTop: 4 }}>{`Dollarda alohida: ${formatShort(data.dollarMinor, 'USD')}`}</Txt> : null}
      </View>
      {data.closed ? <ClosedMonthBanner closed={data.closed} /> : null}
      {report.categories.length > 0 ? (
        <View style={{ gap: 7, marginTop: 4 }}>
          <SectionTitle title="Nimaga ketdi" trailing={report.hasPrevious ? <Txt size={13} color={colors.secondary} lines={1} style={{ flexShrink: 1 }}>{range.comparedTo}</Txt> : undefined} />
          <Group inset={62}>
            {report.categories.map((row) => <CategoryRow key={row.category.id} row={row} max={max} compare={report.hasPrevious} limitMinor={period === 'month' ? row.category.monthlyLimitMinor : null} />)}
          </Group>
        </View>
      ) : (
        <EmptyState icon="chart" title="Bu davrda xarajat yoʻq" text="Xarajat yozsangiz, nimaga ketgani shu yerda chiqadi." />
      )}
    </View>
  );
}

export function ReportScreen() {
  const today = useToday();
  const [period, setPeriod] = useState<ReportPeriod>('month');
  const report = useReport(period);
  return (
    <Screen tabs>
      <Txt size={34} weight="700" heading style={{ marginHorizontal: 4, marginBottom: 10 }}>Hisobot</Txt>
      <Segmented options={PERIODS} value={period} onChange={setPeriod} />
      {report.status === 'loading' ? <LoadingState /> : null}
      {report.status === 'error' ? <ErrorState message={report.message} onRetry={report.retry} /> : null}
      {report.status === 'success' ? <ReportBody data={report.data} period={period} today={today} /> : null}
    </Screen>
  );
}
