import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { Db } from '@/db/driver';
import { DbProvider } from '@/db/provider';
import { RootNavigator } from '@/navigation/root';
import { SyncProvider } from '@/sync/provider';
import { UpdateBanner } from '@/ui/update-banner';

interface AppProps {
  prepare?: (db: Db) => Promise<void>;
  restore?: (db: Db) => Promise<void>;
}

export function App({ prepare, restore }: AppProps) {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <View style={{ flex: 1 }}>
        <View style={{ flex: 1 }}>
          <DbProvider prepare={prepare} restore={restore}>
            <SyncProvider>
              <RootNavigator />
            </SyncProvider>
          </DbProvider>
        </View>
        <UpdateBanner />
      </View>
    </SafeAreaProvider>
  );
}
