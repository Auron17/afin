import { SectionList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dayLabel, todayIso } from '@/domain/dates';
import { useChanges } from '@/hooks/queries';
import { useToday } from '@/hooks/use-today';
import { useNav } from '@/navigation/types';
import type { Change } from '@/services/change-service';
import { GlassButton } from '@/ui/controls';
import { Icon } from '@/ui/icon';
import { Header, Screen } from '@/ui/layout';
import { EmptyState, ErrorState, LoadingState } from '@/ui/states';
import { card, colors } from '@/ui/theme';
import { Txt } from '@/ui/txt';

const clock = (at: Date): string => `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;

function ChangeCard({ change }: { change: Change }) {
  const deleted = change.action === 'delete';
  return (
    <View style={[card, { padding: 16, gap: 10, marginBottom: 10 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon name={deleted ? 'trash' : 'swap'} size={18} color={deleted ? colors.red : colors.blue} />
        <Txt size={13} weight="600" color={deleted ? '#C40D23' : colors.blueDeep}>{deleted ? 'Oʻchirildi' : 'Oʻzgartirildi'}</Txt>
        <Txt size={13} color={colors.secondary} align="right" style={{ flex: 1 }}>{`${change.device}, ${clock(new Date(change.at))}`}</Txt>
      </View>
      <Txt weight="600">{change.title}</Txt>
      {change.lines.map((line) => (
        <View key={line.label} style={{ gap: 1 }}>
          <Txt size={13} color={colors.secondary}>{line.label}</Txt>
          <Txt size={15}>
            {line.before}
            {line.after ? <Txt size={15} weight="600">{` → ${line.after}`}</Txt> : null}
          </Txt>
        </View>
      ))}
    </View>
  );
}

/** Kunlar bo'yicha, yangisi tepada */
function byDay(changes: readonly Change[], today: string): { title: string; data: Change[] }[] {
  const days = new Map<string, Change[]>();
  for (const change of changes) {
    const day = todayIso(new Date(change.at));
    days.set(day, [...(days.get(day) ?? []), change]);
  }
  return [...days].map(([day, data]) => ({ title: dayLabel(day, today), data }));
}

export function ChangesScreen() {
  const nav = useNav();
  const today = useToday();
  const insets = useSafeAreaInsets();
  const changes = useChanges();
  return (
    <Screen scroll={false}>
      <Header title="Oʻzgarishlar tarixi" left={<GlassButton icon="back" label="Orqaga" onPress={() => nav.goBack()} />} />
      {changes.status === 'loading' ? <LoadingState /> : null}
      {changes.status === 'error' ? <ErrorState message={changes.message} onRetry={changes.retry} /> : null}
      {changes.status === 'success' ? (
        <SectionList
          sections={byDay(changes.data, today)}
          keyExtractor={(change) => change.id}
          renderItem={({ item }) => <ChangeCard change={item} />}
          renderSectionHeader={({ section }) => <Txt size={20} weight="700" heading style={{ paddingHorizontal: 4, paddingTop: 14, paddingBottom: 8 }}>{section.title}</Txt>}
          stickySectionHeadersEnabled={false}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) + 12 }}
          ListEmptyComponent={<EmptyState icon="clock" title="Hali oʻzgarish yoʻq" text="Yozuvni tuzatsangiz yoki oʻchirsangiz, eski holati shu yerda qoladi." />}
        />
      ) : null}
    </Screen>
  );
}
