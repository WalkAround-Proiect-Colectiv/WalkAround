import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Redirect, Stack, useGlobalSearchParams, usePathname } from 'expo-router';
import { useSession } from '../../login/components/SessionProvider';
import { buildRedirectTarget } from '../../login/api/redirect';

export default function AppLayout() {
  const { session, ready } = useSession();
  const pathname = usePathname();
  const params = useGlobalSearchParams<Record<string, string | string[]>>();

  if (!ready) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color="#0065EB" accessibilityLabel="Restoring session" />
      </View>
    );
  }

  if (!session) {
    const redirect = buildRedirectTarget(pathname, params);
    return redirect
      ? <Redirect href={{ pathname: '/login', params: { redirect } }} />
      : <Redirect href="/login" />;
  }

  return <Stack screenOptions={{ headerShown: false }} />;
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#ffffff' },
});
