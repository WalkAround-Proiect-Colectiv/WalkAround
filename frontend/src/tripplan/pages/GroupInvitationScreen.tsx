import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, UsersRound } from 'lucide-react-native';
import {
  acceptDirectInvite, declineDirectInvite, getReceivedInvite, type ReceivedDirectInvite,
} from '../api/directInvites';
import { closedInviteMessage, expiresText } from '../api/directInviteText';

const BLUE = '#0065EB';

/** Opened from the invitation notification: shows one invitation with Accept and Decline. */
export default function GroupInvitationScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { invitationId } = useLocalSearchParams<{ invitationId?: string }>();
  const id = typeof invitationId === 'string' ? invitationId : null;
  const [invite, setInvite] = useState<ReceivedDirectInvite | null>(null);
  const [loading, setLoading] = useState(Boolean(id));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(id ? null : 'This invitation link is not valid.');

  useEffect(() => {
    if (!id) return;
    let active = true;
    getReceivedInvite(id)
      .then((found) => { if (active) setInvite(found); })
      .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : 'Could not load the invitation.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);

  async function answer(accept: boolean) {
    if (!invite) return;
    setBusy(true);
    setError(null);
    try {
      if (accept) {
        const group = await acceptDirectInvite(invite.id);
        router.replace({ pathname: '/trip-groups', params: { groupId: group.id } });
        return;
      }
      await declineDirectInvite(invite.id);
      setInvite({ ...invite, status: 'DECLINED' });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not answer the invitation.');
      // The invitation may have changed meanwhile, for example been cancelled; show its current state.
      void getReceivedInvite(invite.id).then(setInvite).catch(() => {});
    } finally {
      setBusy(false);
    }
  }

  const closed = invite ? closedInviteMessage(invite.status) : null;
  return <ScrollView style={styles.screen} contentContainerStyle={[styles.content, {
    paddingTop: Math.max(insets.top, 16), paddingBottom: Math.max(insets.bottom, 24) + 24,
  }]}>
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back to your groups"
        onPress={() => router.replace('/trip-groups')} style={styles.back}><ArrowLeft size={21} color="#202632" /></Pressable>
      <Text style={styles.brand}>WalkAround</Text><View style={styles.spacer} />
    </View>
    <View style={styles.card}>
      <View style={styles.icon}><UsersRound size={25} color={BLUE} /></View>
      {loading && <ActivityIndicator color={BLUE} />}
      {invite && <>
        <Text style={styles.hint}>Group invitation</Text>
        <Text accessibilityRole="header" style={styles.title}>{invite.groupName}</Text>
        <Text style={styles.body}>{invite.invitedByName} invited you to join this trip group.</Text>
        {!closed && <Text style={styles.hint}>{expiresText(invite.expiresAt)}</Text>}
      </>}
      {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      {closed && <Text style={styles.notice}>{closed}</Text>}
      {invite?.status === 'ACCEPTED' && <Pressable accessibilityRole="button"
        onPress={() => router.replace({ pathname: '/trip-groups', params: { groupId: invite.groupId } })}
        style={styles.accept}><Text style={styles.acceptText}>Open the group</Text></Pressable>}
      {invite && !closed && <View style={styles.actions}>
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => { void answer(true); }}
          style={[styles.accept, busy && styles.disabled]}>
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.acceptText}>Accept</Text>}
        </Pressable>
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => { void answer(false); }}
          style={[styles.decline, busy && styles.disabled]}><Text style={styles.declineText}>Decline</Text></Pressable>
      </View>}
    </View>
  </ScrollView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F4F7FB' },
  content: { paddingHorizontal: 16, width: '100%', maxWidth: 620, alignSelf: 'center', gap: 16 },
  header: { height: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { width: 42, height: 42, borderRadius: 15, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  brand: { color: BLUE, fontSize: 18, fontWeight: '800' },
  spacer: { width: 42 },
  card: { backgroundColor: '#fff', borderRadius: 22, borderWidth: 1, borderColor: '#E8EDF4', padding: 22, gap: 10, alignItems: 'center' },
  icon: { width: 54, height: 54, borderRadius: 18, backgroundColor: '#EAF3FF', alignItems: 'center', justifyContent: 'center' },
  title: { color: '#202632', fontSize: 24, fontWeight: '800', textAlign: 'center' },
  body: { color: '#4C5A6C', fontSize: 15, lineHeight: 21, textAlign: 'center' },
  hint: { color: '#788596', fontSize: 13, lineHeight: 19, textAlign: 'center' },
  notice: { color: '#184B94', fontSize: 14, lineHeight: 20, textAlign: 'center' },
  error: { color: '#C51B2D', fontSize: 14, lineHeight: 20, textAlign: 'center' },
  actions: { flexDirection: 'row', gap: 10, marginTop: 8 },
  accept: { minHeight: 48, minWidth: 120, borderRadius: 15, backgroundColor: BLUE, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  acceptText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  decline: { minHeight: 48, minWidth: 120, borderRadius: 15, borderWidth: 1, borderColor: '#D7DFEA', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  declineText: { color: '#4C5A6C', fontSize: 15, fontWeight: '800' },
  disabled: { opacity: 0.5 },
});
