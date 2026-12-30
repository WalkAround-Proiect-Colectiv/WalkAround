import { useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import type { ImagePickerAsset } from 'expo-image-picker';
import { ArrowLeft, Camera, Check, UsersRound, X } from 'lucide-react-native';
import { useSession } from '../../login/components/SessionProvider';
import { createTripGroup, type CreatedTripGroup } from '../api/tripGroups';
import GroupPicture from '../components/GroupPicture';
import RoomPage from '../../theme/RoomPage';
import { Button } from '../../theme/ui';
import { colors, MIN_TOUCH, radii, shadows } from '../../theme/tokens';
import { Text, TextInput } from '../../theme/typography';

const BLUE = colors.primary;
const INK = colors.ink;

export default function CreateTripGroupScreen() {
  const { session, ready } = useSession();
  const router = useRouter();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [picture, setPicture] = useState<ImagePickerAsset | null>(null);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatedTripGroup | null>(null);

  if (!ready) return <View style={styles.center}><ActivityIndicator color={BLUE} /></View>;
  if (!session) return <Redirect href="/login" />;

  async function choosePicture() {
    if (submitting.current || created) return;
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.85,
      });
      if (result.canceled) return;
      const selected = result.assets[0];
      const mimeType = selected.file?.type || selected.mimeType;
      if (mimeType && mimeType !== 'image/jpeg' && mimeType !== 'image/png') {
        setError('Choose a JPEG or PNG photo.');
        return;
      }
      if (selected.fileSize && selected.fileSize > 2_097_152) {
        setError('Choose a photo smaller than 2 MB.');
        return;
      }
      setPicture(selected);
      setError(null);
    } catch {
      setError('Could not open your photos. Please try again.');
    }
  }

  async function save() {
    if (submitting.current || created) return;
    const groupName = name.trim();
    const groupDescription = description.trim();
    if (!groupName || groupName.length > 100 || /[\u0000-\u001F\u007F]/.test(groupName)) {
      setError('Enter a group name of up to 100 characters.');
      return;
    }
    if (groupDescription.length > 1000
        || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(groupDescription)) {
      setError('The description is too long or contains invalid characters.');
      return;
    }

    submitting.current = true;
    setBusy(true);
    setError(null);
    try {
      setCreated(await createTripGroup(groupName, groupDescription || null, picture));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not create the group. Try again.');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  const subtitle = created ? 'Your group has been created, and you are its admin.'
    : 'Give your group a name and an optional photo to get started.';

  return <RoomPage room="trips" title={created ? 'Your group is ready' : 'Create a trip group'} subtitle={subtitle}>
    <View style={styles.content}>
      <Button kind="soft" size="sm" icon={ArrowLeft} label="Back to trip planner"
        onPress={() => router.push('/trip-plan')} style={styles.backButton} />

      {created ? <View style={styles.card}>
        <View style={styles.icon}><UsersRound size={25} color={BLUE} /></View>
        {created.pictureUrl && <GroupPicture groupId={created.id} size={90} />}
        <Text style={styles.createdName}>{created.name}</Text>
        {created.description && <Text style={styles.subtitle}>{created.description}</Text>}
        <View style={styles.roleBadge}><Check size={16} color={colors.safeInk} /><Text style={styles.roleText}>You are an admin</Text></View>
        <Button label="Open group" size="lg" onPress={() => router.replace({
          pathname: '/trip-groups', params: { groupId: created.id },
        })} style={styles.primaryButton} />
      </View> : <View style={styles.card}>
        <Text style={styles.label}>Group name</Text>
        <TextInput accessibilityLabel="Group name" value={name} maxLength={100}
          onChangeText={setName} autoCapitalize="sentences" placeholder="e.g. Summer trip crew"
          style={styles.input} />

        <Text style={styles.label}>Description <Text style={styles.optional}>(optional)</Text></Text>
        <TextInput accessibilityLabel="Group description" value={description} maxLength={1000}
          onChangeText={setDescription} multiline textAlignVertical="top"
          placeholder="What are you planning together?"
          style={[styles.input, styles.description]} />

        <Text style={styles.label}>Group photo <Text style={styles.optional}>(optional)</Text></Text>
        <Pressable accessibilityRole="button" onPress={() => { void choosePicture(); }} style={styles.photoButton}>
          {picture ? <Image source={{ uri: picture.uri }} style={styles.photoPreview} accessibilityLabel="Selected group photo" />
            : <Camera size={24} color={BLUE} />}
          <Text style={styles.photoText}>{picture ? 'Change photo' : 'Choose a photo'}</Text>
        </Pressable>
        {picture && <Pressable accessibilityRole="button" onPress={() => setPicture(null)}
          style={styles.removeButton}><X size={15} color={colors.ink2} /><Text style={styles.removeText}>Remove photo</Text></Pressable>}
        <Text style={styles.hint}>JPEG or PNG, up to 2 MB. Your photo is stored with the group.</Text>

        {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        <Button label={busy ? 'Creating group…' : 'Create group'} icon={UsersRound} size="lg" disabled={busy}
          onPress={() => { void save(); }} style={styles.primaryButton} />
      </View>}
    </View>
  </RoomPage>;
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  content: { width: '100%', maxWidth: 640, alignSelf: 'center', gap: 20 },
  backButton: { alignSelf: 'flex-start' },
  icon: { width: 58, height: 58, borderRadius: 20, borderCurve: 'continuous', backgroundColor: colors.tint4, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  subtitle: { color: colors.ink2, fontSize: 14.5, lineHeight: 21, textAlign: 'center' },
  card: { backgroundColor: colors.surface, borderRadius: radii.card, borderCurve: 'continuous', padding: 24, gap: 12, boxShadow: shadows.s1 },
  label: { color: INK, fontSize: 14, fontWeight: '700', marginTop: 4 },
  optional: { color: colors.ink3, fontWeight: '400' },
  input: { minHeight: 52, borderWidth: 1.5, borderColor: colors.line, borderRadius: radii.input, borderCurve: 'continuous', paddingHorizontal: 16,
    backgroundColor: colors.bg, color: INK, fontSize: 15, outlineWidth: 0 },
  description: { minHeight: 110, paddingTop: 14, paddingBottom: 14 },
  photoButton: { minHeight: 80, borderRadius: radii.input, borderCurve: 'continuous', backgroundColor: colors.primarySoft,
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, gap: 14 },
  photoPreview: { width: 52, height: 52, borderRadius: 16 },
  photoText: { color: BLUE, fontWeight: '800', fontSize: 14 },
  removeButton: { minHeight: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 5 },
  removeText: { color: colors.ink2, fontSize: 13 },
  hint: { color: colors.ink3, fontSize: 12.5, lineHeight: 18 },
  error: { color: colors.danger, fontSize: 13, lineHeight: 19 },
  primaryButton: { marginTop: 8 },
  createdName: { color: INK, fontSize: 22, fontWeight: '800', textAlign: 'center' },
  roleBadge: { flexDirection: 'row', alignSelf: 'center', alignItems: 'center', gap: 7,
    backgroundColor: colors.safeBg, borderRadius: radii.pill, paddingHorizontal: 14, paddingVertical: 8 },
  roleText: { color: colors.safeInk, fontWeight: '700', fontSize: 13 },
});
