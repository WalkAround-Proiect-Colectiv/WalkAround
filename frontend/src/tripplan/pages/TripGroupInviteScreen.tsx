import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { ArrowLeft, UsersRound } from 'lucide-react-native';
import { useSession } from '../../login/components/SessionProvider';
import { acceptGroupInvite, previewGroupInvite, type TripGroupInvitePreview } from '../api/tripGroups';
import { clearPendingGroupInvite, readPendingGroupInvite, savePendingGroupInvite } from '../api/pendingGroupInvite';
import GroupPicture from '../components/GroupPicture';
import RoomPage from '../../theme/RoomPage';
import { Button } from '../../theme/ui';
import { colors, radii, shadows } from '../../theme/tokens';
import { Text } from '../../theme/typography';

const BLUE = colors.primary;

function tokenFromUrl(url: string | null): string | null {
  return /#token=([A-Za-z0-9_-]{43})(?:&|$)/.exec(url ?? '')?.[1] ?? null;
}

export default function TripGroupInviteScreen() {
  const { session, ready } = useSession();
  const router = useRouter();
  const url = Linking.useURL();
  const [token, setToken] = useState<string | null>(null);
  const [preview, setPreview] = useState<TripGroupInvitePreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    async function loadToken() {
      try {
        const fromLink = tokenFromUrl(url)
          ?? (Platform.OS === 'web' ? tokenFromUrl(window.location.href) : null);
        if (fromLink) {
          await savePendingGroupInvite(fromLink);
          if (Platform.OS === 'web') {
            window.history.replaceState(null, '', window.location.pathname + window.location.search);
          }
        }
        const found = fromLink ?? await readPendingGroupInvite();
        if (!active) return;
        setToken(found);
        setLoading(false);
        if (found && !session) router.replace('/login');
      } catch {
        if (active) {
          setError('Could not open this invitation. Try the link again.');
          setLoading(false);
        }
      }
    }
    void loadToken();
    return () => { active = false; };
  }, [ready, session, url, router]);

  useEffect(() => {
    if (!session || !token) return;
    let active = true;
    setLoading(true);
    void previewGroupInvite(token)
      .then((result) => { if (active) setPreview(result); })
      .catch((reason) => {
        if (active) {
          setError(reason instanceof Error ? reason.message : 'Invitation is unavailable.');
          void clearPendingGroupInvite();
        }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [session, token]);

  async function join() {
    if (!token || busy) return;
    setBusy(true);
    setError(null);
    try {
      const group = await acceptGroupInvite(token);
      await clearPendingGroupInvite();
      router.replace({ pathname: '/trip-groups', params: { groupId: group.id } });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not join the group.');
    } finally {
      setBusy(false);
    }
  }

  async function leave() {
    await clearPendingGroupInvite();
    router.replace('/trip-plan');
  }

  return <RoomPage room="trips" title="Group invitation" subtitle="Join a trip group and plan together.">
    <View style={styles.content}>
      <Button kind="soft" size="sm" icon={ArrowLeft} label="Back to trip planner"
        onPress={() => { void leave(); }} style={styles.back} />
      <View style={styles.card}>
        {preview?.pictureAvailable && token ? <GroupPicture inviteToken={token} size={72} />
          : <View style={styles.icon}><UsersRound size={27} color={BLUE} /></View>}
        {loading ? <ActivityIndicator color={BLUE} /> : preview ? <>
          <Text style={styles.body}>You have been invited to join</Text>
          <Text style={styles.groupName}>{preview.groupName}</Text>
          <Text style={styles.hint}>This invitation expires {new Date(preview.expiresAt).toLocaleString()}.</Text>
          <Button label={busy ? 'Joining…' : 'Join group'} size="lg" fullWidth disabled={busy}
            onPress={() => { void join(); }} />
        </> : <Text style={styles.body}>This invitation is unavailable.</Text>}
        {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      </View>
    </View>
  </RoomPage>;
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 560, alignSelf: 'center', gap: 20 },
  back: { alignSelf: 'flex-start' },
  card: { backgroundColor: colors.surface, borderRadius: radii.card, borderCurve: 'continuous', padding: 28, alignItems: 'center', gap: 14, boxShadow: shadows.s1 },
  icon: { width: 58, height: 58, borderRadius: 20, borderCurve: 'continuous', backgroundColor: colors.tint4, alignItems: 'center', justifyContent: 'center' },
  body: { color: colors.ink2, fontSize: 15, textAlign: 'center' },
  groupName: { color: colors.ink, fontSize: 24, fontWeight: '800', textAlign: 'center' },
  hint: { color: colors.ink3, fontSize: 12.5, textAlign: 'center' },
  error: { color: colors.danger, fontSize: 13, lineHeight: 19, textAlign: 'center' },
});
