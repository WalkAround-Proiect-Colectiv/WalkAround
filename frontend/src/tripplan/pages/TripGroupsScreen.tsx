import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, Share, StyleSheet, View } from 'react-native';
import * as Linking from 'expo-linking';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, Link2, MessageCircle, Pencil, Plus, RefreshCw, UsersRound } from 'lucide-react-native';
import { useSession } from '../../login/components/SessionProvider';
import GroupPicture from '../components/GroupPicture';
import TripPlanningScreen from './TripPlanningScreen';
import GroupChatScreen from './GroupChatScreen';
import {
  createGroupInvite, getTripGroup, listGroupInvites, listGroupPlans, listTripGroups,
  makeGroupPlanCurrent, revokeGroupInvite,
  type CreatedTripGroup, type TripGroupInvite, type TripGroupInviteSummary,
} from '../api/tripGroups';
import type { SavedTripPlan } from '../api/tripPlanning';
import { subscribeToGroupPlanSaves } from '../api/groupPlanNotifications';
import RoomPage from '../../theme/RoomPage';
import { Button, useShell } from '../../theme/ui';
import { colors, MIN_TOUCH, radii, shadows } from '../../theme/tokens';
import { Text } from '../../theme/typography';

const BLUE = colors.primary;

function invitationStatus(invite: TripGroupInviteSummary): string {
  if (invite.revokedAt) return 'Revoked';
  if (invite.usedAt) return 'Used';
  if (Date.parse(invite.expiresAt) <= Date.now()) return 'Expired';
  return 'Active';
}

export default function TripGroupsScreen() {
  const { session, ready } = useSession();
  const router = useRouter();
  const { desktop, bottomOffset } = useShell();
  const params = useLocalSearchParams<{ groupId?: string; tab?: string; planId?: string }>();
  const groupId = typeof params.groupId === 'string' ? params.groupId : null;
  const planning = params.tab === 'plan';
  const chatting = params.tab === 'chat';
  const [groups, setGroups] = useState<CreatedTripGroup[]>([]);
  const [selected, setSelected] = useState<CreatedTripGroup | null>(null);
  const [invitations, setInvitations] = useState<TripGroupInviteSummary[]>([]);
  const [plans, setPlans] = useState<SavedTripPlan[]>([]);
  const [selectingPlanId, setSelectingPlanId] = useState<string | null>(null);
  const [refreshingPlans, setRefreshingPlans] = useState(false);
  const [newInvite, setNewInvite] = useState<TripGroupInvite | null>(null);
  const [busy, setBusy] = useState(true);
  const [creating, setCreating] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const planRequestId = useRef(0);

  async function reloadPlans(targetGroupId: string) {
    const requestId = ++planRequestId.current;
    const found = await listGroupPlans(targetGroupId);
    if (requestId === planRequestId.current && targetGroupId === groupId) setPlans(found);
  }

  useEffect(() => {
    if (!session) return;
    let active = true;
    void listTripGroups()
      .then((results) => { if (active) setGroups(results); })
      .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : 'Could not load groups.'); })
      .finally(() => { if (active && !groupId) setBusy(false); });
    return () => { active = false; };
  }, [session, groupId]);

  useEffect(() => {
    const requestId = ++planRequestId.current;
    if (!session || !groupId) {
      setSelected(null);
      setInvitations([]);
      setPlans([]);
      setNewInvite(null);
      setBusy(false);
      return;
    }
    let active = true;
    setBusy(true);
    setError(null);
    setSelected(null);
    setInvitations([]);
    setPlans([]);
    setNewInvite(null);
    void getTripGroup(groupId)
      .then(async (group) => {
        if (!active) return;
        setSelected(group);
        const [foundPlans, foundInvites] = await Promise.all([
          listGroupPlans(groupId),
          group.memberRole === 'ADMIN' ? listGroupInvites(groupId) : Promise.resolve([]),
        ]);
        if (active) {
          if (requestId === planRequestId.current) setPlans(foundPlans);
          setInvitations(foundInvites);
        }
      })
      .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : 'Could not load group.'); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [session, groupId, params.planId]);

  useEffect(() => {
    if (!session || !groupId) return;
    let active = true;

    const unsubscribe = subscribeToGroupPlanSaves((saved) => {
      if (saved.groupId !== groupId) return;
      void reloadPlans(groupId).catch((reason) => {
        if (active) setError(reason instanceof Error ? reason.message : 'Could not load the new group plan.');
      });
    });
    return () => { active = false; unsubscribe(); };
  }, [session?.user.id, groupId]);

  async function createInvite() {
    if (!groupId || creating) return;
    setCreating(true);
    setError(null);
    setNotice(null);
    try {
      const result = await createGroupInvite(groupId);
      setNewInvite(result);
      setInvitations(await listGroupInvites(groupId));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not create an invitation.');
    } finally {
      setCreating(false);
    }
  }

  async function shareInvite() {
    if (!newInvite) return;
    const link = Linking.createURL('/trip-group-invite') + '#token=' + newInvite.token;
    try {
      if (Platform.OS === 'web') {
        await navigator.clipboard.writeText(link);
        setNotice('Invitation link copied.');
      } else {
        await Share.share({ message: link });
      }
    } catch {
      setNotice('Select and copy the link below to share it.');
    }
  }

  async function revoke(invitationId: string) {
    if (!groupId || revokingId) return;
    setRevokingId(invitationId);
    setError(null);
    try {
      await revokeGroupInvite(groupId, invitationId);
      if (newInvite?.id === invitationId) setNewInvite(null);
      setInvitations(await listGroupInvites(groupId));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not revoke the invitation.');
    } finally {
      setRevokingId(null);
    }
  }

  async function makeCurrent(planId: string) {
    if (!groupId || selectingPlanId) return;
    setSelectingPlanId(planId);
    setError(null);
    try {
      await makeGroupPlanCurrent(groupId, planId);
      await reloadPlans(groupId);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not select this plan.');
    } finally {
      setSelectingPlanId(null);
    }
  }

  async function refreshPlans() {
    if (!groupId || refreshingPlans) return;
    setRefreshingPlans(true);
    setError(null);
    try {
      await reloadPlans(groupId);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not refresh group plans.');
    } finally {
      setRefreshingPlans(false);
    }
  }

  if (!ready) return <View style={styles.center}><ActivityIndicator color={BLUE} /></View>;
  if (!session) return <Redirect href="/login" />;

  const link = newInvite ? Linking.createURL('/trip-group-invite') + '#token=' + newInvite.token : null;
  const currentPlan = plans.find((plan) => plan.current);
  const openedPlan = plans.find((plan) => plan.id === params.planId);

  if (planning && selected?.id === groupId && !busy) return <TripPlanningScreen key={openedPlan?.id ?? 'new'} group={selected}
    initialPlan={openedPlan}
    onGroupPlanSaved={(plan) => {
      planRequestId.current += 1;
      setPlans((current) => [plan, ...current.filter((item) => item.id !== plan.id)]);
    }} />;

  if (chatting && selected?.id === groupId && !busy) return <GroupChatScreen key={selected.id} group={selected} />;

  return <View style={styles.screen}>
    <RoomPage room="trips" title={selected?.name ?? 'Your groups'}
      subtitle={selected ? 'Your shared trip space' : 'Find the people you plan trips with.'}
      right={selected ? selected.pictureUrl ? <GroupPicture groupId={selected.id} size={64} />
        : <View style={styles.icon}><UsersRound size={25} color={BLUE} /></View> : undefined}>
      <Button kind="soft" size="sm" icon={ArrowLeft} label={groupId ? 'Back to your groups' : 'Back to trip planner'}
        onPress={() => groupId ? router.replace('/trip-groups') : router.push('/trip-plan')} style={styles.back} />

      {busy && <ActivityIndicator color={BLUE} />}
      {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      {notice && <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text>}

      {!groupId && !busy && <>
        <Button label="Create a group" icon={Plus} size="lg" onPress={() => router.push('/trip-group-create')}
          style={styles.createButton} />
        {groups.length === 0 ? <View style={styles.card}><Text style={styles.hint}>You are not in a trip group yet.</Text></View>
          : <View style={styles.groupGrid}>{groups.map((group) => <Pressable key={group.id} accessibilityRole="button"
            onPress={() => router.push({ pathname: '/trip-groups', params: { groupId: group.id } })}
            style={[styles.groupCard, desktop && styles.groupCardDesktop]}>
            {group.pictureUrl ? <GroupPicture groupId={group.id} size={48} />
              : <View style={styles.groupIcon}><UsersRound size={22} color={BLUE} /></View>}
            <View style={styles.groupText}><Text style={styles.groupName}>{group.name}</Text>
              <Text style={styles.hint}>{group.memberRole === 'ADMIN' ? 'Admin' : 'Member'}</Text></View>
          </Pressable>)}</View>}
      </>}

      {selected && !busy && <>
        <Button label="Plan a group trip" icon={Plus} size="lg" onPress={() => router.push({
          pathname: '/trip-groups', params: { groupId: selected.id, tab: 'plan' },
        })} style={styles.createButton} />
        <View style={[styles.columns, desktop && styles.columnsDesktop]}>
        <View style={styles.column}>
        <View style={styles.card}>
          <View style={styles.planHeading}>
            <Text style={styles.sectionTitle}>Group trip plans</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Refresh group plans"
              disabled={refreshingPlans} onPress={() => { void refreshPlans(); }} style={styles.iconButton}>
              {refreshingPlans ? <ActivityIndicator color={BLUE} size="small" />
                : <RefreshCw size={19} color={BLUE} />}
            </Pressable>
          </View>
          {currentPlan ? <View style={styles.currentPlan}>
            <Text style={styles.groupName}>{currentPlan.title} · Current plan</Text>
            <Text style={styles.body}>{currentPlan.departureCity} → {currentPlan.destinationCity}</Text>
            <Text style={styles.hint}>{currentPlan.transportMode.toLowerCase()} · {currentPlan.adults} adult{currentPlan.adults === 1 ? '' : 's'} · {currentPlan.stayingNights} nights</Text>
            <Text style={styles.hint}>Departure: {currentPlan.departureFrom.replace('T', ' ').slice(0, 16)} to {currentPlan.departureUntil.replace('T', ' ').slice(0, 16)}</Text>
            <Text style={styles.hint}>Budgets: €{currentPlan.transportBudget} transport · €{currentPlan.accommodationBudget} stay</Text>
            {currentPlan.description && <Text style={styles.body}>{currentPlan.description}</Text>}
            <Button kind="white" size="sm" label="Open current preset" onPress={() => router.push({
              pathname: '/trip-groups', params: { groupId: selected.id, tab: 'plan', planId: currentPlan.id },
            })} style={styles.back} />
          </View> : <Text style={styles.hint}>No group plan saved yet. Start a search and save its preset here.</Text>}
          {plans.filter((plan) => !plan.current).map((plan) => <View key={plan.id} style={styles.invitationRow}>
            <View style={styles.groupText}>
              <Text style={styles.body}>{plan.title}</Text>
              <Text style={styles.hint}>{plan.departureCity} → {plan.destinationCity} · {plan.adults} adults</Text>
              <Pressable accessibilityRole="button" style={styles.textAction} onPress={() => router.push({
                pathname: '/trip-groups', params: { groupId: selected.id, tab: 'plan', planId: plan.id },
              })}><Text style={styles.editText}>Open preset</Text></Pressable>
            </View>
            {selected.memberRole === 'ADMIN' && <Pressable accessibilityRole="button" style={styles.textAction}
              disabled={Boolean(selectingPlanId)} onPress={() => { void makeCurrent(plan.id); }}>
              <Text style={styles.editText}>{selectingPlanId === plan.id ? 'Selecting…' : 'Set current'}</Text>
            </Pressable>}
          </View>)}
        </View>
        {selected.description && <View style={styles.card}><Text style={styles.body}>{selected.description}</Text></View>}
        <View style={[styles.card, styles.roleCard]}>
          <Text style={styles.sectionTitle}>Your role</Text>
          <Text style={styles.roleBody}>{selected.memberRole === 'ADMIN' ? 'Admin' : 'Member'}</Text>
        </View>
        </View>
        <View style={styles.column}>
        {selected.memberRole === 'ADMIN' && <Button kind="ghost" label="Edit group" icon={Pencil}
          onPress={() => router.push({ pathname: '/trip-group-edit', params: { groupId: selected.id } })} />}
        {selected.memberRole === 'ADMIN' && <View style={styles.card}>
          <Text style={styles.sectionTitle}>Invite someone</Text>
          <Text style={styles.hint}>Each link can be used once. You can revoke it before it is used.</Text>
          <Button label={creating ? 'Creating link…' : 'Create invitation link'} icon={Link2} disabled={creating}
            onPress={() => { void createInvite(); }} />
          {link && <View style={styles.linkBox}>
            <Text style={styles.linkHint}>This link is shown only now. Share it before leaving this page.</Text>
            <Text style={styles.linkHint}>Expires {new Date(newInvite!.expiresAt).toLocaleString()}.</Text>
            <Text selectable style={styles.link}>{link}</Text>
            <Button kind="white" size="sm" label="Copy or share link" onPress={() => { void shareInvite(); }} />
          </View>}
          {invitations.length > 0 && <Text style={styles.sectionTitle}>Recent invitations</Text>}
          {invitations.map((invite) => <View key={invite.id} style={styles.invitationRow}>
            <View style={styles.groupText}>
              <Text style={styles.body}>{invitationStatus(invite)}</Text>
              <Text style={styles.hint}>Expires {new Date(invite.expiresAt).toLocaleString()}</Text>
            </View>
            {invitationStatus(invite) === 'Active' && <Pressable accessibilityRole="button" style={styles.textAction}
              disabled={Boolean(revokingId)} onPress={() => { void revoke(invite.id); }}>
              <Text style={styles.revoke}>{revokingId === invite.id ? 'Revoking…' : 'Revoke'}</Text>
            </Pressable>}
          </View>)}
        </View>}
        </View>
        </View>
      </>}
    </RoomPage>
    {selected && !busy && <Pressable accessibilityRole="button" accessibilityLabel="Open group chat"
      onPress={() => router.push({ pathname: '/trip-groups', params: { groupId: selected.id, tab: 'chat' } })}
      style={[styles.chatButton, { bottom: bottomOffset + 20 }]}>
      <MessageCircle size={25} color={colors.onPrimary} />
    </Pressable>}
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  back: { alignSelf: 'flex-start' },
  createButton: { alignSelf: 'flex-start', minWidth: 240 },
  icon: { width: 58, height: 58, borderRadius: 20, borderCurve: 'continuous', backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  hint: { color: colors.ink3, fontSize: 13, lineHeight: 19 },
  card: { backgroundColor: colors.surface, borderRadius: radii.card, borderCurve: 'continuous', padding: 22, gap: 12, boxShadow: shadows.s1 },
  roleCard: { backgroundColor: colors.tint2 },
  roleBody: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  columns: { gap: 16 },
  columnsDesktop: { flexDirection: 'row', alignItems: 'flex-start', gap: 24 },
  column: { flex: 1, gap: 16, width: '100%' },
  groupGrid: { gap: 12, flexDirection: 'row', flexWrap: 'wrap' },
  groupCard: { backgroundColor: colors.surface, borderRadius: radii.card, borderCurve: 'continuous', padding: 16, minHeight: 80,
    flexDirection: 'row', alignItems: 'center', gap: 14, width: '100%', boxShadow: shadows.s1 },
  groupCardDesktop: { width: '48.5%' },
  groupIcon: { width: 48, height: 48, borderRadius: 16, borderCurve: 'continuous', backgroundColor: colors.tint3, alignItems: 'center', justifyContent: 'center' },
  groupText: { flex: 1 },
  groupName: { color: colors.ink, fontSize: 17, fontWeight: '800' },
  sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: '800' },
  planHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  iconButton: { width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  currentPlan: { backgroundColor: colors.tint4, borderRadius: radii.input, borderCurve: 'continuous', padding: 16, gap: 6 },
  body: { color: colors.ink2, fontSize: 14, lineHeight: 20 },
  textAction: { minHeight: MIN_TOUCH, justifyContent: 'center' },
  editText: { color: BLUE, fontSize: 14, fontWeight: '800' },
  linkBox: { backgroundColor: colors.tint4, borderRadius: radii.input, borderCurve: 'continuous', padding: 14, gap: 10 },
  linkHint: { color: colors.ink, fontSize: 13, lineHeight: 19 },
  link: { color: BLUE, fontSize: 12.5, lineHeight: 18 },
  invitationRow: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderColor: colors.line, paddingTop: 12, gap: 8 },
  revoke: { color: colors.danger, fontWeight: '700', fontSize: 13 },
  error: { color: colors.danger, fontSize: 13, lineHeight: 19 },
  notice: { color: colors.primary, fontSize: 13, lineHeight: 19 },
  chatButton: { position: 'absolute', right: 20, width: 60, height: 60, borderRadius: radii.pill,
    backgroundColor: BLUE, alignItems: 'center', justifyContent: 'center', boxShadow: shadows.float },
});
