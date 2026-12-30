import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Redirect } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { useEventDetailsScreen } from '../../hooks/useEventDetailsScreen';
import AttributionFooter from '../components/details/AttributionFooter';
import EnrichmentNotice from '../components/details/EnrichmentNotice';
import EventDescription from '../components/details/EventDescription';
import {
  ErrorState,
  IncompleteLinkState,
  LoadingSkeleton,
  NotFoundState,
} from '../components/details/EventDetailsStates';
import EventHero from '../components/details/EventHero';
import EventMeta from '../components/details/EventMeta';
import InterestSection from '../components/details/InterestSection';
import TicketLinks from '../components/details/TicketLinks';
import VenueCard from '../components/details/VenueCard';
import RoomPage from '../../theme/RoomPage';
import { Text } from '../../theme/typography';
import { Button, useShell } from '../../theme/ui';
import { colors, radii } from '../../theme/tokens';

export type EventDetailsScreenViewModel = ReturnType<typeof useEventDetailsScreen>;

export function EventDetailsView({ vm }: { vm: EventDetailsScreenViewModel }) {
  const { desktop } = useShell();
  const event = vm.event;

  return (
    <RoomPage
      room="explore"
      title="Event"
      subtitle="Details, tickets and reminders"
      right={<Button label="Back" kind="white" size="sm" icon={ArrowLeft} onPress={vm.navigateBack} />}
    >
      {vm.status === 'incomplete-link' && <IncompleteLinkState onBack={vm.navigateBack} />}

      {vm.status === 'loading' && <LoadingSkeleton />}

      {vm.status === 'not-found' && <NotFoundState onBack={vm.navigateBack} />}

      {vm.status === 'error' && (
        <ErrorState
          message={vm.error || 'Could not load event details. Please try again.'}
          onRetry={vm.reload}
        />
      )}

      {vm.status === 'ready' && event && (
        <View style={styles.content}>
          <EnrichmentNotice enrichment={vm.enrichment} />

          <View style={[styles.columns, desktop && styles.columnsDesktop]}>
            <View style={[styles.column, desktop && styles.columnDesktop]}>
              <EventHero
                title={event.title}
                imageUrl={event.imageUrl}
                past={event.past}
              />

              <EventMeta
                startsAt={event.startsAt}
                allDay={event.allDay}
                whenText={event.whenText}
                venueName={event.venue?.name ?? null}
                address={event.address}
              />

              <EventDescription
                description={event.description}
                expanded={vm.descriptionExpanded}
                onToggleExpanded={vm.toggleDescriptionExpanded}
              />
            </View>

            <View style={[styles.column, desktop && styles.columnDesktop]}>
              <VenueCard
                venue={event.venue}
                onOpenLink={url => void vm.openLink(url)}
              />

              <TicketLinks
                ticketGroups={vm.ticketGroups}
                eventUrl={event.eventUrl}
                venueUrl={event.venue?.url ?? null}
                onOpenLink={url => void vm.openLink(url)}
              />

              {vm.actionError && (
                <Text accessibilityRole="alert" style={styles.inlineError}>
                  {vm.actionError}
                </Text>
              )}

              <InterestSection
                past={event.past}
                interest={vm.interest}
                saving={vm.saving}
                onToggleInterest={vm.toggleInterest}
                onSetReminder={vm.setReminder}
              />
            </View>
          </View>

          <AttributionFooter attribution={vm.attribution} />
        </View>
      )}
    </RoomPage>
  );
}

/**
 * Details for one event: `/events/details?localityKey=...&eventKey=...`.
 * Also the screen to open from an event on the map.
 */
export default function EventDetailsScreen() {
  const vm = useEventDetailsScreen();

  if (!vm.ready) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  if (!vm.session) {
    return <Redirect href="/login" />;
  }

  return <EventDetailsView vm={vm} />;
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: colors.bg },
  content: { gap: 16 },
  columns: { gap: 16 },
  columnsDesktop: { flexDirection: 'row', alignItems: 'flex-start', gap: 24 },
  column: { gap: 16 },
  columnDesktop: { flex: 1 },
  inlineError: {
    color: colors.danger,
    backgroundColor: colors.dangerBg,
    padding: 14,
    borderRadius: radii.input,
    borderCurve: 'continuous',
    fontSize: 14,
    fontWeight: '600',
  },
});
