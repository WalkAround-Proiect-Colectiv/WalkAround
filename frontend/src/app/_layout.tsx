import { Stack } from 'expo-router';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SessionProvider } from '../login/components/SessionProvider';
import ReminderBanner from '../events/components/ReminderBanner';
import AppShell from '../shell/AppShell';
import { useAppFonts } from '../theme/fonts';
import { colors } from '../theme/tokens';

export default function RootLayout() {
  const fontsReady = useAppFonts();
  if (!fontsReady) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  return <SafeAreaProvider>
    <SessionProvider>
      <AppShell>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />
      </AppShell>
      <ReminderBanner />
    </SessionProvider>
  </SafeAreaProvider>;
}
