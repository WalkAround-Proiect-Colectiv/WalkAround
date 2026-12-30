import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import type { ImagePickerAsset } from 'expo-image-picker';
import { ArrowLeft, Camera, Save, X } from 'lucide-react-native';
import { environment } from '../../config/environment';
import { useSession } from '../../login/components/SessionProvider';
import { getTripGroup, getTripGroupPicture, updateTripGroup, type CreatedTripGroup } from '../api/tripGroups';
import RoomPage from '../../theme/RoomPage';
import { Button } from '../../theme/ui';
import { colors, MIN_TOUCH, radii, shadows } from '../../theme/tokens';
import { Text, TextInput } from '../../theme/typography';

const BLUE = colors.primary;
const INK = colors.ink;

export default function EditTripGroupScreen() {
  const { session, ready } = useSession();
  const userId = session?.user.id;
  const router = useRouter();
  const params = useLocalSearchParams<{ groupId?: string }>();
  const groupId = typeof params.groupId === 'string' ? params.groupId : null;
  const [group, setGroup] = useState<CreatedTripGroup | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [picture, setPicture] = useState<ImagePickerAsset | null>(null);
  const [currentPhotoUri, setCurrentPhotoUri] = useState<string | null>(null);
  const [removePicture, setRemovePicture] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!userId || !groupId) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setGroup(null);
    setError(null);
    void getTripGroup(groupId)
      .then((result) => {
        if (!active) return;
        setGroup(result);
        setName(result.name);
        setDescription(result.description ?? '');
      })
      .catch((reason) => {
        if (active) setError(reason instanceof Error ? reason.message : 'Could not load the group.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [userId, groupId]);

  useEffect(() => {
    if (Platform.OS !== 'web' || !group?.pictureUrl) return;
    let active = true;
    let objectUrl: string | null = null;
    setCurrentPhotoUri(null);
    void getTripGroupPicture(group.id).then((blob) => {
      objectUrl = URL.createObjectURL(blob);
      if (active) setCurrentPhotoUri(objectUrl);
      else URL.revokeObjectURL(objectUrl);
    }).catch(() => {
      if (active) setCurrentPhotoUri(null);
    });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [group?.id, group?.pictureUrl]);

  if (!ready) return <View style={styles.center}><ActivityIndicator color={BLUE} /></View>;
  if (!session) return <Redirect href="/login" />;

  function goBack() {
    router.replace(groupId
      ? { pathname: '/trip-groups', params: { groupId } }
      : '/trip-groups');
  }

  async function choosePicture() {
    if (submitting.current) return;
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
      setRemovePicture(false);
      setError(null);
    } catch {
      setError('Could not open your photos. Please try again.');
    }
  }

  async function save() {
    if (submitting.current || !groupId || group?.memberRole !== 'ADMIN') return;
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
      await updateTripGroup(groupId, groupName, groupDescription || null, picture, removePicture);
      goBack();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not update the group. Try again.');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  const currentPicture = group?.pictureUrl && !removePicture && !picture
    ? Platform.OS === 'web'
      ? currentPhotoUri ? { uri: currentPhotoUri } : null
      : { uri: environment.apiBaseUrl + group.pictureUrl,
        headers: { Authorization: `Bearer ${session.accessToken}` } }
    : null;

  return <RoomPage room="trips" title="Edit group" subtitle="Update the details your group members see.">
    <View style={styles.content}>
      <Button kind="soft" size="sm" icon={ArrowLeft} label="Back to group" onPress={goBack} style={styles.backButton} />
      {loading ? <ActivityIndicator color={BLUE} /> : group?.memberRole === 'ADMIN' ? <View style={styles.card}>
        <Text style={styles.label}>Group name</Text>
        <TextInput accessibilityLabel="Group name" value={name} maxLength={100} onChangeText={setName}
          autoCapitalize="sentences" placeholder="Group name" style={styles.input} />
        <Text style={styles.label}>Description <Text style={styles.optional}>(optional)</Text></Text>
        <TextInput accessibilityLabel="Group description" value={description} maxLength={1000}
          onChangeText={setDescription} multiline textAlignVertical="top" placeholder="What are you planning together?"
          style={[styles.input, styles.description]} />
        <Text style={styles.label}>Group photo <Text style={styles.optional}>(optional)</Text></Text>
        <Pressable accessibilityRole="button" onPress={() => { void choosePicture(); }} style={styles.photoButton}>
          {picture ? <Image source={{ uri: picture.uri }} style={styles.photoPreview} accessibilityLabel="New group photo" />
            : currentPicture ? <Image source={currentPicture} style={styles.photoPreview} accessibilityLabel="Current group photo" />
              : <Camera size={24} color={BLUE} />}
          <Text style={styles.photoText}>{picture || currentPicture ? 'Change photo' : 'Choose a photo'}</Text>
        </Pressable>
        {(picture || currentPicture) && <Pressable accessibilityRole="button" onPress={() => {
          setPicture(null);
          setRemovePicture(true);
        }} style={styles.removeButton}>
          <X size={15} color={colors.ink2} /><Text style={styles.removeText}>Remove photo</Text>
        </Pressable>}
        <Text style={styles.hint}>JPEG or PNG, up to 2 MB.</Text>
        {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        <Button label={busy ? 'Saving…' : 'Save changes'} icon={Save} size="lg" disabled={busy}
          onPress={() => { void save(); }} style={styles.primaryButton} />
      </View> : <View style={styles.card}>
        <Text accessibilityRole="alert" style={styles.error}>
          {error ?? (group ? 'Only group admins can edit this group.' : 'Group was not found.')}
        </Text>
      </View>}
    </View>
  </RoomPage>;
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  content: { width: '100%', maxWidth: 640, alignSelf: 'center', gap: 20 },
  backButton: { alignSelf: 'flex-start' },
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
});
