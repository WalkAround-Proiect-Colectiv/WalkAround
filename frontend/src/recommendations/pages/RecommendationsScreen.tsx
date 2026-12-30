import { Pressable, StyleSheet, View } from 'react-native';
import { ArrowLeft, LocateFixed } from 'lucide-react-native';
import {
  useRecommendationsScreen,
  RADIUS_OPTIONS,
} from '../../hooks/useRecommendationsScreen';
import WeatherSummaryBanner from '../components/WeatherSummaryBanner';
import RecommendationList from '../components/RecommendationList';
import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  LocationUnavailableState,
  OfflineBanner,
  PermissionDeniedState,
} from '../components/RecommendationStates';
import RoomPage from '../../theme/RoomPage';
import { Text } from '../../theme/typography';
import { colors, MIN_TOUCH, radii, shadows } from '../../theme/tokens';

export type RecommendationsScreenViewModel = ReturnType<typeof useRecommendationsScreen>;

export interface RecommendationsScreenProps {
  viewModel?: RecommendationsScreenViewModel;
}

function formatRadiusLabel(radiusMeters: number): string {
  if (radiusMeters < 1000) {
    return `${radiusMeters} m`;
  }
  const km = radiusMeters / 1000;
  return `${Number.isInteger(km) ? km : km.toFixed(1)} km`;
}

export function RecommendationsView({ vm }: { vm: RecommendationsScreenViewModel }) {
  const radiusOptions = vm.radiusOptions ?? RADIUS_OPTIONS;

  const weatherBanner = vm.data ? (
    <WeatherSummaryBanner
      weatherBucket={vm.data.weatherBucket}
      temperatureC={vm.data.temperatureC}
      weatherSummary={vm.data.weatherSummary}
      degraded={vm.data.degraded}
      isStale={vm.isStale}
    />
  ) : null;

  return (
    <RoomPage
      room="explore"
      title="Weather activities"
      subtitle={`${vm.locationLabel} · ${formatRadiusLabel(vm.radiusMeters)} radius`}
      right={
        <View style={styles.headerActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to map"
            onPress={vm.navigateBackToMap}
            style={styles.iconButton}
          >
            <ArrowLeft size={20} color={colors.ink} strokeWidth={2.2} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Use current location"
            onPress={vm.refreshLocation}
            style={styles.iconButton}
          >
            <LocateFixed size={20} color={colors.primary} strokeWidth={2.2} />
          </Pressable>
        </View>
      }
    >
      <View style={styles.radiusRow}>
        {radiusOptions.map((option: (typeof RADIUS_OPTIONS)[number]) => {
          const selected = option === vm.radiusMeters;
          return (
            <Pressable
              key={option}
              accessibilityRole="button"
              accessibilityLabel={`Radius ${option} meters`}
              accessibilityState={{ selected }}
              onPress={() => vm.setRadiusMeters(option)}
              style={[styles.radiusChip, selected && styles.radiusChipSelected]}
            >
              <Text style={[styles.radiusChipText, selected && styles.radiusChipTextSelected]}>
                {formatRadiusLabel(option)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {vm.isOffline && <OfflineBanner />}

      <View style={styles.body}>
        {vm.locationStatus === 'loading' && <LoadingSkeleton />}

        {vm.locationStatus === 'denied' && (
          <PermissionDeniedState
            onOpenSettings={vm.openSettings}
            onRetry={vm.refreshLocation}
          />
        )}

        {vm.locationStatus === 'unavailable' && (
          <LocationUnavailableState
            onRetry={vm.refreshLocation}
          />
        )}

        {vm.locationStatus === 'granted' && (
          <>
            {vm.fetchStatus === 'loading' && <LoadingSkeleton />}

            {vm.fetchStatus === 'error' && (
              <View style={styles.stateContainer}>
                {weatherBanner}
                <ErrorState
                  message={vm.error ?? 'Could not load activity recommendations.'}
                  onRetry={vm.refetch}
                />
              </View>
            )}

            {vm.fetchStatus === 'success' && vm.data && (
              <>
                {vm.data.recommendations.length === 0 ? (
                  <View style={styles.stateContainer}>
                    {weatherBanner}
                    <EmptyState
                      radiusMeters={vm.radiusMeters}
                      canExpandRadius={vm.canExpandRadius}
                      onExpandRadius={vm.expandRadius}
                      onRetry={vm.refetch}
                    />
                  </View>
                ) : (
                  <RecommendationList
                    items={vm.data.recommendations}
                    refreshing={vm.isRefreshing}
                    onRefresh={vm.refetch}
                    header={weatherBanner}
                  />
                )}
              </>
            )}
          </>
        )}
      </View>
    </RoomPage>
  );
}

export default function RecommendationsScreen({ viewModel }: RecommendationsScreenProps = {}) {
  const defaultVm = useRecommendationsScreen();
  return <RecommendationsView vm={viewModel ?? defaultVm} />;
}

const styles = StyleSheet.create({
  headerActions: {
    flexDirection: 'row',
    gap: 10,
  },
  iconButton: {
    width: MIN_TOUCH,
    height: MIN_TOUCH,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: shadows.s1,
  },
  radiusRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
  },
  radiusChip: {
    minHeight: MIN_TOUCH,
    justifyContent: 'center',
    paddingHorizontal: 18,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    boxShadow: shadows.s1,
  },
  radiusChipSelected: {
    backgroundColor: colors.ink,
  },
  radiusChipText: {
    color: colors.ink,
    fontSize: 14.5,
    fontWeight: '700',
  },
  radiusChipTextSelected: {
    color: colors.white,
  },
  body: {
    gap: 16,
  },
  stateContainer: {
    gap: 16,
  },
});
