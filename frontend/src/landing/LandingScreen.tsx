import { useEffect, useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, View, useWindowDimensions, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { Redirect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowRight, Compass, Info, MapPin, ShieldCheck, UserRound, Users, X, type LucideIcon } from 'lucide-react-native';
import { useSession } from '../login/components/SessionProvider';
import { Wordmark } from '../shell/Brand';
import { colors, DESKTOP_BREAKPOINT, fonts, MIN_TOUCH, radii, shadows } from '../theme/tokens';
import { Text } from '../theme/typography';
import { Button } from '../theme/ui';
import { LANDING_PHOTOS, LANDING_SCENES } from './photos';

const ICONS: Record<string, LucideIcon> = { explore: Compass, safe: ShieldCheck, plan: Users };
const ROTATE_MS = 7500;

function Credits({ onClose }: { onClose(): void }) {
  const insets = useSafeAreaInsets();
  return <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
    <Pressable accessibilityLabel="Close photo credits" onPress={onClose} style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'center', padding: 20 }}>
      <Pressable accessible={false} style={{ alignSelf: 'center', width: '100%', maxWidth: 520, maxHeight: '86%', backgroundColor: colors.bg, borderRadius: radii.sheet, borderCurve: 'continuous', boxShadow: shadows.s3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 20, paddingBottom: 8 }}>
          <Text accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 24, color: colors.ink }}>Photo credits</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={{ width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: 22, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' }}>
            <X size={20} color={colors.ink} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 8, paddingBottom: Math.max(insets.bottom, 12) + 12, gap: 14 }}>
          {Object.values(LANDING_PHOTOS).map(photo => <View key={photo.id} style={{ gap: 2 }}>
            <Text style={{ color: colors.ink, fontSize: 16, fontWeight: '700' }}>{photo.title}, {photo.country}</Text>
            <Text style={{ color: colors.ink2, fontSize: 14.5 }}>{photo.credit}</Text>
            <View style={{ flexDirection: 'row', gap: 16, flexWrap: 'wrap' }}>
              <Pressable accessibilityRole="link" accessibilityLabel={`${photo.license} licence for ${photo.title}`} onPress={() => void Linking.openURL(photo.licenseUrl)} style={{ minHeight: MIN_TOUCH, justifyContent: 'center' }}>
                <Text style={{ color: colors.primary, fontSize: 14.5, fontWeight: '700', textDecorationLine: 'underline' }}>{photo.license}</Text>
              </Pressable>
              <Pressable accessibilityRole="link" accessibilityLabel={`Original source of ${photo.title}`} onPress={() => void Linking.openURL(photo.sourceUrl)} style={{ minHeight: MIN_TOUCH, justifyContent: 'center' }}>
                <Text style={{ color: colors.primary, fontSize: 14.5, fontWeight: '700', textDecorationLine: 'underline' }}>Source</Text>
              </Pressable>
            </View>
          </View>)}
        </ScrollView>
      </Pressable>
    </Pressable>
  </Modal>;
}

function SceneCard({ index, active, desktop, onPress }: { index: number; active: boolean; desktop: boolean; onPress(): void }) {
  const scene = LANDING_SCENES[index];
  const Icon = ICONS[scene.id];
  const showText = active || desktop;
  const box: ViewStyle = desktop
    ? { width: 236, minHeight: 178, justifyContent: 'flex-end', alignItems: 'flex-start', gap: 6, padding: 18, paddingBottom: 22, transform: [{ translateY: active ? -14 : 0 }] }
    : { minHeight: active ? 72 : 56, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, paddingRight: 16 };
  return <Pressable accessibilityRole="tab" accessibilityState={{ selected: active }} accessibilityLabel={`${scene.title}. ${scene.text}`} onPress={onPress}
    style={[{
      borderRadius: 24, borderCurve: 'continuous', overflow: 'hidden',
      backgroundColor: active ? 'rgba(255, 255, 255, 0.95)' : 'rgba(14, 26, 52, 0.45)',
      borderWidth: 1, borderColor: active ? 'transparent' : 'rgba(255, 255, 255, 0.3)',
      boxShadow: active ? '0 14px 30px -12px rgba(0, 0, 0, 0.5)' : undefined,
    }, box]}>
    <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: active ? colors.tint3 : 'rgba(255, 255, 255, 0.18)', alignItems: 'center', justifyContent: 'center' }}>
      <Icon size={22} color={active ? '#0F5E7A' : colors.white} strokeWidth={2.2} />
    </View>
    <View style={{ flexShrink: 1 }}>
      <Text style={{ fontFamily: fonts.display, fontSize: 16.5, color: active ? colors.ink : colors.white }}>{scene.title}</Text>
      {showText && <Text style={{ fontSize: 13.5, lineHeight: 18, marginTop: 2, color: active ? colors.ink2 : 'rgba(255, 255, 255, 0.92)' }}>{scene.text}</Text>}
    </View>
  </Pressable>;
}

export default function LandingScreen() {
  const { session, ready } = useSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const desktop = width >= DESKTOP_BREAKPOINT;
  const [index, setIndex] = useState(0);
  const [hold, setHold] = useState(false);
  const [creditsOpen, setCreditsOpen] = useState(false);

  useEffect(() => {
    if (hold) return;
    const timer = setInterval(() => setIndex(value => (value + 1) % LANDING_SCENES.length), ROTATE_MS);
    return () => clearInterval(timer);
  }, [hold]);

  if (ready && session) return <Redirect href="/map" />;

  const photo = LANDING_PHOTOS[LANDING_SCENES[index].photo];
  const top = Math.max(insets.top, 12);
  const bottom = Math.max(insets.bottom, 12);

  return <View style={{ flex: 1, backgroundColor: '#14233f', overflow: 'hidden' }} onPointerEnter={() => setHold(true)} onPointerLeave={() => setHold(false)}>
    {LANDING_SCENES.map((scene, i) => {
      const p = LANDING_PHOTOS[scene.photo];
      return <Image key={scene.id} source={p.source} contentFit="cover" contentPosition={{ left: `${p.fx * 100}%`, top: `${p.fy * 100}%` }}
        accessible={false} transition={600}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: i === index ? 1 : 0 }} />;
    })}
    <View pointerEvents="none" style={{
      position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
      experimental_backgroundImage: desktop
        ? 'linear-gradient(90deg, rgba(8,16,40,0.74), rgba(8,16,40,0.26) 56%, rgba(8,16,40,0.08)), linear-gradient(0deg, rgba(8,16,40,0.62), transparent 42%)'
        : 'linear-gradient(180deg, rgba(8,16,40,0.62), rgba(8,16,40,0.52) 34%, rgba(8,16,40,0.34) 54%, rgba(8,16,40,0.86))',
    } as ViewStyle} />

    <ScrollView contentContainerStyle={{ flexGrow: 1, paddingTop: top + 12, paddingBottom: bottom + 16, paddingHorizontal: desktop ? 48 : 18 }} showsVerticalScrollIndicator={false}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Wordmark light size={desktop ? 26 : 22} />
        <Pressable accessibilityRole="button" accessibilityLabel="Sign in" onPress={() => router.push('/login')}
          style={{ minHeight: MIN_TOUCH, paddingHorizontal: 18, borderRadius: radii.pill, backgroundColor: 'rgba(255,255,255,0.18)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.5)', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <UserRound size={18} color={colors.white} />
          <Text style={{ color: colors.white, fontWeight: '700', fontSize: 15 }}>Sign in</Text>
        </Pressable>
      </View>

      <View style={{ flex: 1, justifyContent: desktop ? 'center' : 'flex-start', paddingTop: desktop ? 0 : 36, paddingBottom: 24, maxWidth: desktop ? 720 : 560, gap: desktop ? 22 : 14 }}>
        <Text accessibilityRole="header" style={{ fontFamily: fonts.display, color: colors.white, fontSize: desktop ? 78 : 44, lineHeight: desktop ? 80 : 46, textShadowColor: 'rgba(5,12,30,0.45)', textShadowRadius: 22, textShadowOffset: { width: 0, height: 2 } }}>
          Walk around the world.
        </Text>
        <Text style={{ color: 'rgba(255,255,255,0.96)', fontSize: desktop ? 20 : 17, lineHeight: desktop ? 30 : 25, maxWidth: 520 }}>
          One calm map for the sights, events and weather near you, with safety a tap away and your whole crew along for the trip.
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 6 }}>
          <Button kind="white" size="lg" label="Open the map" iconEnd={ArrowRight} onPress={() => router.push('/map')} />
          <Button kind="glass" size="lg" label="Continue with Google" onPress={() => router.push('/login')} />
        </View>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, minHeight: 32, borderRadius: radii.pill, backgroundColor: 'rgba(8,16,40,0.55)' }}>
          <MapPin size={15} color={colors.white} />
          <Text style={{ color: colors.white, fontSize: 13.5, fontWeight: '600' }}>{photo.title}, {photo.country}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Photo credits" onPress={() => setCreditsOpen(true)}
          style={{ minHeight: MIN_TOUCH, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Info size={15} color={colors.white} />
          <Text style={{ color: colors.white, fontSize: 13.5, fontWeight: '600', textDecorationLine: 'underline' }}>Photo credits</Text>
        </Pressable>
      </View>

      <View accessibilityRole="tablist" style={{ flexDirection: desktop ? 'row' : 'column', justifyContent: desktop ? 'flex-end' : 'flex-start', gap: desktop ? 14 : 8 }}>
        {LANDING_SCENES.map((scene, i) => <SceneCard key={scene.id} index={i} active={i === index} desktop={desktop} onPress={() => setIndex(i)} />)}
      </View>
    </ScrollView>
    {creditsOpen && <Credits onClose={() => setCreditsOpen(false)} />}
  </View>;
}
