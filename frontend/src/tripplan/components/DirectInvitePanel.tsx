import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { AtSign } from 'lucide-react-native';
import {
  cancelDirectInvite, inviteByUsername, listWaitingInvites, suggestInvitees,
  type DirectInviteSummary, type InviteCandidate,
} from '../api/directInvites';
import { checkUsername, expiresText, personLabel, suggestionQuery } from '../api/directInviteText';

const BLUE = '#0065EB';

/** For group admins: invite a user by username, see waiting invitations and cancel them. */
export default function DirectInvitePanel({ groupId }: { groupId: string }) {
  const [text, setText] = useState('');
  const [suggestions, setSuggestions] = useState<InviteCandidate[]>([]);
  const [waiting, setWaiting] = useState<DirectInviteSummary[]>([]);
  const [sending, setSending] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const lookup = useRef(0);

  useEffect(() => {
    let active = true;
    listWaitingInvites(groupId)
      .then((found) => { if (active) setWaiting(found); })
      .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : 'Could not load invitations.'); });
    return () => { active = false; };
  }, [groupId]);

  // Suggestions follow the text after a short pause; a slower, older answer never replaces a newer one.
  useEffect(() => {
    const id = ++lookup.current;
    const query = suggestionQuery(text);
    const timer = setTimeout(() => {
      if (!query) { setSuggestions([]); return; }
      suggestInvitees(groupId, query)
        .then((found) => { if (id === lookup.current) setSuggestions(found); })
        .catch(() => { if (id === lookup.current) setSuggestions([]); });
    }, query ? 300 : 0);
    return () => clearTimeout(timer);
  }, [groupId, text]);

  async function send(username: string) {
    const checked = checkUsername(username);
    if ('error' in checked) { setError(checked.error); setNotice(null); return; }
    setSending(true);
    setError(null);
    setNotice(null);
    try {
      const sent = await inviteByUsername(groupId, checked.username);
      setWaiting((list) => [sent, ...list.filter((item) => item.id !== sent.id)]);
      setText('');
      setNotice(`Invitation sent to @${sent.username}.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not send the invitation.');
    } finally {
      setSending(false);
    }
  }

  async function cancel(inviteId: string) {
    setCancellingId(inviteId);
    setError(null);
    setNotice(null);
    try {
      await cancelDirectInvite(groupId, inviteId);
      setWaiting((list) => list.filter((item) => item.id !== inviteId));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not cancel the invitation.');
    } finally {
      setCancellingId(null);
    }
  }

  return <View style={styles.card}>
    <Text style={styles.title}>Invite by username</Text>
    <Text style={styles.hint}>They get a notification and join after accepting.</Text>
    <View style={styles.row}>
      <View style={styles.inputBox}>
        <AtSign size={16} color="#788596" />
        <TextInput value={text} onChangeText={setText} placeholder="username" autoCapitalize="none"
          autoCorrect={false} accessibilityLabel="Username to invite" maxLength={51} style={styles.input}
          onSubmitEditing={() => { void send(text); }} />
      </View>
      <Pressable accessibilityRole="button" disabled={sending} onPress={() => { void send(text); }}
        style={[styles.button, sending && styles.disabled]}>
        {sending ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Invite</Text>}
      </Pressable>
    </View>
    {suggestions.length > 0 && <View accessibilityRole="list" style={styles.suggestions}>
      {suggestions.map((person) => <Pressable key={person.username} accessibilityRole="button"
        accessibilityLabel={`Invite ${person.username}`} disabled={person.invited || sending}
        onPress={() => { void send(person.username); }} style={styles.suggestion}>
        <Text style={styles.body}>{personLabel(person.username, person.displayName)}</Text>
        <Text style={person.invited ? styles.hint : styles.link}>{person.invited ? 'Invited' : 'Invite'}</Text>
      </Pressable>)}
    </View>}
    {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    {notice && <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text>}
    {waiting.length > 0 && <Text style={styles.subtitle}>Waiting for an answer</Text>}
    {waiting.map((invite) => <View key={invite.id} style={styles.waitingRow}>
      <View style={styles.grow}>
        <Text style={styles.body}>{personLabel(invite.username, invite.displayName)}</Text>
        <Text style={styles.hint}>{expiresText(invite.expiresAt)}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`Cancel the invitation of ${invite.username}`}
        disabled={Boolean(cancellingId)} onPress={() => { void cancel(invite.id); }}>
        <Text style={styles.cancel}>{cancellingId === invite.id ? 'Cancelling…' : 'Cancel'}</Text>
      </Pressable>
    </View>)}
  </View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 22, borderWidth: 1, borderColor: '#E8EDF4', padding: 18, gap: 12 },
  title: { color: '#202632', fontSize: 17, fontWeight: '800' },
  subtitle: { color: '#202632', fontSize: 15, fontWeight: '800' },
  hint: { color: '#788596', fontSize: 13, lineHeight: 19 },
  body: { color: '#4C5A6C', fontSize: 14, lineHeight: 20, flexShrink: 1 },
  row: { flexDirection: 'row', gap: 8 },
  inputBox: { flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1,
    borderColor: '#D7DFEA', borderRadius: 14, paddingHorizontal: 12, backgroundColor: '#FAFCFF' },
  input: { flex: 1, minWidth: 0, color: '#202632', fontSize: 15, paddingVertical: 10 },
  button: { minHeight: 48, minWidth: 84, borderRadius: 14, backgroundColor: BLUE, alignItems: 'center',
    justifyContent: 'center', paddingHorizontal: 16 },
  buttonText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  disabled: { opacity: 0.5 },
  suggestions: { borderWidth: 1, borderColor: '#E8EDF4', borderRadius: 14, overflow: 'hidden' },
  suggestion: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8,
    paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1, borderColor: '#F0F3F7' },
  link: { color: BLUE, fontSize: 13, fontWeight: '800' },
  waitingRow: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderColor: '#ECF0F5', paddingTop: 12, gap: 8 },
  grow: { flex: 1 },
  cancel: { color: '#C51B2D', fontWeight: '700', fontSize: 13 },
  error: { color: '#C51B2D', fontSize: 13, lineHeight: 19 },
  notice: { color: '#184B94', fontSize: 13, lineHeight: 19 },
});
