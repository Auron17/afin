import { Pressable, View } from 'react-native';
import { capitalize, daysInMonth, monthName, partsOf } from '@/domain/dates';
import { isNearLimit, isOverLimit, limitLeft, type LimitState } from '@/domain/limit';
import { formatAmount, formatMoney, formatShort } from '@/domain/money';
import { useCategories, useHideAmounts, useLimits, useOverview } from '@/hooks/queries';
import { useAction } from '@/hooks/use-action';
import { useToday } from '@/hooks/use-today';
import { useNav } from '@/navigation/types';
import type { Category } from '@/domain/types';
import type { Overview } from '@/services/overview-service';
import { setHideAmounts } from '@/services/settings-service';
import { useSync } from '@/sync/provider';
import { GlassButton } from '@/ui/controls';
import { DailyBars, monthTicks } from '@/ui/daily-bars';
import { Icon, Tile } from '@/ui/icon';
import type { IconName } from '@/ui/icon-paths';
import { Header, Screen } from '@/ui/layout';
import { Group, Row } from '@/ui/list';
import { ProfilePhoto } from '@/ui/profile-photo';
import { ErrorState, LoadingState } from '@/ui/states';
import { card, colors } from '@/ui/theme';
import { Txt } from '@/ui/txt';

const HIDDEN = '••••';
const BLUE_GRAY = '#3A4A63';

interface FlowCardProps {
  icon: IconName;
  title: string;
  value: string;
  color: string;
  background: string;
}

function FlowCard({ icon, title, value, color, background }: FlowCardProps) {
  return (
    <View style={[card, { flex: 1, borderRadius: 22, paddingVertical: 12, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
      <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: background, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={18} color={color} stroke={2.4} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt size={13} color={colors.secondary} fit>{title}</Txt>
        <Txt weight="600" fit>{value}</Txt>
      </View>
    </View>
  );
}

interface LimitCardProps {
  limits: readonly LimitState[];
  categories: readonly Category[];
  hidden: boolean;
}

/** Chegarasiga yaqinlashgan yoki oshgan toifalar */
function LimitCard({ limits, categories, hidden }: LimitCardProps) {
  const nav = useNav();
  const near = limits.filter(isNearLimit).flatMap((state) => {
    const category = categories.find((one) => one.id === state.categoryId);
    return category ? [{ state, category }] : [];
  });
  if (near.length === 0) return null;
  return (
    <View style={{ marginTop: 10 }}>
      <Group inset={62}>
        {near.map(({ state, category }) => (
          <Row
            key={category.id}
            title={category.name}
            subtitle={isOverLimit(state) ? 'Oylik chegaradan oshdi' : 'Oylik chegaraga yaqin'}
            value={hidden ? HIDDEN : limitLeft(state)}
            valueColor={isOverLimit(state) ? colors.red : colors.label}
            valueWeight="500"
            height={56}
            icon={<Tile icon={category.icon} from={category.colorFrom} to={category.colorTo} size={34} />}
            accessory="forward"
            onPress={() => nav.navigate('CategoryForm', { id: category.id })}
          />
        ))}
      </Group>
    </View>
  );
}

interface OverviewBodyProps {
  data: Overview;
  limits: readonly LimitState[];
  categories: readonly Category[];
  hidden: boolean;
  today: string;
}

function OverviewBody({ data, limits, categories, hidden, today }: OverviewBodyProps) {
  const nav = useNav();
  const { UZS, USD } = data.totals;
  const show = (minor: number, signed = false): string => (hidden ? HIDDEN : formatAmount(minor, 'UZS', { signed }));
  const { year, month, day } = partsOf(today);
  const days = daysInMonth(year, month);
  const bars = Array.from({ length: days }, (_, index) => {
    const found = data.daily.find((item) => partsOf(item.date).day === index + 1);
    return { label: String(index + 1), value: (found?.amountMinor ?? 0) / 100 };
  });
  const walletLine = data.wallets
    .map((wallet) => `${wallet.name} ${hidden ? HIDDEN : formatShort(wallet.balanceMinor, wallet.currency)}`)
    .join(', ');
  const hasDollar = data.wallets.some((wallet) => wallet.currency === 'USD') || USD.netMinor !== 0;
  const openDebts = (): void => nav.navigate('Tabs', { screen: 'Debts' });
  const name = capitalize(monthName(today));
  const empty = !data.hasEntries && UZS.walletsMinor === 0 && !hasDollar;

  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel="Hamyonlar" onPress={() => nav.navigate('Wallets')} style={{ paddingHorizontal: 4, marginTop: 4 }}>
        <Txt weight="500" color={BLUE_GRAY} heading>Hozir qoʻlda</Txt>
        <Txt size={44} weight="700" fit style={{ lineHeight: 50 }}>
          {hidden ? HIDDEN : formatAmount(UZS.walletsMinor)}
          <Txt size={22} weight="600" color={colors.secondary}> soʻm</Txt>
        </Txt>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 }}>
          <Txt size={15} color={BLUE_GRAY} lines={2} style={{ flexShrink: 1 }}>{walletLine}</Txt>
          <Icon name="fwd" size={13} color={BLUE_GRAY} stroke={2.6} />
        </View>
      </Pressable>

      {empty ? (
        <View style={{ marginTop: 16 }}>
          <Group>
            <Row title="Hamyondagi pulni kiriting" subtitle="Naqd va kartada hozir qancha borligini yozing" height={64} titleWeight="600" accessory="forward" onPress={() => nav.navigate('Wallets')} />
            <Row title="Oldingi qarz va kreditlar" subtitle="Bor boʻlsa, hozir qancha qolganini yozing" height={64} titleWeight="600" accessory="forward" onPress={openDebts} />
            <Row title="Birinchi xarajatni yozing" subtitle="Summa va toifa yetarli" height={64} titleWeight="600" accessory="forward" onPress={() => nav.navigate('Entry', {})} />
          </Group>
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
        <FlowCard icon="down" title={`${name}da kirdi`} value={show(data.incomeMinor)} color={colors.green} background={colors.greenSoft} />
        <FlowCard icon="up" title={`${name}da chiqdi`} value={show(data.spentMinor)} color={colors.blue} background={colors.blueSoft} />
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Hisobotni ochish"
        onPress={() => nav.navigate('Tabs', { screen: 'Report' })}
        style={[card, { marginTop: 10, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10 }]}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Txt size={15} weight="600" color={colors.blue}>Bugun</Txt>
          <Txt size={13} color={colors.secondary}>ming soʻm</Txt>
        </View>
        <Txt size={24} weight="700" style={{ marginTop: 1, marginBottom: 8 }}>
          {show(data.todayMinor)}
          <Txt size={15} weight="600" color={colors.secondary}> soʻm</Txt>
        </Txt>
        {hidden ? (
          <View style={{ height: 138, alignItems: 'center', justifyContent: 'center' }}>
            <Txt size={15} color={colors.secondary}>Summalar yashirilgan</Txt>
          </View>
        ) : (
          <DailyBars
            bars={bars}
            highlight={day - 1}
            average={data.spentMinor / 100 / day}
            labels={monthTicks(days, day)}
            description={`${name}ning har kunidagi xarajat. Bugun ${formatMoney(data.todayMinor, 'UZS')}`}
          />
        )}
      </Pressable>

      <LimitCard limits={limits} categories={categories} hidden={hidden} />

      <View style={{ marginTop: 10 }}>
        <Group>
          {UZS.owedToMeMinor > 0 ? <Row title="Menga qaytadi" value={show(UZS.owedToMeMinor, true)} valueColor={colors.green} valueWeight="500" height={46} accessory="forward" onPress={openDebts} /> : null}
          {UZS.iOweMinor > 0 ? <Row title="Men qaytaraman" value={show(-UZS.iOweMinor)} valueColor={colors.label} valueWeight="500" height={46} accessory="forward" onPress={openDebts} /> : null}
          {UZS.loansMinor > 0 ? <Row title="Kredit" value={show(-UZS.loansMinor)} valueColor={colors.label} valueWeight="500" height={46} accessory="forward" onPress={openDebts} /> : null}
          <Row title="Sof holat" value={show(UZS.netMinor)} titleWeight="600" valueWeight="700" valueColor={UZS.netMinor < 0 ? colors.red : colors.label} height={50} />
          {hasDollar ? (
            <Row title="Dollarda sof holat" value={hidden ? HIDDEN : formatShort(USD.netMinor, 'USD')} titleWeight="600" valueWeight="700" valueColor={USD.netMinor < 0 ? colors.red : colors.label} height={50} />
          ) : null}
        </Group>
      </View>
    </>
  );
}

export function OverviewScreen() {
  const nav = useNav();
  const { session } = useSync();
  const today = useToday();
  const overview = useOverview();
  const hide = useHideAmounts();
  const limits = useLimits();
  const categories = useCategories();
  const { run } = useAction();
  const hidden = hide.data ?? false;
  return (
    <Screen sky tabs>
      <Header
        left={
          session ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Profil" onPress={() => nav.navigate('Profile')}>
              <ProfilePhoto user={session.user} size={44} />
            </Pressable>
          ) : (
            <GlassButton icon="person" label="Profil" onPress={() => nav.navigate('Profile')} />
          )
        }
        right={
          <GlassButton
            icon={hidden ? 'eyeOff' : 'eye'}
            label={hidden ? 'Summalarni koʻrsatish' : 'Summalarni yashirish'}
            onPress={() => run((db) => setHideAmounts(db, !hidden))}
          />
        }
      />
      {overview.status === 'loading' || hide.status === 'loading' ? <LoadingState /> : null}
      {overview.status === 'error' ? <ErrorState message={overview.message} onRetry={overview.retry} /> : null}
      {overview.status === 'success' && hide.status !== 'loading' ? <OverviewBody data={overview.data} limits={limits.data ?? []} categories={categories.data ?? []} hidden={hidden} today={today} /> : null}
    </Screen>
  );
}
