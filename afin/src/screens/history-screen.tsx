import { useMemo, useState } from 'react';
import { SectionList, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dayLabel } from '@/domain/dates';
import { formatAmount } from '@/domain/money';
import { useCategories, useHistory } from '@/hooks/queries';
import { useToday } from '@/hooks/use-today';
import { useNav } from '@/navigation/types';
import type { HistoryFilter, HistoryItem } from '@/services/entry-service';
import { GlassButton, Segmented } from '@/ui/controls';
import { HistoryRow } from '@/ui/history-row';
import { Icon } from '@/ui/icon';
import { Header, TAB_SPACE } from '@/ui/layout';
import { EmptyState, ErrorState, LoadingState } from '@/ui/states';
import { colors, fontFamily, radius } from '@/ui/theme';
import { Txt } from '@/ui/txt';

const FILTERS: readonly { value: HistoryFilter; label: string }[] = [
  { value: 'all', label: 'Hammasi' },
  { value: 'expense', label: 'Xarajat' },
  { value: 'income', label: 'Kirim' },
  { value: 'debt', label: 'Qarz' },
];

interface DaySection {
  title: string;
  spent: string;
  data: HistoryItem[];
}

function toSections(items: readonly HistoryItem[], today: string): DaySection[] {
  const byDay = new Map<string, HistoryItem[]>();
  for (const item of items) byDay.set(item.occurredOn, [...(byDay.get(item.occurredOn) ?? []), item]);
  return [...byDay].map(([day, data]) => {
    const spent = data.reduce((sum, item) => (item.currency === 'UZS' ? sum + (item.kind === 'expense' ? item.amountMinor - item.cashbackMinor : 0) + item.feeMinor : sum), 0);
    return { title: dayLabel(day, today), spent: spent > 0 ? `${formatAmount(spent)} xarajat` : '', data };
  });
}

export function HistoryScreen() {
  const nav = useNav();
  const today = useToday();
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [searching, setSearching] = useState(false);
  const [search, setSearch] = useState('');
  const history = useHistory(filter, search);
  const categories = useCategories();
  const sections = useMemo(() => toSections(history.data ?? [], today), [history.data, today]);

  const open = (item: HistoryItem): void => {
    if (item.kind === 'transfer') nav.navigate('Transfer', { id: item.id });
    else if (item.kind === 'income' || item.kind === 'expense') nav.navigate('Entry', { id: item.id });
    else if (item.debtId) nav.navigate('Debt', { id: item.debtId });
    else if (item.loanId) nav.navigate('Loan', { id: item.loanId });
  };
  const toggleSearch = (): void => {
    setSearching((value) => !value);
    setSearch('');
  };

  const top = (
    <View style={{ paddingBottom: 2 }}>
      <Header right={<GlassButton icon={searching ? 'x' : 'search'} label={searching ? 'Qidiruvni yopish' : 'Qidirish'} onPress={toggleSearch} />} />
      <Txt size={34} weight="700" heading style={{ marginTop: 2, marginBottom: 12, marginHorizontal: 4 }}>Tarix</Txt>
      {searching ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.fill, borderRadius: 18, paddingHorizontal: 12, marginBottom: 10 }}>
          <Icon name="search" size={18} color={colors.secondary} />
          <TextInput
            autoFocus
            accessibilityLabel="Tarixdan qidirish"
            value={search}
            onChangeText={setSearch}
            placeholder="Nom, toifa yoki summa"
            placeholderTextColor={colors.secondary}
            style={{ flex: 1, height: 44, padding: 0, fontFamily, fontSize: 17, color: colors.label }}
          />
        </View>
      ) : null}
      <Segmented options={FILTERS} value={filter} onChange={setFilter} />
    </View>
  );

  const placeholder =
    history.status === 'loading' ? (
      <LoadingState />
    ) : history.status === 'error' ? (
      <ErrorState message={history.message} onRetry={history.retry} />
    ) : search ? (
      <EmptyState icon="search" title="Hech narsa topilmadi" text="Boshqa soʻz yoki summa bilan qidirib koʻring." />
    ) : (
      <EmptyState icon="clock" title="Hali yozuv yoʻq" text="Pastdagi koʻk tugmani bosib birinchisini yozing." />
    );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: Math.max(insets.top, 12) + 4, paddingHorizontal: 20, paddingBottom: TAB_SPACE }}
        ListHeaderComponent={top}
        ListEmptyComponent={placeholder}
        renderSectionHeader={({ section }) => (
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 4, paddingBottom: 8, paddingTop: 18 }}>
            <Txt weight="600" heading>{section.title}</Txt>
            <Txt size={15} color={colors.secondary}>{section.spent}</Txt>
          </View>
        )}
        renderItem={({ item, index, section }) => {
          const first = index === 0;
          const last = index === section.data.length - 1;
          return (
            <View
              style={{
                backgroundColor: colors.surface, overflow: 'hidden', borderCurve: 'continuous',
                borderTopLeftRadius: first ? radius.card : 0, borderTopRightRadius: first ? radius.card : 0,
                borderBottomLeftRadius: last ? radius.card : 0, borderBottomRightRadius: last ? radius.card : 0,
              }}
            >
              {first ? null : <View style={{ height: 1, backgroundColor: colors.separator, marginLeft: 66, marginRight: 16 }} />}
              <HistoryRow item={item} category={categories.data?.find((category) => category.id === item.categoryId)} onPress={() => open(item)} />
            </View>
          );
        }}
      />
    </View>
  );
}
