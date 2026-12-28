import { useEffect, useRef, type ComponentRef } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import type { Category } from '@/domain/types';
import { Icon, Tile } from './icon';
import { colors } from './theme';
import { Txt } from './txt';

interface CategoryPickerProps {
  categories: readonly Category[];
  value: string | null;
  onChange: (id: string) => void;
  onCreate: () => void;
}

export function CategoryPicker({ categories, value, onChange, onCreate }: CategoryPickerProps) {
  const { width } = useWindowDimensions();
  // Beshinchisining cheti ko'rinib turadi, surish mumkinligi bilinadi
  const cell = Math.min(84, (Math.min(width, 480) - 20) / 4.6);
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  const position = categories.findIndex((category) => category.id === value);
  // Toifani ilova o'zi topgan bo'lsa, u ekrandan tashqarida qolib ketmasin
  useEffect(() => {
    if (position >= 0) list.current?.scrollTo({ x: Math.max(0, (position - 1.5) * cell), animated: true });
  }, [position, cell]);
  return (
    <ScrollView ref={list} horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 4 }}>
      {categories.map((category) => {
        const active = category.id === value;
        return (
          <Pressable
            key={category.id}
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            accessibilityLabel={category.name}
            onPress={() => onChange(category.id)}
            style={{
              width: cell, alignItems: 'center', gap: 5, paddingTop: 9, paddingBottom: 8, borderRadius: 20,
              backgroundColor: active ? colors.surface : 'transparent', boxShadow: active ? '0 3px 12px rgba(0,0,0,0.08)' : undefined,
            }}
          >
            <Tile icon={category.icon} from={category.colorFrom} to={category.colorTo} size={42} />
            <Txt size={12} weight={active ? '600' : '500'} lines={1}>{category.name}</Txt>
          </Pressable>
        );
      })}
      <Pressable accessibilityRole="button" accessibilityLabel="Yangi toifa" onPress={onCreate} style={{ width: cell, alignItems: 'center', gap: 5, paddingTop: 9, paddingBottom: 8 }}>
        <View style={{ width: 42, height: 42, borderRadius: 12, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="plus" size={22} color={colors.blue} stroke={2.4} />
        </View>
        <Txt size={12} weight="500" lines={1}>Yangi</Txt>
      </Pressable>
    </ScrollView>
  );
}
