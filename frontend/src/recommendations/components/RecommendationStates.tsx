import { StyleSheet, View } from 'react-native';
import {
  AlertTriangle,
  Compass,
  MapPinOff,
  RotateCcw,
  Settings,
  WifiOff,
} from 'lucide-react-native';
import { Text } from '../../theme/typography';
import { Button } from '../../theme/ui';
import { colors, radii, rooms, shadows } from '../../theme/tokens';

export function OfflineBanner() {
  return (
    <View accessibilityRole="alert" style={styles.offlineBanner}>
      <WifiOff size={18} color={colors.warnInk} />
      <Text style={styles.offlineBannerText}>
        You Appear to Be Offline · Showing cached recommendations if available
      </Text>
    </View>
  );
}

export function LoadingSkeleton() {
  return (
    <View accessibilityLabel="Loading activity recommendations" style={styles.skeletonList}>
      {[1, 2, 3].map(index => (
        <View key={index} style={styles.skeletonCard}>
          <View style={styles.skeletonBadgeRow}>
            <View style={styles.skeletonChip} />
            <View style={styles.skeletonChipSmall} />
          </View>
          <View style={styles.skeletonTitle} />
          <View style={styles.skeletonBody} />
        </View>
      ))}
    </View>
  );
}

export interface EmptyStateProps {
  radiusMeters: number;
  canExpandRadius: boolean;
  onExpandRadius(): void;
  onRetry(): void;
}

export function EmptyState({
  radiusMeters,
  canExpandRadius,
  onExpandRadius,
  onRetry,
}: EmptyStateProps) {
  return (
    <View style={styles.stateCard}>
      <View style={styles.iconCircle}>
        <Compass size={26} color={rooms.explore.stamp} />
      </View>
      <Text style={styles.stateTitle}>No activities found nearby</Text>
      <Text style={styles.stateBody}>
        We could not find matching points of interest within {radiusMeters} m of your location.
        Try expanding the search radius.
      </Text>
      <View style={styles.buttonRow}>
        {canExpandRadius && (
          <Button
            label="Try a larger radius"
            accessibilityLabel="Expand search radius"
            size="sm"
            onPress={onExpandRadius}
          />
        )}
        <Button
          label="Refresh"
          accessibilityLabel="Refresh recommendations"
          kind="white"
          size="sm"
          icon={RotateCcw}
          onPress={onRetry}
        />
      </View>
    </View>
  );
}

export interface ErrorStateProps {
  message: string;
  onRetry(): void;
}

export function ErrorState({ message, onRetry }: ErrorStateProps) {
  return (
    <View accessibilityRole="alert" style={[styles.stateCard, styles.errorCard]}>
      <View style={styles.iconCircle}>
        <AlertTriangle size={26} color={colors.danger} />
      </View>
      <Text style={styles.stateTitle}>Could not load recommendations</Text>
      <Text style={styles.stateBody}>{message}</Text>
      <Button
        label="Try again"
        accessibilityLabel="Retry loading recommendations"
        size="sm"
        icon={RotateCcw}
        onPress={onRetry}
      />
    </View>
  );
}

export interface PermissionDeniedStateProps {
  onOpenSettings(): void;
  onRetry(): void;
}

export function PermissionDeniedState({
  onOpenSettings,
  onRetry,
}: PermissionDeniedStateProps) {
  return (
    <View style={styles.stateCard}>
      <View style={styles.iconCircle}>
        <MapPinOff size={26} color={rooms.explore.stamp} />
      </View>
      <Text style={styles.stateTitle}>Location access is needed</Text>
      <Text style={styles.stateBody}>
        WalkAround uses your foreground location to check local weather and recommend nearby
        activities. Please grant location access in your settings.
      </Text>
      <View style={styles.buttonRow}>
        <Button
          label="Open settings"
          accessibilityLabel="Open device settings"
          size="sm"
          icon={Settings}
          onPress={onOpenSettings}
        />
        <Button
          label="Retry"
          accessibilityLabel="Retry location permission"
          kind="white"
          size="sm"
          icon={RotateCcw}
          onPress={onRetry}
        />
      </View>
    </View>
  );
}

export interface LocationUnavailableStateProps {
  onRetry(): void;
}

export function LocationUnavailableState({
  onRetry,
}: LocationUnavailableStateProps) {
  return (
    <View style={styles.stateCard}>
      <View style={styles.iconCircle}>
        <MapPinOff size={26} color={rooms.explore.stamp} />
      </View>
      <Text style={styles.stateTitle}>Location is currently unavailable</Text>
      <Text style={styles.stateBody}>
        We could not determine your current position in time. Check that location services are
        enabled and try again.
      </Text>
      <Button
        label="Retry location"
        accessibilityLabel="Retry finding location"
        size="sm"
        icon={RotateCcw}
        onPress={onRetry}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: radii.input,
    borderCurve: 'continuous',
    backgroundColor: colors.warnBg,
  },
  offlineBannerText: {
    flex: 1,
    color: colors.warnInk,
    fontSize: 13.5,
    fontWeight: '700',
  },
  skeletonList: {
    gap: 16,
  },
  skeletonCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderCurve: 'continuous',
    padding: 20,
    gap: 12,
    boxShadow: shadows.s1,
  },
  skeletonBadgeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  skeletonChip: {
    width: 90,
    height: 22,
    borderRadius: radii.pill,
    backgroundColor: colors.tint1,
  },
  skeletonChipSmall: {
    width: 64,
    height: 22,
    borderRadius: radii.pill,
    backgroundColor: colors.surface2,
  },
  skeletonTitle: {
    width: '65%',
    height: 22,
    borderRadius: 8,
    backgroundColor: colors.surface2,
  },
  skeletonBody: {
    width: '90%',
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
  buttonRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
    marginTop: 4,
  },
});
