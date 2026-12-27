import { Pressable, ScrollView, useWindowDimensions } from 'react-native';
import type { Category } from '@/domain/types';
import { Tile } from './icon';
import { colors } from './theme';
import { Txt } from './txt';

interface CategoryPickerProps {
  categories: readonly Category[];
  value: string | null;
  onChange: (id: string) => void;
}

export function CategoryPicker({ categories, value, onChange }: CategoryPickerProps) {
  const { width } = useWindowDimensions();
  // Beshinchisining cheti ko'rinib turadi, surish mumkinligi bilinadi
  const cell = Math.min(84, (Math.min(width, 480) - 20) / 4.6);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 4 }}>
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
    </ScrollView>
  );
}
