import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { CATEGORY_SEEDS } from '@/db/seed';
import { formatAmount, groupTyped, parseDecimal, toMinor } from '@/domain/money';
import type { Category, CategoryNature } from '@/domain/types';
import { useCategories } from '@/hooks/queries';
import { useAction } from '@/hooks/use-action';
import type { RootStackParams } from '@/navigation/types';
import { deleteCategory, isPickable, isRemovable, saveCategory } from '@/services/category-service';
import { ConfirmDelete } from '@/ui/confirm-delete';
import { GlassButton, Segmented } from '@/ui/controls';
import { Icon, Tile } from '@/ui/icon';
import type { IconName } from '@/ui/icon-paths';
import { FormScreen } from '@/ui/layout';
import { Field, Footnote, Group } from '@/ui/list';
import { ErrorState, InlineError, LoadingState } from '@/ui/states';
import { card, colors } from '@/ui/theme';
import { Txt } from '@/ui/txt';

const ICONS: readonly { icon: IconName; label: string }[] = [
  { icon: 'cart', label: 'Savat' }, { icon: 'cup', label: 'Piyola' }, { icon: 'car', label: 'Mashina' }, { icon: 'house', label: 'Uy' },
  { icon: 'shirt', label: 'Kiyim' }, { icon: 'heart', label: 'Yurak' }, { icon: 'book', label: 'Kitob' }, { icon: 'phone', label: 'Telefon' },
  { icon: 'clock', label: 'Soat' }, { icon: 'people', label: 'Odamlar' }, { icon: 'person', label: 'Odam' }, { icon: 'headphones', label: 'Quloqchin' },
  { icon: 'dollar', label: 'Dollar' }, { icon: 'card', label: 'Karta' }, { icon: 'bulb', label: 'Chiroq' }, { icon: 'dots', label: 'Nuqtalar' },
];
const COLORS = CATEGORY_SEEDS.filter((seed, index) => CATEGORY_SEEDS.findIndex((one) => one.from === seed.from) === index).map(({ from, to }) => ({ from, to }));
const NATURES: readonly { value: CategoryNature; label: string }[] = [{ value: 'need', label: 'Zarur' }, { value: 'want', label: 'Xohish' }];

const cell = { width: '12.5%', alignItems: 'center', justifyContent: 'center', height: 48 } as const;

function CategoryForm({ category, onClose }: { category: Category | null; onClose: () => void }) {
  const { run, pending, error, clearError } = useAction();
  const [name, setName] = useState(category?.name ?? '');
  const [icon, setIcon] = useState(category?.icon ?? 'heart');
  const [color, setColor] = useState(category ? { from: category.colorFrom, to: category.colorTo } : { from: '#5AC8D8', to: '#148F9F' });
  const [nature, setNature] = useState<CategoryNature>(category?.nature ?? 'want');
  const [limit, setLimit] = useState(category?.monthlyLimitMinor ? formatAmount(category.monthlyLimitMinor) : '');
  const save = (): void =>
    run(
      (db) => saveCategory(db, {
        id: category?.id ?? null, name, icon, colorFrom: color.from, colorTo: color.to, nature,
        monthlyLimitMinor: limit.trim() ? toMinor(parseDecimal(limit) ?? 0) : null,
      }),
      onClose,
    );
  return (
    <FormScreen title={category ? category.name : 'Yangi toifa'} onClose={onClose} right={<GlassButton icon="check" label="Saqlash" tinted disabled={pending} onPress={save} />}>
      <View style={{ gap: 14 }}>
        <View style={{ alignItems: 'center' }}><Tile icon={icon} from={color.from} to={color.to} size={72} /></View>
        <InlineError message={error} />
        <View style={{ gap: 7 }}>
          <Group>
            <Field label="Nomi" value={name} placeholder="Sport" onChange={(text) => { clearError(); setName(text); }} />
            <Field label="Oylik chegara, soʻm" value={limit} placeholder="Yoʻq" keyboard="number-pad" onChange={(text) => { clearError(); setLimit(groupTyped(text)); }} />
          </Group>
          <Footnote>Chegaraga yaqinlashsangiz yoki oshsangiz, asosiy oynada va yozuv qoʻshayotganda koʻrinadi. Kerak boʻlmasa, boʻsh qoldiring.</Footnote>
        </View>
        <View style={{ gap: 7 }}>
          <Segmented options={NATURES} value={nature} onChange={setNature} />
          <Footnote>{nature === 'want' ? 'Odatdagidan koʻp ketsa, oy yakunida ortiqcha deb belgilanadi.' : 'Odatdagidek ketsa, oy yakunida toʻgʻri deb belgilanadi.'}</Footnote>
        </View>
        <View style={[card, { padding: 8, flexDirection: 'row', flexWrap: 'wrap' }]}>
          {ICONS.map((one) => (
            <Pressable key={one.icon} accessibilityRole="radio" accessibilityLabel={one.label} accessibilityState={{ checked: one.icon === icon }} onPress={() => setIcon(one.icon)} style={cell}>
              <View style={{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: one.icon === icon ? colors.blueSoft : 'transparent' }}>
                <Icon name={one.icon} size={24} color={one.icon === icon ? colors.blueDeep : colors.secondary} />
              </View>
            </Pressable>
          ))}
        </View>
        <View style={[card, { padding: 8, flexDirection: 'row', flexWrap: 'wrap' }]}>
          {COLORS.map((one, index) => (
            <Pressable key={one.from} accessibilityRole="radio" accessibilityLabel={`${index + 1}-rang`} accessibilityState={{ checked: one.from === color.from }} onPress={() => setColor(one)} style={cell}>
              <View style={{ width: 38, height: 38, borderRadius: 19, borderWidth: 2, borderColor: one.from === color.from ? one.to : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: one.to }} />
              </View>
            </Pressable>
          ))}
        </View>
        {category && isRemovable(category) ? (
          <ConfirmDelete title="Toifani oʻchirish" question="Toifa tanlovdan olinadi. Eski yozuvlar shu nom bilan qoladi." pending={pending} onConfirm={() => run((db) => deleteCategory(db, category.id), onClose)} />
        ) : null}
        {category && !isRemovable(category) ? <Txt size={13} color={colors.secondary} align="center">Bu toifa doim qoladi: toifasi topilmagan yozuvlar shu yerga tushadi.</Txt> : null}
      </View>
    </FormScreen>
  );
}

export function CategoryFormScreen({ navigation, route }: NativeStackScreenProps<RootStackParams, 'CategoryForm'>) {
  const categories = useCategories();
  const { id } = route.params;
  const close = (): void => navigation.goBack();
  if (categories.status === 'loading') return <FormScreen title="Toifa" onClose={close}><LoadingState /></FormScreen>;
  if (categories.status === 'error') return <FormScreen title="Toifa" onClose={close}><ErrorState message={categories.message} onRetry={categories.retry} /></FormScreen>;
  return <CategoryForm category={categories.data.find((category) => category.id === id && isPickable(category)) ?? null} onClose={close} />;
}
