import * as Updates from 'expo-updates';
import { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from './icon';
import { colors } from './theme';
import { Txt } from './txt';

/** Internet yo'q bo'lsa jim turadi: keyingi ochilishda yana tekshiriladi. */
async function fetchUpdate(): Promise<void> {
  const { isAvailable } = await Updates.checkForUpdateAsync();
  if (isAvailable) await Updates.fetchUpdateAsync();
}

/** Yangilanish yuklanayotganda va tayyor bo'lganda pastda chiqadi. Ochilishdagi tekshiruvni expo-updates o'zi qiladi. */
export function UpdateBanner() {
  const { isDownloading, isUpdatePending } = Updates.useUpdates();
  const [restarting, setRestarting] = useState(false);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!Updates.isEnabled) return undefined;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') fetchUpdate().catch(() => undefined);
    });
    return () => subscription.remove();
  }, []);

  if (!isDownloading && !isUpdatePending) return null;
  const busy = !isUpdatePending || restarting;
  const install = (): void => {
    setRestarting(true);
    Updates.reloadAsync().catch(() => setRestarting(false));
  };
  return (
    <View style={{ backgroundColor: colors.background, paddingHorizontal: 12, paddingTop: 8, paddingBottom: Math.max(insets.bottom, 10) }}>
      <View
        accessibilityRole={isUpdatePending ? 'alert' : 'progressbar'}
        style={{ backgroundColor: colors.blue, borderRadius: 26, borderCurve: 'continuous', paddingVertical: 12, paddingLeft: 14, paddingRight: 10, flexDirection: 'row', alignItems: 'center', gap: 12 }}
      >
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center' }}>
          {busy ? <ActivityIndicator color={colors.surface} /> : <Icon name="down" size={22} color={colors.surface} stroke={2.4} />}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt size={15} weight="700" color={colors.surface}>{isUpdatePending ? 'Yangi versiya tayyor' : 'Yangi versiya yuklanmoqda…'}</Txt>
          <Txt size={13} color="rgba(255,255,255,0.9)">{isUpdatePending ? 'Ilova qayta ishga tushadi' : 'Tugagach, oʻrnatish tugmasi chiqadi'}</Txt>
        </View>
        {isUpdatePending ? (
          <Pressable
            accessibilityRole="button"
            disabled={restarting}
            onPress={install}
            style={({ pressed }) => ({ backgroundColor: colors.surface, height: 44, borderRadius: 22, paddingHorizontal: 16, justifyContent: 'center', opacity: pressed || restarting ? 0.8 : 1 })}
          >
            <Txt size={15} weight="700" color={colors.blueDeep}>Oʻrnatish</Txt>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
