import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bell, X } from 'lucide-react-native';
import { useSession } from '../../login/components/SessionProvider';
import { refreshSession } from '../../login/api/session';
import { getUnseenReminders, markReminderSeen } from '../api/events';
import { formatEventDate } from '../format';
import { publishGroupPlanSaved } from '../../tripplan/api/groupPlanNotifications';
import { environment } from '../../config/environment';
import { Text } from '../../theme/typography';
import { useShell } from '../../theme/ui';
import { colors, DESKTOP_BREAKPOINT, MIN_TOUCH, NAV_HEIGHT_DESKTOP, radii, shadows } from '../../theme/tokens';

type Reminder = {
  type: 'EVENT_REMINDER';
  eventKey: string;
  localityKey: string;
  title: string;
  startsAt: string;
  allDay: boolean;
  venueName: string | null;
};

type GroupPlanNotification = {
  type: 'GROUP_PLAN_SAVED';
  groupId: string;
  planId: string;
  groupName: string;
  title: string;
};

type Notification = Reminder | GroupPlanNotification;

function notificationKey(notification: Notification): string {
  return notification.type === 'EVENT_REMINDER'
    ? `event:${notification.eventKey}`
    : `group-plan:${notification.planId}`;
}

const RECONNECT_DELAY_MS = 5000;

function notificationsUrl(token: string): string | null {
  const base = process.env.EXPO_PUBLIC_WS_URL?.trim();
  if (!base) return null;
  return `${base.replace(/\/+$/, '')}/ws/notifications?token=${encodeURIComponent(token)}`;
}

function parseNotification(data: unknown): Notification | null {
  if (typeof data !== 'string') return null;
  try {
    const message = JSON.parse(data);
    if (message?.type === 'GROUP_PLAN_SAVED') {
      const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (!uuid.test(message.groupId) || !uuid.test(message.planId)
          || typeof message.groupName !== 'string' || typeof message.title !== 'string') return null;
      return {
        type: 'GROUP_PLAN_SAVED', groupId: message.groupId, planId: message.planId,
        groupName: message.groupName, title: message.title,
      };
    }
    if (message?.type !== 'EVENT_REMINDER' || typeof message.eventKey !== 'string') return null;
    return {
      type: 'EVENT_REMINDER',
      eventKey: message.eventKey,
      localityKey: message.localityKey,
      title: message.title,
      startsAt: message.startsAt,
      allDay: Boolean(message.allDay),
      venueName: message.venueName ?? null,
    };
  } catch {
    return null;
  }
}

/**
 * In-app notifications shown over any screen. Event reminders are fetched after sign-in if missed;
 * group plan notifications arrive through the existing authenticated WebSocket while connected.
 */
export default function ReminderBanner() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { topOffset } = useShell();
  // The banner is mounted outside AppShell, so the shell context may be empty; fall back to the nav height.
  const navClearance = Math.max(topOffset, width >= DESKTOP_BREAKPOINT ? NAV_HEIGHT_DESKTOP : 0);
  const { session } = useSession();
  const accessToken = session?.accessToken ?? null;
  const expiresAt = session?.expiresAt ?? null;
  const userId = session?.user.id ?? null;
  const [queue, setQueue] = useState<Notification[]>([]);

  const add = (notification: Notification) => setQueue(current =>
    current.some(item => notificationKey(item) === notificationKey(notification))
      ? current : [...current, notification]);

  // Reminders that were sent while the app was closed.
  useEffect(() => {
    if (!userId) return;
    let active = true;
    getUnseenReminders()
      .then(list => { if (active) list.forEach(reminder => add({ ...reminder, type: 'EVENT_REMINDER' })); })
      .catch(() => { /* Live reminders still work; missed ones are retried next start. */ });
    return () => { active = false; setQueue([]); };
  }, [userId]);

  // Live notifications. Reconnects when the access token is refreshed or the connection drops. The server
  // rejects expired tokens, so an expiring session is refreshed first; the new token re-runs this effect.
  useEffect(() => {
    if (!accessToken || !expiresAt) return;
    const url = notificationsUrl(accessToken);
    if (!url) return;
    let socket: WebSocket | null = null;
    let retry: ReturnType<typeof setTimeout> | null = null;
    let closed = false;
    const connect = () => {
      if (Date.parse(expiresAt) <= Date.now() + 30_000) {
        refreshSession().catch(() => { if (!closed) retry = setTimeout(connect, RECONNECT_DELAY_MS); });
        return;
      }
      socket = new WebSocket(url);
      socket.onmessage = event => {
        const notification = parseNotification(event.data);
        if (!notification) return;
        add(notification);
        if (notification.type === 'GROUP_PLAN_SAVED') {
          publishGroupPlanSaved({ groupId: notification.groupId, planId: notification.planId });
        }
      };
      socket.onclose = () => {
        if (!closed) retry = setTimeout(connect, RECONNECT_DELAY_MS);
      };
    };
    connect();
    return () => {
      closed = true;
      if (retry) clearTimeout(retry);
      socket?.close();
    };
  }, [accessToken, expiresAt]);

  const current = queue[0];

  useEffect(() => {
    if (!current) return;

    const timeout = setTimeout(() => {
      setQueue((items) => items[0] === current ? items.slice(1) : items);
    }, environment.notificationDisplayMs);

    return () => clearTimeout(timeout);
  }, [current]);

  if (!current) return null;

  function dismiss(open: boolean) {
    setQueue(items => items.slice(1));
    if (current.type === 'EVENT_REMINDER') {
      markReminderSeen(current.eventKey).catch(() => {});
      if (open) {
        router.push({ pathname: '/events/details', params: {
          localityKey: current.localityKey, eventKey: current.eventKey,
        } });
      }
    } else if (open) {
      router.push({ pathname: '/trip-groups', params: {
        groupId: current.groupId, tab: 'plan', planId: current.planId,
      } });
    }
  }

  return (
    <View pointerEvents="box-none" style={[styles.wrapper, { top: Math.max(insets.top, navClearance) + 8 }]}>
      <View accessibilityRole="alert" style={styles.banner}>
        <View style={styles.iconWrap}><Bell size={20} color={colors.primary} /></View>
        <View style={styles.body}>
          <Text style={styles.title} numberOfLines={2}>
            {current.type === 'GROUP_PLAN_SAVED' ? `New plan saved: ${current.title}` : current.title}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            {current.type === 'GROUP_PLAN_SAVED' ? current.groupName : <>
            {formatEventDate(current.startsAt, current.allDay)}{current.venueName ? ` · ${current.venueName}` : ''}
            </>}
          </Text>
          <Pressable accessibilityRole="button" onPress={() => dismiss(true)} style={styles.actionButton}>
            <Text style={styles.action}>{current.type === 'GROUP_PLAN_SAVED' ? 'View plan' : 'View event'}</Text>
          </Pressable>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Dismiss notification" onPress={() => dismiss(false)} hitSlop={8} style={styles.close}>
          <X size={18} color={colors.ink2} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { position: 'absolute', left: 12, right: 12, alignItems: 'center', zIndex: 1000 },
  banner: {
    width: '100%', maxWidth: 520, flexDirection: 'row', gap: 12, alignItems: 'flex-start', padding: 14,
    borderRadius: radii.card, borderCurve: 'continuous', backgroundColor: colors.surface,
    borderWidth: 1.5, borderColor: colors.primarySoft, boxShadow: shadows.s2,
  },
  iconWrap: {
    width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: radii.pill, backgroundColor: colors.primarySoft,
    alignItems: 'center', justifyContent: 'center',
  },
  body: { flex: 1, gap: 2, minWidth: 0 },
  title: { color: colors.ink, fontWeight: '700', fontSize: 15.5 },
  meta: { color: colors.ink2, fontSize: 13.5 },
  actionButton: { minHeight: MIN_TOUCH, justifyContent: 'center', alignSelf: 'flex-start' },
  action: { color: colors.primary, fontWeight: '700', fontSize: 15 },
  close: {
    width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: radii.pill, backgroundColor: colors.surface2,
    alignItems: 'center', justifyContent: 'center',
  },
});
