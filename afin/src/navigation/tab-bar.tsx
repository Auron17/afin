import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useEffect, useState } from 'react';
import { Animated, Platform, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GlassButton } from '@/ui/controls';
import { Glass, GlassGroup } from '@/ui/glass';
import { Icon } from '@/ui/icon';
import type { IconName } from '@/ui/icon-paths';
import { Txt } from '@/ui/txt';
import { useNav, type TabParams } from './types';

const TABS: Record<keyof TabParams, { icon: IconName; label: string }> = {
  Overview: { icon: 'card', label: 'Umumiy' },
  History: { icon: 'clock', label: 'Tarix' },
  Report: { icon: 'chart', label: 'Hisobot' },
  Debts: { icon: 'people', label: 'Qarz' },
};

const isTab = (name: string): name is keyof TabParams => name in TABS;

const PADDING = 4;

export function TabBar({ state, navigation }: BottomTabBarProps) {
  const root = useNav();
  const insets = useSafeAreaInsets();
  const [width, setWidth] = useState(0);
  const cell = Math.max(0, width - PADDING * 2) / state.routes.length;
  const [position] = useState(() => new Animated.Value(state.index));

  useEffect(() => {
    Animated.spring(position, { toValue: state.index, useNativeDriver: Platform.OS !== 'web', damping: 20, stiffness: 240, mass: 0.9 }).start();
  }, [position, state.index]);

  return (
    <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, pointerEvents: 'box-none' }}>
      <GlassGroup style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 20, paddingBottom: Math.max(insets.bottom - 8, 26) }}>
        <Glass corner={31} interactive style={{ flex: 1, height: 62 }}>
          <View accessibilityRole="tablist" onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={{ flexDirection: 'row', padding: PADDING }}>
            {cell > 0 ? (
              <Animated.View
                style={{
                  position: 'absolute', top: PADDING, left: PADDING, width: cell, height: 54, borderRadius: 27, backgroundColor: 'rgba(60,70,90,0.13)',
                  transform: [{ translateX: Animated.multiply(position, cell) }],
                }}
              />
            ) : null}
            {state.routes.map((route, index) => {
              if (!isTab(route.name)) return null;
              const active = state.index === index;
              const tab = TABS[route.name];
              const color = active ? '#0B5BE0' : '#111214';
              return (
                <Pressable
                  key={route.key}
                  accessibilityRole="tab"
                  accessibilityLabel={tab.label}
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                    if (!active && !event.defaultPrevented) navigation.navigate(route.name);
                  }}
                  style={{ flex: 1, height: 54, alignItems: 'center', justifyContent: 'center', gap: 1 }}
                >
                  <Icon name={tab.icon} size={24} color={color} />
                  <Txt size={11} weight="600" color={color}>{tab.label}</Txt>
                </Pressable>
              );
            })}
          </View>
        </Glass>
        <GlassButton icon="plus" label="Yangi yozuv" tinted size={62} onPress={() => root.navigate('Entry', {})} />
      </GlassGroup>
    </View>
  );
}
