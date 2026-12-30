import { Linking, Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { CalendarDays, ChevronRight, CloudSun, Flag, Phone, ShieldAlert, type LucideIcon } from 'lucide-react-native';
import RoomPage from '../theme/RoomPage';
import { colors, fonts, MIN_TOUCH, radii, shadows } from '../theme/tokens';
import { Text } from '../theme/typography';
import { useShell } from '../theme/ui';

type Tile = { icon: LucideIcon; title: string; body: string; tint: string; ink: string; run(): void };

function BigTile({ tile }: { tile: Tile }) {
  const Icon = tile.icon;
  return <Pressable accessibilityRole="button" accessibilityLabel={`${tile.title}. ${tile.body}`} onPress={tile.run}
    style={({ pressed }: { pressed: boolean }) => ({
      flexGrow: 1, flexBasis: 280, minHeight: 190, padding: 24, borderRadius: radii.card, borderCurve: 'continuous',
      backgroundColor: tile.tint, justifyContent: 'space-between', boxShadow: shadows.s1, transform: [{ scale: pressed ? 0.985 : 1 }],
    })}>
    <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: 'rgba(255,255,255,0.72)', alignItems: 'center', justifyContent: 'center' }}>
      <Icon size={28} color={tile.ink} strokeWidth={2.1} />
    </View>
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: fonts.display, fontSize: 28, color: colors.ink }}>{tile.title}</Text>
        <Text style={{ fontSize: 15.5, lineHeight: 22, color: colors.ink, marginTop: 4 }}>{tile.body}</Text>
      </View>
      <ChevronRight size={24} color={colors.ink} />
    </View>
  </Pressable>;
}

function SafetyRow({ tile }: { tile: Tile }) {
  const Icon = tile.icon;
  return <Pressable accessibilityRole="button" accessibilityLabel={`${tile.title}. ${tile.body}`} onPress={tile.run}
    style={({ pressed }: { pressed: boolean }) => ({
      flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 76, padding: 14, borderRadius: 26, borderCurve: 'continuous',
      backgroundColor: pressed ? colors.surface2 : colors.surface, boxShadow: shadows.s1,
    })}>
    <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: tile.tint, alignItems: 'center', justifyContent: 'center' }}>
      <Icon size={23} color={tile.ink} strokeWidth={2.2} />
    </View>
    <View style={{ flex: 1 }}>
      <Text style={{ color: colors.ink, fontSize: 16, fontWeight: '700' }}>{tile.title}</Text>
      <Text style={{ color: colors.ink2, fontSize: 14.5, marginTop: 2 }}>{tile.body}</Text>
    </View>
    <ChevronRight size={20} color={colors.ink2} style={{ minWidth: MIN_TOUCH / 2 }} />
  </Pressable>;
}

export default function ExploreScreen() {
  const router = useRouter();
  const { desktop } = useShell();
  const main: Tile[] = [
    { icon: CalendarDays, title: 'Events', body: 'Concerts, festivals and happenings near you.', tint: colors.tint1, ink: '#8A3B10', run: () => router.push('/events') },
    { icon: CloudSun, title: 'Weather activities', body: 'Ideas that fit today’s forecast.', tint: colors.tint3, ink: '#0F5E7A', run: () => router.push('/recommendations') },
  ];
  const safety: Tile[] = [
    { icon: ShieldAlert, title: 'Nearby police stations', body: 'See the closest stations on the map.', tint: colors.tint3, ink: '#0F5E7A', run: () => router.push('/map?safety=police') },
    { icon: Flag, title: 'Report a dangerous area', body: 'Mark a spot so other walkers can avoid it.', tint: colors.dangerBg, ink: colors.danger, run: () => router.push('/map?report=1') },
    { icon: Phone, title: 'Call emergency 112', body: 'EU-wide emergency number, free from any phone.', tint: colors.safeBg, ink: colors.safeInk, run: () => void Linking.openURL('tel:112') },
  ];
  return <RoomPage room="explore" title="Explore" subtitle="Events, weather and safety around you">
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
      {main.map(tile => <BigTile key={tile.title} tile={tile} />)}
    </View>
    <View style={{ gap: 12 }}>
      <View>
        <Text accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 26, color: colors.ink }}>Safety, one tap away</Text>
        <Text style={{ color: colors.ink2, fontSize: 15, marginTop: 2 }}>Help is always a quick action, never buried in a menu.</Text>
      </View>
      <View style={{ flexDirection: desktop ? 'row' : 'column', gap: 12 }}>
        {safety.map(tile => <View key={tile.title} style={{ flex: desktop ? 1 : undefined }}><SafetyRow tile={tile} /></View>)}
      </View>
    </View>
  </RoomPage>;
}
