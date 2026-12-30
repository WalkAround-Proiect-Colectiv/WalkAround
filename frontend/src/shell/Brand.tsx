import { View } from 'react-native';
import { Footprints } from 'lucide-react-native';
import { colors, fonts } from '../theme/tokens';
import { Text } from '../theme/typography';

export function BrandMark({ size = 40 }: { size?: number }) {
  return <View accessible={false} style={{ width: size, height: size, borderRadius: size * 0.3, borderCurve: 'continuous', backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
    <Footprints size={size * 0.55} color={colors.white} strokeWidth={2.2} />
  </View>;
}

export function Wordmark({ light = false, size = 24 }: { light?: boolean; size?: number }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
    <BrandMark size={Math.round(size * 1.6)} />
    <Text accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: size, color: light ? colors.white : colors.ink }}>WalkAround</Text>
  </View>;
}
