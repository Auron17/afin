import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { capitalize, monthName, monthStart } from '@/domain/dates';
import type { Finding } from '@/domain/insights';
import { formatAmount, formatMoney } from '@/domain/money';
import type { Category } from '@/domain/types';
import { useMonthReview } from '@/hooks/queries';
import { useAction } from '@/hooks/use-action';
import { useNav, type RootStackParams } from '@/navigation/types';
import { answerFinding, type MonthReviewData } from '@/services/report-service';
import { GlassButton } from '@/ui/controls';
import { Icon, Tile } from '@/ui/icon';
import { Header, Screen } from '@/ui/layout';
import { Footnote, Group, Row, SectionTitle } from '@/ui/list';
import { ExcessRing } from '@/ui/loan-charts';
import { EmptyState, ErrorState, InlineError, LoadingState } from '@/ui/states';
import { card, colors } from '@/ui/theme';
import { Txt } from '@/ui/txt';

function FindingIcon({ finding, categories }: { finding: Finding; categories: readonly Category[] }) {
  if (finding.icon === 'penalty') return <Tile icon="alert" from="#FF6B75" to="#E0162B" />;
  if (finding.icon === 'loan') return <Tile icon="percent" from="#8A80FA" to="#5B4FE0" />;
  if (finding.icon === 'debt') return <Tile icon="people" from="#7FD6C8" to="#148F83" />;
  if (finding.title.toLowerCase().includes('quloqchin')) return <Tile icon="headphones" from="#B0B0B8" to="#7C7C84" />;
  const category = categories.find((item) => item.id === finding.categoryId);
  return <Tile icon={category?.icon ?? 'dots'} from={category?.colorFrom ?? '#A9A9B0'} to={category?.colorTo ?? '#7C7C82'} />;
}

function LegendAmount({ color, label, amountMinor }: { color: string; label: string; amountMinor: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color, marginTop: 5 }} />
      <View style={{ flexShrink: 1 }}>
        <Txt size={14} color={colors.secondary}>{label}</Txt>
        <Txt size={20} weight="700" fit>{formatAmount(amountMinor)}</Txt>
      </View>
    </View>
  );
}

function Chip({ children, onPress, disabled }: { children: ReactNode; onPress: () => void; disabled: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({ minHeight: 44, borderRadius: 22, backgroundColor: colors.fill, justifyContent: 'center', paddingHorizontal: 14, opacity: pressed || disabled ? 0.6 : 1 })}
    >
      <Txt size={15} weight="500">{children}</Txt>
    </Pressable>
  );
}

function ReviewBody({ data, month }: { data: MonthReviewData; month: string }) {
  const nav = useNav();
  const { run, pending, error } = useAction();
  const { review, categories, advice } = data;
  const name = capitalize(monthName(monthStart(month)));
  if (review.totalMinor === 0) return <EmptyState icon="chart" title={`${name}da xarajat yozilmagan`} text="Yakun uchun shu oyda kamida bitta yozuv kerak." />;
  const excused = review.good.filter((finding) => finding.excused);
  const row = (finding: Finding) => (
    <Row
      key={finding.key}
      title={finding.title}
      subtitle={finding.reason}
      value={formatAmount(finding.amountMinor)}
      valueColor={colors.label}
      valueWeight="600"
      titleWeight="500"
      height={56}
      icon={<FindingIcon finding={finding} categories={categories} />}
    />
  );
  return (
    <View style={{ gap: 14, marginTop: 10 }}>
      <View style={[card, { paddingVertical: 13, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 22 }]}>
        <ExcessRing share={review.excessMinor / review.totalMinor} />
        <View style={{ gap: 14, flexShrink: 1 }}>
          <LegendAmount color="#34C759" label="Toʻgʻri ketgan" amountMinor={review.goodMinor} />
          <LegendAmount color={colors.orange} label="Ortiqcha ketgan" amountMinor={review.excessMinor} />
        </View>
      </View>
      <Group>
        <Row title={`${name}da kirdi`} value={formatAmount(data.incomeMinor)} valueColor={colors.green} valueWeight="600" height={48} />
        <Row title={`${name}da chiqdi`} value={formatAmount(review.totalMinor)} valueColor={colors.label} valueWeight="600" height={48} />
      </Group>
      {review.canCompare ? null : (
        <Footnote>Odatdagi xarajat bilan solishtirish uchun kamida 3 oylik yozuv kerak. Hozircha faqat takror xarid va jarima belgilanadi.</Footnote>
      )}
      {review.excess.length > 0 ? (
        <View style={{ gap: 7 }}>
          <SectionTitle title="Ortiqcha" />
          <Group inset={66}>{review.excess.map(row)}</Group>
        </View>
      ) : null}
      {review.excess.some((finding) => finding.canExcuse) || excused.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {review.excess.filter((finding) => finding.canExcuse).map((finding) => (
            <Chip key={finding.key} disabled={pending} onPress={() => run((db) => answerFinding(db, month, finding, true))}>{`${finding.title} kerak edi`}</Chip>
          ))}
          {excused.map((finding) => (
            <Chip key={finding.key} disabled={pending} onPress={() => run((db) => answerFinding(db, month, finding, false))}>{`${finding.title} ortiqcha edi`}</Chip>
          ))}
        </View>
      ) : null}
      <InlineError message={error} />
      {review.good.length > 0 ? (
        <View style={{ gap: 7 }}>
          <SectionTitle title="Toʻgʻri" />
          <Group inset={66}>{review.good.map(row)}</Group>
        </View>
      ) : null}
      {advice ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => nav.navigate('Loan', { id: advice.loanId })}
          style={({ pressed }) => [card, { borderRadius: 30, paddingVertical: 13, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12, opacity: pressed ? 0.8 : 1 }]}
        >
          <Icon name="bulb" size={30} color="#F47A0B" />
          <View style={{ flex: 1 }}>
            <Txt weight="600">{`${formatMoney(advice.interestSavedMinor, 'UZS')} foiz tejaladi`}</Txt>
            <Txt size={15} color={colors.secondary}>{`Shu ${formatAmount(advice.extraMinor)} hozir kreditga qoʻyilsa`}</Txt>
          </View>
          <Icon name="fwd" size={16} color="#8E8E93" stroke={2.6} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function MonthReviewScreen({ navigation, route }: NativeStackScreenProps<RootStackParams, 'MonthReview'>) {
  const { month } = route.params;
  const review = useMonthReview(month);
  return (
    <Screen>
      <Header title={`${capitalize(monthName(monthStart(month)))} yakuni`} left={<GlassButton icon="back" label="Orqaga" onPress={() => navigation.goBack()} />} />
      {review.status === 'loading' ? <LoadingState /> : null}
      {review.status === 'error' ? <ErrorState message={review.message} onRetry={review.retry} /> : null}
      {review.status === 'success' ? <ReviewBody data={review.data} month={month} /> : null}
    </Screen>
  );
}
