import { StyleSheet, View } from 'react-native';
import { AlertTriangle, ArrowLeft, CalendarX, Link2Off, RotateCcw } from 'lucide-react-native';
import { Text } from '../../../theme/typography';
import { Button } from '../../../theme/ui';
import { colors, radii, rooms, shadows } from '../../../theme/tokens';

export function LoadingSkeleton() {
  return (
    <View accessibilityLabel="Loading event details" style={styles.skeletonWrapper}>
      <View style={styles.skeletonHero} />
      <View style={styles.skeletonTitle} />
      <View style={styles.skeletonCard}>
        <View style={styles.skeletonLine} />
        <View style={styles.skeletonLineShort} />
      </View>
      <View style={styles.skeletonCard}>
        <View style={styles.skeletonLine} />
        <View style={styles.skeletonLine} />
        <View style={styles.skeletonLineShort} />
      </View>
    </View>
  );
}

export function IncompleteLinkState({ onBack }: { onBack(): void }) {
  return (
    <View style={styles.stateCard}>
      <View style={styles.iconCircle}>
        <Link2Off size={26} color={rooms.explore.stamp} />
      </View>
      <Text style={styles.stateTitle}>This event link is incomplete</Text>
      <Text style={styles.stateBody}>
        The link is missing the town or event identifier needed to open the event.
      </Text>
      <Button label="Back to events" icon={ArrowLeft} size="sm" onPress={onBack} />
    </View>
  );
}

export function NotFoundState({ onBack }: { onBack(): void }) {
  return (
    <View style={styles.stateCard}>
      <View style={styles.iconCircle}>
        <CalendarX size={26} color={rooms.explore.stamp} />
      </View>
      <Text style={styles.stateTitle}>This event is no longer available</Text>
      <Text style={styles.stateBody}>
        It may have already ended or been removed from the upcoming events list.
      </Text>
      <Button label="Back to events" icon={ArrowLeft} size="sm" onPress={onBack} />
    </View>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry(): void;
}) {
  return (
    <View accessibilityRole="alert" style={[styles.stateCard, styles.errorCard]}>
      <View style={[styles.iconCircle, styles.errorIconCircle]}>
        <AlertTriangle size={26} color={colors.danger} />
      </View>
      <Text style={styles.stateTitle}>Could not load event details</Text>
      <Text style={styles.stateBody}>{message}</Text>
      <Button label="Try again" accessibilityLabel="Retry loading event details" icon={RotateCcw} size="sm" onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  skeletonWrapper: {
    gap: 16,
    width: '100%',
  },
  skeletonHero: {
    width: '100%',
    height: 220,
    borderRadius: radii.card,
    borderCurve: 'continuous',
    backgroundColor: colors.tint1,
  },
  skeletonTitle: {
    width: '72%',
    height: 30,
    borderRadius: radii.small,
    backgroundColor: colors.surface2,
  },
  skeletonCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderCurve: 'continuous',
    padding: 20,
    gap: 12,
    boxShadow: shadows.s1,
  },
  skeletonLine: {
    width: '92%',
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.surface2,
  },
  skeletonLineShort: {
    width: '58%',
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.surface2,
  },
  stateCard: {
    padding: 28,
    borderRadius: radii.card,
    borderCurve: 'continuous',
    backgroundColor: rooms.explore.field,
    alignItems: 'center',
    gap: 12,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    boxShadow: shadows.s1,
  },
  errorCard: {
    backgroundColor: colors.dangerBg,
  },
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorIconCircle: {
    backgroundColor: colors.surface,
  },
  stateTitle: {
    color: colors.ink,
    fontSize: 19,
    fontWeight: '800',
    textAlign: 'center',
  },
  stateBody: {
    color: colors.ink2,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
  },
});
