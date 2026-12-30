import type { ReactNode } from 'react';
import { Pressable, ScrollView, View, type ViewStyle } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, fonts, MIN_TOUCH, radii, rooms, type RoomKey } from './tokens';
import { Text } from './typography';
import { useShell } from './ui';

export default function RoomPage({
  room, title, subtitle, right, back, children,
}: {
  room: RoomKey;
  title: string;
  subtitle?: string;
  right?: ReactNode;
  back?: boolean;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { desktop, topOffset, bottomOffset } = useShell();
  const { field } = rooms[room];
  const horizontal = desktop ? 56 : 20;
  return <View style={{ flex: 1, backgroundColor: field }}>
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ flexGrow: 1 }}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}>
      <View style={{
        paddingTop: desktop ? topOffset + 36 : Math.max(insets.top, 12) + 14,
        paddingBottom: desktop ? 28 : 22,
        paddingHorizontal: horizontal,
        gap: 12,
      }}>
        {back && <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()}
          style={{ width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: radii.pill, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}>
          <ArrowLeft size={20} color={colors.ink} strokeWidth={2.2} />
        </Pressable>}
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, paddingRight: desktop ? 84 : 0 }}>
          <View style={{ flexShrink: 1 }}>
            <Text accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: desktop ? 58 : 40, lineHeight: desktop ? 62 : 44, color: colors.ink }}>{title}</Text>
            {!!subtitle && <Text style={{ color: colors.ink, fontSize: desktop ? 17 : 15.5, marginTop: 6 }}>{subtitle}</Text>}
          </View>
          {right}
        </View>
      </View>
      <View style={{
        flexGrow: 1,
        backgroundColor: colors.bg,
        borderTopLeftRadius: desktop ? 44 : radii.sheet,
        borderTopRightRadius: desktop ? 44 : radii.sheet,
        borderCurve: 'continuous',
        paddingTop: desktop ? 40 : 24,
        paddingHorizontal: desktop ? 56 : 16,
        paddingBottom: bottomOffset + (desktop ? 72 : 24),
        boxShadow: '0 -8px 30px -18px rgba(16, 24, 32, 0.3)',
      } as ViewStyle}>
        <View style={{ width: '100%', maxWidth: 1240, alignSelf: 'center', gap: 24 }}>{children}</View>
      </View>
    </ScrollView>
  </View>;
}
