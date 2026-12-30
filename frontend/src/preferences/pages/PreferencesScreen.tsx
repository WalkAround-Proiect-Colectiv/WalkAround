import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Check, SlidersHorizontal } from 'lucide-react-native';
import { colors, fonts, MIN_TOUCH, radii, shadows } from '../../theme/tokens';
import { Text } from '../../theme/typography';
import { useShell } from '../../theme/ui';
import RoomPage from '../../theme/RoomPage';
import { useSession } from '../../login/components/SessionProvider';
import { getPreferences, savePreferences, type Preferences } from '../api/preferences';

const ordered = (ids: string[]) => [...ids].sort();

export default function PreferencesScreen() {
  const { session, ready } = useSession();
  if (!ready) return <View style={styles.center}><ActivityIndicator color={colors.primary} accessibilityLabel="Restoring session" /></View>;
  if (!session) return <Redirect href="/login" />;
  return <PreferencesContent key={session.user.id} />;
}

function PreferencesContent() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { desktop, bottomOffset } = useShell();
  const [preferences, setPreferences] = useState<Preferences | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const dirty = preferences !== null && JSON.stringify(ordered(selected)) !== JSON.stringify(ordered(preferences.selectedOptionIds));

  useEffect(() => {
    let active = true;
    getPreferences().then(result => {
      if (active) { setPreferences(result); setSelected(result.selectedOptionIds); }
    }).catch(reason => { if (active) setError(reason instanceof Error ? reason.message : 'Could not load your preferences.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [attempt]);

  function leave() {
    if (saving.current) return;
    if (dirty) setConfirmLeave(true);
    else router.replace('/account');
  }

  function toggle(id: string) {
    if (saving.current) return;
    setSelected(current => current.includes(id) ? current.filter(value => value !== id) : [...current, id]);
    setSaved(false); setError(null);
  }

  function cancel() {
    if (saving.current || !preferences) return;
    setSelected(preferences.selectedOptionIds); setSaved(false); setError(null);
  }

  async function save() {
    if (saving.current || !dirty) return;
    saving.current = true; setBusy(true); setSaved(false); setError(null);
    try {
      const result = await savePreferences(selected);
      setPreferences(result); setSelected(result.selectedOptionIds); setSaved(true);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not save your preferences. Please try again.'); }
    finally { saving.current = false; setBusy(false); }
  }

  const footerBottom = bottomOffset > 0 ? bottomOffset + 8 : Math.max(insets.bottom, 16);

  return <View style={styles.screen}>
    <StatusBar style="dark" />
    <RoomPage room="you" title="Interests" subtitle="Interests and settings"
      right={<Pressable accessibilityRole="button" accessibilityLabel="Back to account" disabled={busy} onPress={leave} style={[styles.backButton, busy && styles.disabled]}>
        <ArrowLeft size={20} color={colors.ink} strokeWidth={2.2} /><Text style={styles.backText}>Account</Text>
      </Pressable>}>
      <View style={styles.content}>
        {loading ? <ActivityIndicator color={colors.primary} accessibilityLabel="Loading preferences" /> : !preferences ? <>
          <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
          <Pressable accessibilityRole="button" onPress={() => { setLoading(true); setError(null); setAttempt(value => value + 1); }} style={styles.primary}><Text style={styles.primaryText}>Retry</Text></Pressable>
        </> : <>
          <View style={styles.intro}>
            <View style={styles.introIcon}><SlidersHorizontal size={28} color={colors.ink} strokeWidth={2.2} /></View>
            <View style={styles.introBody}>
              <Text accessibilityRole="header" style={styles.title}>Your interests</Text>
              <Text style={styles.description}>Choose what you enjoy. All questions are optional, and you can change your answers anytime.</Text>
            </View>
          </View>
          {preferences.questions.length === 0 && <Text style={styles.description}>No preference questions are available yet.</Text>}
          <View style={styles.questions}>
          {preferences.questions.map(question => {
            const count = question.options.filter(option => selected.includes(option.id)).length;
            return <View key={question.id} style={[styles.question, desktop && styles.questionWide]}>
              <Text accessibilityRole="header" style={styles.questionTitle}>{question.title}</Text>
              <Text style={styles.hint}>Select all that apply · {count} selected</Text>
              <View style={styles.options}>
                {question.options.map(option => {
                  const checked = selected.includes(option.id);
                  return <Pressable key={option.id} accessibilityRole="checkbox" accessibilityLabel={option.label}
                    accessibilityState={{ checked, disabled: busy }} aria-checked={checked} aria-disabled={busy} disabled={busy} onPress={() => toggle(option.id)}
                    style={({ pressed }) => [styles.option, checked && styles.optionSelected, pressed && styles.pressed, busy && styles.disabled]}>
                    <View style={[styles.checkbox, checked && styles.checkboxSelected]}>{checked && <Check size={15} color={colors.onPrimary} strokeWidth={3} />}</View>
                    <Text style={[styles.optionText, checked && styles.optionTextSelected]}>{option.label}</Text>
                  </Pressable>;
                })}
              </View>
            </View>;
          })}
          </View>
          <Pressable accessibilityRole="button" disabled={busy || selected.length === 0} onPress={() => { setSelected([]); setSaved(false); setError(null); }} style={[styles.clearButton, (busy || selected.length === 0) && styles.disabled]}>
            <Text style={styles.link}>Clear selections</Text>
          </Pressable>
          <View style={styles.footerSpacer} />
        </>}
      </View>
    </RoomPage>
    {preferences && <View pointerEvents="box-none" style={[styles.footerWrap, { bottom: footerBottom }]}>
      <View style={styles.footer}>
        {error && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
        {saved && <View accessibilityLiveRegion="polite" style={styles.success}><Check size={18} color={colors.safeInk} /><Text style={styles.successText}>Preferences saved.</Text></View>}
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" disabled={busy || !dirty} onPress={cancel} style={[styles.cancel, (busy || !dirty) && styles.disabled]}><Text style={styles.link}>Cancel</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy || !dirty, busy }} disabled={busy || !dirty} onPress={() => void save()} style={[styles.primary, (busy || !dirty) && styles.disabled]}>
            {busy && <ActivityIndicator color={colors.onPrimary} />}
            <Text style={styles.primaryText}>{busy ? 'Saving…' : 'Save preferences'}</Text>
          </Pressable>
        </View>
      </View>
    </View>}
    <Modal transparent visible={confirmLeave} animationType="fade" onRequestClose={() => setConfirmLeave(false)}>
      <View style={styles.backdrop}><View style={styles.dialog}>
        <Text accessibilityRole="header" style={styles.heading}>Discard your changes?</Text>
        <Text style={styles.description}>Your unsaved selections will be lost.</Text>
        <Pressable accessibilityRole="button" onPress={() => setConfirmLeave(false)} style={styles.primary}><Text style={styles.primaryText}>Keep editing</Text></Pressable>
        <Pressable accessibilityRole="button" onPress={() => { setConfirmLeave(false); router.replace('/account'); }} style={styles.clearButton}><Text style={styles.discard}>Discard changes</Text></Pressable>
      </View></View>
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  backButton: { minHeight: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, borderRadius: radii.pill, backgroundColor: colors.surface, boxShadow: shadows.s1 } as ViewStyle,
  backText: { fontSize: 15, fontWeight: '700', color: colors.ink },
  heading: { fontFamily: fonts.display, fontSize: 24, color: colors.ink },
  content: { gap: 20, minWidth: 0 },
  intro: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 20, borderRadius: radii.card, borderCurve: 'continuous', backgroundColor: colors.tint4, boxShadow: shadows.s1 } as ViewStyle,
  introIcon: { width: 56, height: 56, borderRadius: radii.input, borderCurve: 'continuous', backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' } as ViewStyle,
  introBody: { flex: 1, minWidth: 0, gap: 4 },
  title: { fontFamily: fonts.display, fontSize: 24, lineHeight: 30, color: colors.ink },
  description: { fontSize: 15, lineHeight: 23, color: colors.ink },
  questions: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  question: { flexGrow: 1, flexBasis: '100%', minWidth: 0, gap: 10, padding: 20, borderRadius: radii.card, borderCurve: 'continuous', backgroundColor: colors.surface, boxShadow: shadows.s1 } as ViewStyle,
  questionWide: { flexBasis: 380 },
  questionTitle: { fontSize: 18, lineHeight: 26, fontWeight: '700', color: colors.ink },
  hint: { fontSize: 13, color: colors.ink2 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: MIN_TOUCH, maxWidth: '100%', paddingHorizontal: 16, paddingVertical: 10, borderWidth: 1.5, borderColor: colors.line, borderRadius: radii.pill, backgroundColor: colors.bg },
  optionSelected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  optionText: { fontSize: 15, color: colors.ink, flexShrink: 1 },
  optionTextSelected: { color: colors.primary, fontWeight: '700' },
  checkbox: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: colors.ink2, alignItems: 'center', justifyContent: 'center' },
  checkboxSelected: { borderColor: colors.primary, backgroundColor: colors.primary },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.5 },
  clearButton: { minHeight: MIN_TOUCH, alignItems: 'center', justifyContent: 'center', padding: 10 },
  link: { color: colors.primary, fontSize: 15, fontWeight: '700' },
  footerSpacer: { height: 96 },
  footerWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: 16 },
  footer: { width: '100%', maxWidth: 720, padding: 14, gap: 12, borderRadius: radii.card, borderCurve: 'continuous', backgroundColor: colors.surface, boxShadow: shadows.s3 } as ViewStyle,
  actions: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 },
  primary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 52, paddingHorizontal: 24, paddingVertical: 12, borderRadius: radii.pill, backgroundColor: colors.primary },
  primaryText: { color: colors.onPrimary, fontSize: 15, fontWeight: '700' },
  cancel: { minHeight: 52, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24, borderRadius: radii.pill, backgroundColor: colors.primarySoft },
  success: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.safeBg, padding: 12, borderRadius: radii.small },
  successText: { color: colors.safeInk, fontSize: 14, fontWeight: '600', flexShrink: 1 },
  error: { color: colors.danger, backgroundColor: colors.dangerBg, padding: 12, borderRadius: radii.small, overflow: 'hidden', fontSize: 14, lineHeight: 21 },
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: colors.scrim },
  dialog: { width: '100%', maxWidth: 380, padding: 28, gap: 20, backgroundColor: colors.bg, borderRadius: radii.sheet, borderCurve: 'continuous', boxShadow: shadows.s3 } as ViewStyle,
  discard: { color: colors.danger, fontSize: 15, fontWeight: '700' },
});
