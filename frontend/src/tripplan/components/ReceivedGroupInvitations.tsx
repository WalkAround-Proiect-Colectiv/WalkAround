import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { MailOpen } from 'lucide-react-native';
import {
  acceptDirectInvite, declineDirectInvite, listReceivedInvites, type ReceivedDirectInvite,
} from '../api/directInvites';
import { expiresText } from '../api/directInviteText';
import { subscribeToInboxChanges } from '../../notifications/liveInbox';

const BLUE = '#0065EB';

/** Waiting invitations of the signed-in user, so they can be answered even without the notification. */
export default function ReceivedGroupInvitations({ onJoined }: { onJoined(groupId: string): void }) {
  const [invites, setInvites] = useState<ReceivedDirectInvite[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let request = 0;
    const load = () => {
      const id = ++request;
      listReceivedInvites()
        .then((found) => { if (active && id === request) { setInvites(found); setError(null); } })
        .catch(() => { if (active && id === request) setError('Could not load your invitations.'); });
    };
    load();
    // A new invitation arrives as an inbox notification, so the list reloads when the inbox changes.
    const unsubscribe = subscribeToInboxChanges(load);
    return () => { active = false; unsubscribe(); };
  }, []);

  async function answer(invite: ReceivedDirectInvite, accept: boolean) {
    setBusyId(invite.id);
    setError(null);
    try {
      if (accept) {
        await acceptDirectInvite(invite.id);
        onJoined(invite.groupId);
      } else {
        await declineDirectInvite(invite.id);
      }
      setInvites((list) => list.filter((item) => item.id !== invite.id));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not answer the invitation.');
      setInvites((list) => list.filter((item) => item.id !== invite.id || !accept));
    } finally {
      setBusyId(null);
    }
  }

  if (invites.length === 0 && !error) return null;
  return <View style={styles.card}>
    <View style={styles.heading}><MailOpen size={19} color={BLUE} /><Text style={styles.title}>Invitations</Text></View>
    {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    {invites.map((invite) => <View key={invite.id} style={styles.row}>
      <Text style={styles.name}>{invite.groupName}</Text>
      <Text style={styles.hint}>{invite.invitedByName} invited you · {expiresText(invite.expiresAt)}</Text>
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Accept the invitation to ${invite.groupName}`}
          disabled={Boolean(busyId)} onPress={() => { void answer(invite, true); }} style={styles.accept}>
          {busyId === invite.id ? <ActivityIndicator color="#fff" /> : <Text style={styles.acceptText}>Accept</Text>}
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`Decline the invitation to ${invite.groupName}`}
          disabled={Boolean(busyId)} onPress={() => { void answer(invite, false); }} style={styles.decline}>
          <Text style={styles.declineText}>Decline</Text>
        </Pressable>
      </View>
    </View>)}
  </View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 22, borderWidth: 1, borderColor: '#B5D1FA', padding: 18, gap: 12 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: '#202632', fontSize: 17, fontWeight: '800' },
  row: { gap: 4, borderTopWidth: 1, borderColor: '#ECF0F5', paddingTop: 12 },
  name: { color: '#202632', fontSize: 16, fontWeight: '800' },
  hint: { color: '#788596', fontSize: 13, lineHeight: 19 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 6 },
  accept: { minHeight: 42, minWidth: 96, borderRadius: 13, backgroundColor: BLUE, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  acceptText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  decline: { minHeight: 42, minWidth: 96, borderRadius: 13, borderWidth: 1, borderColor: '#D7DFEA', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  declineText: { color: '#4C5A6C', fontSize: 14, fontWeight: '800' },
  error: { color: '#C51B2D', fontSize: 13, lineHeight: 19 },
});
