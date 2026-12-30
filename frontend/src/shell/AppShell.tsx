import { useState, type ReactNode } from 'react';
import { Linking, Modal, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronUp, Flag, Phone, ShieldCheck, ShieldAlert, X, type LucideIcon } from 'lucide-react-native';
import { useSession } from '../login/components/SessionProvider';
import { colors, DESKTOP_BREAKPOINT, fonts, MIN_TOUCH, NAV_HEIGHT_DESKTOP, radii, rooms, shadows } from '../theme/tokens';
import { Text } from '../theme/typography';
import { ShellContext } from '../theme/ui';
import { BrandMark, Wordmark } from './Brand';
import { ROOM_ITEMS, roomForPath, showsShell } from './rooms';

const DOCK_HEIGHT = 96;

function greeting(first?: string | null) {
  const hour = new Date().getHours();
  const part = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  return first ? `${part}, ${first}` : part;
}

function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  return <View accessible={false} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.tint1, alignItems: 'center', justifyContent: 'center' }}>
    <Text style={{ color: '#8A3B10', fontWeight: '800', fontSize: size * 0.4 }}>{(name.trim()[0] ?? 'W').toUpperCase()}</Text>
  </View>;
}

function DesktopNav({ active }: { active: string | null }) {
  const router = useRouter();
  const { session } = useSession();
  const name = session?.user.firstName || session?.user.username || '';
  return <View style={{
    position: 'absolute', top: 0, left: 0, right: 0, height: NAV_HEIGHT_DESKTOP, zIndex: 40,
    flexDirection: 'row', alignItems: 'center', gap: 28, paddingHorizontal: 32,
    backgroundColor: 'rgba(255, 248, 236, 0.96)', boxShadow: '0 1px 0 rgba(15, 61, 62, 0.08)',
  }}>
    <Pressable accessibilityRole="link" accessibilityLabel="WalkAround home" onPress={() => router.push('/')}><Wordmark /></Pressable>
    <View accessibilityRole="menu" style={{ flexDirection: 'row', gap: 4, flex: 1 }}>
      {ROOM_ITEMS.map(item => {
        const selected = active === item.key;
        const Icon = item.icon;
        return <Pressable key={item.key} accessibilityRole="menuitem" accessibilityState={{ selected }} onPress={() => router.push(item.href)}
          style={(state: { pressed: boolean; hovered?: boolean }) => ({
            minHeight: MIN_TOUCH, paddingHorizontal: 16, borderRadius: radii.pill, flexDirection: 'row', alignItems: 'center', gap: 8,
            backgroundColor: selected ? rooms[item.key].field : state.hovered ? 'rgba(15, 61, 62, 0.06)' : 'transparent',
          })}>
          <Icon size={19} color={selected ? rooms[item.key].stamp : colors.ink2} strokeWidth={2.2} />
          <Text style={{ color: selected ? rooms[item.key].stamp : colors.ink2, fontSize: 15.5, fontWeight: '700' }}>{rooms[item.key].label}</Text>
        </Pressable>;
      })}
    </View>
    {session
      ? <Pressable accessibilityRole="button" accessibilityLabel="Your account" onPress={() => router.push('/account')} style={{ minWidth: MIN_TOUCH, minHeight: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' }}>
        <Avatar name={name || 'W'} />
      </Pressable>
      : <Pressable accessibilityRole="button" onPress={() => router.push('/login')}
        style={{ minHeight: MIN_TOUCH, paddingHorizontal: 22, borderRadius: radii.pill, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: colors.white, fontWeight: '700', fontSize: 15 }}>Sign in</Text>
      </Pressable>}
  </View>;
}

function ShieldButton({ onPress, style }: { onPress(): void; style: object }) {
  return <Pressable accessibilityRole="button" accessibilityLabel="Safety quick actions" onPress={onPress}
    style={({ pressed }: { pressed: boolean }) => [{
      width: 56, height: 56, borderRadius: 28, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center',
      boxShadow: shadows.float, transform: [{ scale: pressed ? 0.96 : 1 }],
    }, style]}>
    <ShieldCheck size={26} color={colors.primary} strokeWidth={2.2} />
  </Pressable>;
}

function MobileDock({ active, onOpenHub, onOpenSafety }: { active: string | null; onOpenHub(): void; onOpenSafety(): void }) {
  const insets = useSafeAreaInsets();
  const item = ROOM_ITEMS.find(entry => entry.key === active);
  const Icon = item?.icon;
  const label = active ? rooms[active as keyof typeof rooms].label : 'Menu';
  return <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: Math.max(insets.bottom, 12) + 4, zIndex: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}. Open navigation`} onPress={onOpenHub}
      style={({ pressed }: { pressed: boolean }) => ({
        height: 60, paddingLeft: 8, paddingRight: 20, borderRadius: 30, backgroundColor: colors.ink, flexDirection: 'row', alignItems: 'center', gap: 10,
        boxShadow: '0 14px 30px -10px rgba(10, 16, 24, 0.55)', transform: [{ scale: pressed ? 0.97 : 1 }],
      })}>
      <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: item ? rooms[item.key].field : colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
        {Icon ? <Icon size={22} color={rooms[item!.key].stamp} strokeWidth={2.2} /> : <BrandMark size={28} />}
      </View>
      <Text style={{ color: colors.white, fontFamily: fonts.display, fontSize: 19 }}>{label}</Text>
      <ChevronUp size={18} color={colors.white} />
    </Pressable>
    <ShieldButton onPress={onOpenSafety} style={{}} />
  </View>;
}

function Postcard({ item, active, onPress }: { item: (typeof ROOM_ITEMS)[number]; active: boolean; onPress(): void }) {
  const room = rooms[item.key];
  const Icon = item.icon;
  return <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} accessibilityLabel={`${room.label}. ${room.line}`} onPress={onPress}
    style={({ pressed }: { pressed: boolean }) => ({
      flexBasis: item.key === 'map' ? '100%' : '47%', flexGrow: 1, minHeight: item.key === 'map' ? 130 : 150, padding: 18, borderRadius: 30, borderCurve: 'continuous',
      backgroundColor: room.field, justifyContent: 'space-between', boxShadow: shadows.s1, transform: [{ scale: pressed ? 0.98 : 1 }],
      borderWidth: active ? 2 : 0, borderColor: room.stamp,
    })}>
    <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.7)', alignItems: 'center', justifyContent: 'center' }}>
      <Icon size={24} color={room.stamp} strokeWidth={2.2} />
    </View>
    <View>
      <Text style={{ fontFamily: fonts.display, fontSize: 26, color: colors.ink }}>{room.label}</Text>
      <Text style={{ fontSize: 14.5, color: colors.ink, marginTop: 2 }}>{room.line}</Text>
    </View>
  </Pressable>;
}

function Hub({ active, onClose, onGo }: { active: string | null; onClose(): void; onGo(href: (typeof ROOM_ITEMS)[number]['href']): void }) {
  const insets = useSafeAreaInsets();
  const { session } = useSession();
  return <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ paddingTop: Math.max(insets.top, 12) + 22, paddingHorizontal: 18, paddingBottom: Math.max(insets.bottom, 12) + 110, gap: 16 }}>
        <View>
          <Text accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 36, lineHeight: 40, color: colors.ink }}>{greeting(session?.user.firstName)}</Text>
          <Text style={{ color: colors.ink2, fontSize: 17, marginTop: 6 }}>Pick a postcard to go somewhere.</Text>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
          {ROOM_ITEMS.map(item => <Postcard key={item.key} item={item} active={active === item.key} onPress={() => onGo(item.href)} />)}
        </View>
      </ScrollView>
      <Pressable accessibilityRole="button" accessibilityLabel="Close navigation" onPress={onClose}
        style={{ position: 'absolute', alignSelf: 'center', bottom: Math.max(insets.bottom, 12) + 4, height: 60, paddingHorizontal: 24, borderRadius: 30, backgroundColor: colors.ink, flexDirection: 'row', alignItems: 'center', gap: 10, boxShadow: shadows.float }}>
        <X size={20} color={colors.white} />
        <Text style={{ color: colors.white, fontFamily: fonts.display, fontSize: 19 }}>Close</Text>
      </Pressable>
    </View>
  </Modal>;
}

type SafetyAction = { icon: LucideIcon; title: string; body: string; tint: string; ink: string; run(): void };

function SafetyTray({ onClose, desktop }: { onClose(): void; desktop: boolean }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const go = (href: string) => { onClose(); router.push(href as never); };
  const actions: SafetyAction[] = [
    { icon: ShieldAlert, title: 'Nearby police stations', body: 'Find the closest station on the map.', tint: colors.tint3, ink: '#0F5E7A', run: () => go('/map?safety=police') },
    { icon: Flag, title: 'Report a dangerous area', body: 'Mark a spot so others can avoid it.', tint: colors.dangerBg, ink: colors.danger, run: () => go('/map?report=1') },
    { icon: Phone, title: 'Call emergency 112', body: 'EU-wide emergency number, free from any phone.', tint: colors.safeBg, ink: colors.safeInk, run: () => { onClose(); void Linking.openURL('tel:112'); } },
  ];
  return <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
    <Pressable accessibilityLabel="Close safety actions" onPress={onClose} style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: desktop ? 'flex-start' : 'flex-end', alignItems: desktop ? 'flex-end' : 'stretch', padding: desktop ? 28 : 0, paddingTop: desktop ? NAV_HEIGHT_DESKTOP + 20 : 0 }}>
      <Pressable accessible={false} style={{
        width: desktop ? 420 : '100%', backgroundColor: colors.bg, padding: 20, gap: 12,
        borderRadius: desktop ? 32 : 0, borderTopLeftRadius: 32, borderTopRightRadius: 32, borderCurve: 'continuous',
        paddingBottom: Math.max(insets.bottom, 12) + 16, boxShadow: shadows.s3,
      }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View>
            <Text accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 26, color: colors.ink }}>Stay safe</Text>
            <Text style={{ color: colors.ink2, fontSize: 14.5, marginTop: 2 }}>Quick help, one tap away.</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={{ width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: 22, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' }}>
            <X size={20} color={colors.ink} />
          </Pressable>
        </View>
        {actions.map(action => {
          const Icon = action.icon;
          return <Pressable key={action.title} accessibilityRole="button" accessibilityLabel={`${action.title}. ${action.body}`} onPress={action.run}
            style={({ pressed }: { pressed: boolean }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 24, borderCurve: 'continuous', backgroundColor: pressed ? colors.surface2 : colors.surface, boxShadow: shadows.s1 })}>
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: action.tint, alignItems: 'center', justifyContent: 'center' }}>
              <Icon size={23} color={action.ink} strokeWidth={2.2} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.ink, fontSize: 16, fontWeight: '700' }}>{action.title}</Text>
              <Text style={{ color: colors.ink2, fontSize: 14, marginTop: 2 }}>{action.body}</Text>
            </View>
          </Pressable>;
        })}
      </Pressable>
    </Pressable>
  </Modal>;
}

export default function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [hubOpen, setHubOpen] = useState(false);
  const [safetyOpen, setSafetyOpen] = useState(false);
  const desktop = width >= DESKTOP_BREAKPOINT;
  const chrome = showsShell(pathname);
  const active = roomForPath(pathname);
  const metrics = {
    desktop: desktop && chrome,
    topOffset: desktop && chrome ? NAV_HEIGHT_DESKTOP : 0,
    bottomOffset: !desktop && chrome ? DOCK_HEIGHT + Math.max(insets.bottom, 12) : 0,
  };
  return <ShellContext value={metrics}>
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ flex: 1 }}>{children}</View>
      {chrome && desktop && <DesktopNav active={active} />}
      {chrome && desktop && <ShieldButton onPress={() => setSafetyOpen(true)} style={{ position: 'absolute', top: NAV_HEIGHT_DESKTOP + 20, right: 28, zIndex: 35 }} />}
      {chrome && !desktop && <MobileDock active={active} onOpenHub={() => setHubOpen(true)} onOpenSafety={() => setSafetyOpen(true)} />}
      {hubOpen && <Hub active={active} onClose={() => setHubOpen(false)} onGo={href => { setHubOpen(false); router.push(href); }} />}
      {safetyOpen && <SafetyTray desktop={desktop} onClose={() => setSafetyOpen(false)} />}
    </View>
  </ShellContext>;
}
