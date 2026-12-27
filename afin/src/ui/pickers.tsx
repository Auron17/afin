import { useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addDays, addMonths, capitalize, dayLabel, daysInMonth, monthName, monthOf, monthStart, partsOf, toIso, weekdayIndex } from '@/domain/dates';
import { useToday } from '@/hooks/use-today';
import { Button, GlassButton } from './controls';
import { Group, Row } from './list';
import { colors } from './theme';
import { Txt } from './txt';

interface PopupProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}

function Popup({ visible, title, onClose, children }: PopupProps) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityLabel="Yopish" onPress={onClose} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(10,20,40,0.28)' }} />
        <View
          style={{
            margin: 8, maxHeight: '80%', backgroundColor: colors.background, borderRadius: 38, borderCurve: 'continuous',
            paddingHorizontal: 16, paddingTop: 20, paddingBottom: Math.max(insets.bottom, 16), gap: 14,
          }}
        >
          <Txt size={20} weight="700" align="center" heading>{title}</Txt>
          {children}
        </View>
      </View>
    </Modal>
  );
}

export interface PickerOption {
  value: string;
  label: string;
  hint?: string;
  icon?: ReactNode;
}

interface PickerRowProps {
  title: string;
  options: readonly PickerOption[];
  value: string | null;
  placeholder?: string;
  onChange: (value: string) => void;
}

export function PickerRow({ title, options, value, placeholder = 'Tanlanmagan', onChange }: PickerRowProps) {
  const [open, setOpen] = useState(false);
  const current = options.find((option) => option.value === value);
  return (
    <>
      <Row title={title} value={current?.label ?? placeholder} accessory="picker" height={48} onPress={() => setOpen(true)} />
      <Popup visible={open} title={title} onClose={() => setOpen(false)}>
        <ScrollView style={{ flexGrow: 0 }} showsVerticalScrollIndicator={false}>
          <Group>
            {options.map((option) => (
              <Row
                key={option.value}
                title={option.label}
                subtitle={option.hint}
                icon={option.icon}
                accessory={option.value === value ? 'check' : undefined}
                onPress={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
              />
            ))}
          </Group>
        </ScrollView>
      </Popup>
    </>
  );
}

const WEEK = ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'] as const;

interface CalendarProps {
  value: string;
  min?: string;
  max?: string;
  onPick: (iso: string) => void;
}

function Calendar({ value, min, max, onPick }: CalendarProps) {
  const today = useToday();
  const [month, setMonth] = useState(monthOf(value));
  const first = monthStart(month);
  const { year, month: number } = partsOf(first);
  const cells: (number | null)[] = [
    ...Array.from({ length: weekdayIndex(first) }, () => null),
    ...Array.from({ length: daysInMonth(year, number) }, (_, index) => index + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, index) => cells.slice(index * 7, index * 7 + 7));
  return (
    <View style={{ backgroundColor: colors.surface, borderRadius: 26, padding: 12, gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <GlassButton icon="back" label="Oldingi oy" size={40} onPress={() => setMonth(monthOf(addMonths(first, -1)))} />
        <Txt weight="600">{`${capitalize(monthName(first))} ${year}`}</Txt>
        <GlassButton icon="fwd" label="Keyingi oy" size={40} onPress={() => setMonth(monthOf(addMonths(first, 1)))} />
      </View>
      <View style={{ flexDirection: 'row' }}>
        {WEEK.map((day) => (
          <View key={day} style={{ flex: 1, paddingVertical: 6 }}>
            <Txt size={12} color={colors.secondary} align="center">{day}</Txt>
          </View>
        ))}
      </View>
      {weeks.map((week, row) => (
        <View key={row} style={{ flexDirection: 'row' }}>
          {week.map((day, column) => {
            if (day === null) return <View key={column} style={{ flex: 1, height: 44 }} />;
            const iso = toIso(year, number, day);
            const disabled = (min !== undefined && iso < min) || (max !== undefined && iso > max);
            const selected = iso === value;
            return (
              <Pressable
                key={column}
                accessibilityRole="button"
                accessibilityLabel={dayLabel(iso, today)}
                accessibilityState={{ selected, disabled }}
                disabled={disabled}
                onPress={() => onPick(iso)}
                style={{ flex: 1, height: 44, alignItems: 'center', justifyContent: 'center' }}
              >
                <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: selected ? colors.blue : 'transparent' }}>
                  <Txt weight={selected || iso === today ? '600' : '400'} color={selected ? colors.surface : disabled ? colors.chevron : iso === today ? colors.blue : colors.label}>
                    {String(day)}
                  </Txt>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

interface DateRowProps {
  title: string;
  value: string | null;
  onChange: (iso: string) => void;
  min?: string;
  max?: string;
  /** Berilsa, sanani olib tashlash mumkin bo'ladi */
  onClear?: () => void;
}

export function DateRow({ title, value, onChange, min, max, onClear }: DateRowProps) {
  const today = useToday();
  const [open, setOpen] = useState(false);
  const pick = (iso: string): void => {
    onChange(iso);
    setOpen(false);
  };
  const yesterday = addDays(today, -1);
  const quick = [today, yesterday].filter((iso) => (min === undefined || iso >= min) && (max === undefined || iso <= max) && max !== undefined);
  return (
    <>
      <Row title={title} value={value ? dayLabel(value, today) : 'Tanlanmagan'} accessory="picker" height={48} onPress={() => setOpen(true)} />
      <Popup visible={open} title={title} onClose={() => setOpen(false)}>
        {quick.length > 0 ? (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {quick.map((iso) => (
              <View key={iso} style={{ flex: 1 }}>
                <Button title={dayLabel(iso, today)} variant={iso === value ? 'soft' : 'plain'} onPress={() => pick(iso)} />
              </View>
            ))}
          </View>
        ) : null}
        <Calendar value={value ?? today} min={min} max={max} onPick={pick} />
        {onClear && value ? (
          <Button
            title="Sanasiz qoldirish"
            variant="plain"
            onPress={() => {
              onClear();
              setOpen(false);
            }}
          />
        ) : null}
      </Popup>
    </>
  );
}
