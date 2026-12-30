import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Compass } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, fonts, MIN_TOUCH, radii, shadows } from '../../theme/tokens';
import { Text } from '../../theme/typography';

export const authColors = {
  primary: colors.primary,
  danger: colors.danger,
  dangerBg: colors.dangerBg,
  text: colors.ink,
  muted: colors.ink2,
  border: colors.line,
  background: colors.bg,
  surface: colors.surface,
  blueTint: colors.primarySoft,
  onPrimary: colors.onPrimary,
  successBg: colors.safeBg,
  successInk: colors.safeInk,
  placeholder: colors.placeholder,
  surface2: colors.surface2,
  scrim: colors.scrim,
};

export default function AuthLayout({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return <View style={layout.screen}>
    <StatusBar style="dark" />
    <View style={[layout.header, { paddingTop: Math.max(insets.top, 12) }]}>
      <View style={layout.brand}>
        <View style={layout.brandMark}><Compass size={22} color={colors.onPrimary} strokeWidth={2.2} /></View>
        <Text style={layout.brandText}>WalkAround</Text>
      </View>
    </View>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[layout.content, { paddingBottom: Math.max(insets.bottom, 24) }]}>
      <View style={authStyles.card}>{children}</View>
    </ScrollView>
  </View>;
}

const layout = StyleSheet.create({
  screen: { flex: 1, backgroundColor: authColors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, paddingBottom: 8 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandMark: { width: 40, height: 40, borderRadius: radii.pill, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  brandText: { fontFamily: fonts.display, fontSize: 24, color: colors.ink },
  content: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 16, paddingTop: 16 },
});

export const authStyles = StyleSheet.create({
  card: {
    width: '100%', maxWidth: 440, alignItems: 'center', paddingVertical: 36, gap: 24, backgroundColor: authColors.surface,
    borderRadius: radii.sheet, borderCurve: 'continuous', boxShadow: shadows.s2,
  } as ViewStyle,
  intro: { alignItems: 'center', gap: 12, paddingHorizontal: 28, width: '100%' },
  icon: { width: 72, height: 72, borderRadius: 26, borderCurve: 'continuous', backgroundColor: colors.tint2, alignItems: 'center', justifyContent: 'center', marginBottom: 8 } as ViewStyle,
  title: { fontFamily: fonts.display, fontSize: 32, lineHeight: 38, textAlign: 'center', color: authColors.text },
  description: { fontSize: 16, lineHeight: 24, textAlign: 'center', color: authColors.muted },
  note: { fontSize: 13, lineHeight: 20, textAlign: 'center', color: authColors.muted, paddingHorizontal: 28 },
  error: { fontSize: 14, lineHeight: 21, color: colors.danger, textAlign: 'center', padding: 14, marginHorizontal: 20, borderRadius: radii.input, borderCurve: 'continuous', backgroundColor: authColors.dangerBg } as ViewStyle,
  progress: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16 },
  progressText: { fontSize: 14, color: authColors.muted },
  footer: { alignItems: 'center', width: '100%', borderTopWidth: 1, borderColor: authColors.border, paddingTop: 20, paddingHorizontal: 16, gap: 4 },
  link: { color: authColors.primary, fontFamily: fonts.bold, fontSize: 15, lineHeight: 22, textAlign: 'center', padding: 12, minHeight: MIN_TOUCH },
  primaryLink: { color: authColors.onPrimary, backgroundColor: authColors.primary, fontFamily: fonts.bold, fontSize: 16, lineHeight: 24, paddingVertical: 12, paddingHorizontal: 28, borderRadius: radii.pill, textAlign: 'center', overflow: 'hidden', minHeight: MIN_TOUCH },
});
