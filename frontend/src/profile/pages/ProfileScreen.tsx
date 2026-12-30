import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Check, ChevronRight, LogOut, Pencil, SlidersHorizontal, UserRound } from 'lucide-react-native';
import * as ImagePicker from 'expo-image-picker';
import { colors, fonts, MIN_TOUCH, radii, shadows } from '../../theme/tokens';
import { Text, TextInput } from '../../theme/typography';
import { useShell } from '../../theme/ui';
import RoomPage from '../../theme/RoomPage';
import { useSession } from '../../login/components/SessionProvider';
import { getCurrentUser, signOut, updateSessionUser } from '../../login/api/session';
import type { RegisteredUser } from '../../register/api/registration';
import { pictureSource, removePicture, saveProfile, uploadPicture, type ProfileFields } from '../api/profile';

const fields = [
  { name: 'username', label: 'Username', limit: 50, placeholder: 'Choose a username' },
  { name: 'firstName', label: 'First name', limit: 255, placeholder: 'Your first name' },
  { name: 'lastName', label: 'Last name', limit: 255, placeholder: 'Your last name' },
  { name: 'description', label: 'About you', limit: 2000, placeholder: 'Tell us a little about yourself' },
] as const;
const profileFields = (user: RegisteredUser): ProfileFields => ({ username: user.username ?? '', firstName: user.firstName ?? '', lastName: user.lastName ?? '', description: user.description ?? '' });

export default function ProfileScreen() {
  const { session, ready } = useSession();
  if (!ready) return <View style={styles.center}><ActivityIndicator color={colors.primary} accessibilityLabel="Loading account" /></View>;
  if (!session) return <Redirect href="/login" />;
  return <ProfileContent key={session.user.id} />;
}

function ProfileContent() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const { desktop } = useShell();
  const wide = desktop && width >= 900 && fontScale < 1.5;
  const compact = width < 380 || fontScale >= 1.5;
  const [profile, setProfile] = useState<RegisteredUser | null>(null);
  const [form, setForm] = useState<ProfileFields>({ username: '', firstName: '', lastName: '', description: '' });
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [leaveAction, setLeaveAction] = useState<'map' | 'logout' | null>(null);
  const [attempt, setAttempt] = useState(0);
  const dirty = Boolean(profile && JSON.stringify(form) !== JSON.stringify(profileFields(profile)));
  const disabled = busy || photoBusy;

  useEffect(() => {
    let active = true;
    getCurrentUser().then(user => {
      if (active) { setProfile(user); setForm(profileFields(user)); updateSessionUser(user); }
    }).catch(reason => { if (active) setError(reason instanceof Error ? reason.message : 'Could not load your profile.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [attempt]);

  useEffect(() => {
    let active = true;
    pictureSource(profile?.profilePictureUrl ?? null).then(source => {
      if (active) setPhoto(source);
    }).catch(() => { if (active) { setPhoto(null); setPhotoError('Could not load your photo. You can still edit your profile.'); } });
    return () => { active = false; };
  }, [profile?.profilePictureUrl]);

  const leave = useCallback(async (action: 'map' | 'logout') => {
    setLeaveAction(null);
    if (action === 'map') { router.replace('/map'); return; }
    setBusy(true);
    setError(null);
    try { await signOut(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not sign out.'); }
    finally { setBusy(false); }
  }, [router]);

  function requestLeave(action: 'map' | 'logout') {
    if (editing && dirty) setLeaveAction(action);
    else void leave(action);
  }

  async function save() {
    if (disabled) return;
    const username = form.username?.trim();
    if (username && !/^[A-Za-z0-9_]{3,50}$/.test(username)) {
      setError('Username must be 3–50 letters, numbers or underscores.');
      return;
    }
    setBusy(true); setError(null); setNotice(null);
    try {
      const updated = await saveProfile(form);
      setProfile(updated); setForm(profileFields(updated)); setEditing(false); setNotice('Profile saved.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not save your profile.'); }
    finally { setBusy(false); }
  }

  async function changePhoto(remove = false) {
    if (disabled) return;
    setPhotoBusy(true); setPhotoError(null); setNotice(null);
    try {
      let updated: RegisteredUser;
      if (remove) updated = await removePicture();
      else {
        const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.85 });
        if (result.canceled) return;
        updated = await uploadPicture(result.assets[0]);
      }
      setProfile(updated); setNotice(remove ? 'Profile photo removed.' : 'Profile photo saved.');
    } catch (reason) { setPhotoError(reason instanceof Error ? reason.message : 'Could not update your photo.'); }
    finally { setPhotoBusy(false); }
  }

  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.screen}>
    <StatusBar style="dark" />
    <RoomPage room="you" title={editing ? 'Edit profile' : 'You'} subtitle="Your profile, interests and settings"
      right={<Pressable accessibilityRole="button" accessibilityLabel="Back to map" disabled={disabled} onPress={() => requestLeave('map')}
        style={[styles.mapButton, disabled && styles.disabled]}>
        <ArrowLeft color={colors.ink} size={20} strokeWidth={2.2} /><Text style={styles.mapButtonText}>Map</Text>
      </Pressable>}>
      <View style={styles.content}>
        {loading ? <ActivityIndicator color={colors.primary} accessibilityLabel="Loading profile" /> : !profile ? <>
          <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
          <Pressable accessibilityRole="button" onPress={() => { setLoading(true); setError(null); setAttempt(value => value + 1); }} style={styles.primaryButton}><Text style={styles.primaryText}>Retry</Text></Pressable>
        </> : <>
          <View style={[styles.profileLayout, wide && styles.profileLayoutWide]}>
          <View style={[styles.card, styles.identity, wide && styles.identityWide]}>
            <View style={styles.avatarWrap}>
              <View style={styles.avatar}>{photo ? <Image source={{ uri: photo }} accessibilityLabel="Profile photo" style={styles.photo} onError={() => { setPhoto(null); setPhotoError('Could not load your photo.'); }} /> : <UserRound size={60} color={colors.ink2} />}</View>
              <Pressable accessibilityRole="button" accessibilityLabel="Change profile photo" accessibilityState={{ disabled, busy: photoBusy }} disabled={disabled} onPress={() => void changePhoto()} style={styles.editPhoto}>
                {photoBusy ? <ActivityIndicator color={colors.primary} /> : <Pencil size={20} color={colors.primary} strokeWidth={2.2} />}
              </Pressable>
            </View>
            <Text style={styles.displayName}>{profile.username ? '@' + profile.username : [profile.firstName, profile.lastName].filter(Boolean).join(' ') || 'Your profile'}</Text>
            {profile.profilePictureUrl && <Pressable accessibilityRole="button" disabled={disabled} onPress={() => void changePhoto(true)} style={styles.textButton}><Text style={styles.link}>Remove photo</Text></Pressable>}
            <Text style={styles.hint}>Choose a JPEG or PNG photo. Photo changes save immediately.</Text>
            {photoError && <Text accessibilityRole="alert" style={styles.error}>{photoError}</Text>}
          </View>
          <View style={[styles.card, styles.details]}>
          {notice && <View accessibilityLiveRegion="polite" style={styles.success}><Check size={18} color={colors.safeInk} /><Text style={styles.successText}>{notice}</Text></View>}
          {fields.map(field => <View key={field.name} style={styles.field}>
            <Text nativeID={'label-' + field.name} style={styles.label}>{field.label}</Text>
            {editing ? <>
              <TextInput accessibilityLabel={field.label} accessibilityLabelledBy={'label-' + field.name} value={form[field.name] ?? ''} editable={!disabled}
                onChangeText={value => setForm(current => ({ ...current, [field.name]: value }))}
                placeholder={field.placeholder} maxLength={field.limit}
                autoCapitalize={field.name === 'username' ? 'none' : 'sentences'} autoCorrect={field.name !== 'username'}
                multiline={field.name === 'description'} style={[styles.input, field.name === 'description' && styles.descriptionInput]} />
              {field.name === 'username' && <Text style={styles.hint}>Optional · 3–50 letters, numbers or underscores.</Text>}
              {field.name === 'description' && <Text style={styles.counter}>{form.description?.length ?? 0}/2000</Text>}
            </> : <Text style={[styles.value, !profile[field.name] && styles.empty]}>{profile[field.name] || 'Not set'}</Text>}
          </View>)}
          {error && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
          {editing ? <View style={[styles.actions, compact && styles.actionsCompact]}>
            <Pressable accessibilityRole="button" disabled={disabled} onPress={() => { setForm(profileFields(profile)); setEditing(false); setError(null); }} style={[styles.secondaryButton, styles.actionButton, disabled && styles.disabled]}><Text style={styles.link}>Cancel</Text></Pressable>
            <Pressable accessibilityRole="button" disabled={disabled || !dirty} onPress={() => void save()} style={[styles.primaryButton, styles.actionButton, (disabled || !dirty) && styles.disabled]}><Text style={styles.primaryText}>{busy ? 'Saving…' : 'Save changes'}</Text></Pressable>
          </View> : <Pressable accessibilityRole="button" disabled={disabled} onPress={() => { setEditing(true); setNotice(null); setError(null); }} style={[styles.primaryButton, disabled && styles.disabled]}>          <Pencil size={18} color={colors.onPrimary} strokeWidth={2.2} /><Text style={styles.primaryText}>Edit profile</Text></Pressable>}
                    </View>
          </View>
                    <View style={[styles.utilityRow, wide && styles.utilityRowWide]}>
                      {!editing && <Pressable accessibilityRole="button" accessibilityLabel="Preferences" disabled={disabled}
                        onPress={() => router.push('/preferences')} style={[styles.card, styles.preferences, wide && styles.utilityItemWide, disabled && styles.disabled]}>
                        <View style={styles.preferencesIcon}><SlidersHorizontal size={22} color={colors.ink} strokeWidth={2.2} /></View>
                        <View style={styles.preferencesBody}>
                          <Text style={styles.preferencesTitle}>Preferences</Text>
                          <Text style={styles.hint}>Choose the interests you enjoy.</Text>
                        </View>
                        <ChevronRight size={20} color={colors.ink2} />
                      </Pressable>}
                      <Pressable accessibilityRole="button" accessibilityLabel="Sign out" disabled={disabled} onPress={() => requestLeave('logout')} style={[styles.logout, wide && styles.utilityItemWide, disabled && styles.disabled]}><LogOut size={20} color={colors.danger} strokeWidth={2.2} /><Text style={styles.logoutText}>{busy && !editing ? 'Signing out…' : 'Sign out'}</Text></Pressable>
          </View>
        </>}
                </View>
              </RoomPage>
    <Modal transparent visible={leaveAction !== null} animationType="fade" onRequestClose={() => setLeaveAction(null)}>
      <View style={[styles.modalBackdrop, { paddingTop: Math.max(insets.top, 16), paddingBottom: Math.max(insets.bottom, 16) }]}><ScrollView style={styles.dialog} contentContainerStyle={styles.dialogContent}>
        <Text accessibilityRole="header" style={styles.heading}>Discard your changes?</Text>
        <Text style={styles.value}>Your unsaved profile details will be lost.</Text>
        <Pressable accessibilityRole="button" onPress={() => setLeaveAction(null)} style={styles.primaryButton}><Text style={styles.primaryText}>Keep editing</Text></Pressable>
        <Pressable accessibilityRole="button" onPress={() => { if (leaveAction) void leave(leaveAction); }} style={styles.textButton}><Text style={styles.logoutText}>Discard changes</Text></Pressable>
      </ScrollView></View>
    </Modal>
  </KeyboardAvoidingView>;
}

const webTextWrap = Platform.OS === 'web' ? { overflowWrap: 'anywhere' as const } : {};

const styles = StyleSheet.create({
  preferences: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 72, padding: 16 },
  preferencesIcon: { width: 48, height: 48, borderRadius: radii.input, borderCurve: 'continuous', backgroundColor: colors.tint4, alignItems: 'center', justifyContent: 'center' } as ViewStyle,
  preferencesBody: { flex: 1, minWidth: 0, gap: 2 },
  preferencesTitle: { fontSize: 16, fontWeight: '700', color: colors.ink },
  screen: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  card: { backgroundColor: colors.surface, borderRadius: radii.card, borderCurve: 'continuous', padding: 20, boxShadow: shadows.s1 } as ViewStyle,
  mapButton: { minHeight: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, borderRadius: radii.pill, backgroundColor: colors.surface, boxShadow: shadows.s1 } as ViewStyle,
  mapButtonText: { fontSize: 15, fontWeight: '700', color: colors.ink },
  profileLayout: { gap: 20, minWidth: 0 },
  profileLayoutWide: { flexDirection: 'row', alignItems: 'flex-start', gap: 24 },
  details: { flex: 1, minWidth: 0, gap: 18, padding: 24 },
  heading: { fontFamily: fonts.display, fontSize: 24, color: colors.ink },
  content: { gap: 20, minWidth: 0 },
  utilityRow: { gap: 16, minWidth: 0 },
  utilityRowWide: { flexDirection: 'row', alignItems: 'stretch' },
  identity: { alignItems: 'center', gap: 8, paddingTop: 28, paddingBottom: 24, backgroundColor: colors.tint2 },
  identityWide: { width: 320, flexShrink: 0, paddingHorizontal: 16 },
  avatarWrap: { width: 120, height: 120, marginBottom: 8 },
  avatar: { width: 120, height: 120, borderRadius: 60, borderWidth: 4, borderColor: colors.surface, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  photo: { width: '100%', height: '100%' },
  editPhoto: { position: 'absolute', right: -8, top: 0, width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: radii.pill, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', boxShadow: shadows.s1 } as ViewStyle,
  displayName: { maxWidth: '100%', fontFamily: fonts.display, fontSize: 26, lineHeight: 32, color: colors.ink, textAlign: 'center', ...webTextWrap },
  field: { gap: 8 },
  label: { fontSize: 14, fontWeight: '700', color: colors.ink2 },
  value: { fontSize: 16, lineHeight: 24, color: colors.ink, paddingVertical: 14, paddingHorizontal: 16, backgroundColor: colors.bg, borderRadius: radii.input, borderCurve: 'continuous', overflow: 'hidden', ...webTextWrap },
  empty: { color: colors.ink2 },
  input: { minWidth: 0, width: '100%', minHeight: 52, paddingHorizontal: 16, paddingVertical: 12, borderWidth: 1, borderColor: colors.lineStrong, borderRadius: radii.input, borderCurve: 'continuous', backgroundColor: colors.bg, fontSize: 16, lineHeight: 24, color: colors.ink } as ViewStyle,
  descriptionInput: { minHeight: 128, textAlignVertical: 'top' },
  hint: { fontSize: 12, lineHeight: 18, color: colors.ink2 },
  counter: { fontSize: 12, color: colors.ink2, textAlign: 'right' },
  primaryButton: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 24, paddingVertical: 12, borderRadius: radii.pill, backgroundColor: colors.primary },
  primaryText: { color: colors.onPrimary, fontSize: 16, fontWeight: '700', flexShrink: 1, textAlign: 'center' },
  secondaryButton: { minHeight: 52, paddingHorizontal: 24, paddingVertical: 12, borderRadius: radii.pill, backgroundColor: colors.primarySoft, justifyContent: 'center', alignItems: 'center' },
  textButton: { minHeight: MIN_TOUCH, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  link: { color: colors.primary, fontSize: 15, fontWeight: '700' },
  actions: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 },
  actionsCompact: { flexDirection: 'column' },
  actionButton: { flexGrow: 1, flexBasis: 0 },
  logout: { minHeight: 72, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.dangerBg, borderRadius: radii.card, borderCurve: 'continuous' } as ViewStyle,
  utilityItemWide: { flex: 1 },
  logoutText: { color: colors.danger, fontSize: 15, fontWeight: '700' },
  disabled: { opacity: 0.5 },
  error: { color: colors.danger, backgroundColor: colors.dangerBg, padding: 12, borderRadius: radii.small, overflow: 'hidden', fontSize: 14, lineHeight: 21 },
  success: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.safeBg, padding: 12, borderRadius: radii.small },
  successText: { color: colors.safeInk, fontSize: 14, fontWeight: '600', flexShrink: 1 },
  modalBackdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: colors.scrim },
  dialog: { width: '100%', maxWidth: 380, maxHeight: '100%', flexGrow: 0, backgroundColor: colors.bg, borderRadius: radii.sheet, borderCurve: 'continuous', boxShadow: shadows.s3 } as ViewStyle,
  dialogContent: { padding: 28, gap: 20 },
});
