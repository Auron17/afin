import { View } from 'react-native';
import { isOverLimit, limitLeft } from '@/domain/limit';
import { formatAmount } from '@/domain/money';
import { useCategories, useLimits } from '@/hooks/queries';
import { useNav } from '@/navigation/types';
import { isPickable } from '@/services/category-service';
import { GlassButton } from '@/ui/controls';
import { Tile } from '@/ui/icon';
import { Header, Screen } from '@/ui/layout';
import { Footnote, Group, Row } from '@/ui/list';
import { ErrorState, LoadingState } from '@/ui/states';
import { colors } from '@/ui/theme';

export function CategoriesScreen() {
  const nav = useNav();
  const categories = useCategories();
  const limits = useLimits();
  const failed = [categories, limits].find((query) => query.status === 'error');
  return (
    <Screen>
      <Header
        title="Toifalar"
        left={<GlassButton icon="back" label="Orqaga" onPress={() => nav.goBack()} />}
        right={<GlassButton icon="plus" label="Yangi toifa" color={colors.blue} onPress={() => nav.navigate('CategoryForm', {})} />}
      />
      {failed?.status === 'error' ? <ErrorState message={failed.message} onRetry={failed.retry} /> : null}
      {categories.status === 'loading' || limits.status === 'loading' ? <LoadingState /> : null}
      {categories.status === 'success' && limits.status === 'success' ? (
        <View style={{ gap: 8, marginTop: 14 }}>
          <Group inset={62}>
            {categories.data.filter(isPickable).map((category) => {
              const state = limits.data.find((one) => one.categoryId === category.id);
              return (
                <Row
                  key={category.id}
                  title={category.name}
                  subtitle={state ? `Oyiga ${formatAmount(state.limitMinor)}` : undefined}
                  value={state ? limitLeft(state) : undefined}
                  valueColor={state && isOverLimit(state) ? colors.red : colors.secondary}
                  height={56}
                  icon={<Tile icon={category.icon} from={category.colorFrom} to={category.colorTo} size={34} />}
                  accessory="forward"
                  onPress={() => nav.navigate('CategoryForm', { id: category.id })}
                />
              );
            })}
          </Group>
          <Footnote>Toifani bosib, nomini oʻzgartiring yoki oylik chegara qoʻying.</Footnote>
        </View>
      ) : null}
    </Screen>
  );
}
