import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { clockTime, journeySummary, legColor, legText, minutes, operators, TRANSIT_MODES } from '../journeys';
import type { TransitRoutesState } from '../useTransitRoutes';

type Props = {
  transit: TransitRoutesState;
  signedIn: boolean;
  hasStops: boolean;
  maxHeight: number;
  onSignIn(): void;
  onWalk(): void;
};

const open = (url: string) => { void Linking.openURL(url).catch(() => {}); };

function Link({ label, url }: { label: string; url: string }) {
  return <Text accessibilityRole="link" style={styles.link} onPress={() => open(url)}>{label}</Text>;
}

export default function TransitPanel({ transit, signedIn, hasStops, maxHeight, onSignIn, onWalk }: Props) {
  if (!signedIn) {
    return (
      <Pressable accessibilityRole="button" onPress={onSignIn} style={styles.search}>
        <Text style={styles.searchText}>Sign in to use public transport</Text>
      </Pressable>
    );
  }

  const { routes, selected, modes } = transit;
  return (
    <ScrollView style={{ maxHeight }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.chips}>
        {TRANSIT_MODES.map(({ mode, label }) => {
          const active = modes.includes(mode);
          return (
            <Pressable key={mode} accessibilityRole="checkbox" aria-checked={active} accessibilityLabel={label}
                       onPress={() => transit.toggleMode(mode)} style={[styles.chip, active && styles.chipActive]}>
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
      {modes.length === 0 && <Text style={styles.note}>Choose at least one vehicle.</Text>}
      {hasStops && <Text style={styles.note}>Public transport goes straight to the destination; your stops are used only when walking.</Text>}

      <Pressable accessibilityRole="button" aria-disabled={!transit.canSearch || transit.loading}
                 disabled={!transit.canSearch || transit.loading} onPress={() => { void transit.search(); }}
                 style={[styles.search, (!transit.canSearch || transit.loading) && styles.disabled]}>
        {transit.loading ? <ActivityIndicator color="#ffffff" accessibilityLabel="Finding routes" />
          : <Text style={styles.searchText}>Find routes</Text>}
      </Pressable>

      {transit.error && <Text accessibilityRole="alert" style={styles.error}>{transit.error}</Text>}
      {routes && routes.journeys.length === 0 && (
        <View accessibilityRole="alert" style={styles.empty}>
          <Text style={styles.note}>No public transport was found with the chosen vehicles.</Text>
          <Pressable accessibilityRole="button" onPress={onWalk}><Text style={styles.link}>Walk instead</Text></Pressable>
        </View>
      )}
      {routes?.holidayWarning && (
        <Text accessibilityRole="alert" style={styles.warning}>Public holiday: the timetable may differ. Check with the operator.</Text>
      )}
      {transit.dangerWarning && (
        <Text accessibilityRole="alert" style={styles.warning}>A walking part passes through a reported dangerous zone. Public transport routes do not avoid them.</Text>
      )}

      {routes?.journeys.map((journey, index) => {
        const active = index === selected;
        return (
          <Pressable key={`${journey.departure}-${index}`} accessibilityRole="radio" aria-checked={active}
                     onPress={() => transit.select(index)} style={[styles.journey, active && styles.journeyActive]}>
            <View style={styles.row}>
              <Text style={styles.time}>{clockTime(journey.departure)} – {clockTime(journey.arrival)}</Text>
              <Text style={styles.duration}>{minutes(journey.durationSeconds)}</Text>
            </View>
            <Text style={styles.note}>
              {journeySummary(journey)} · {journey.transfers === 0 ? 'no changes' : `${journey.transfers} ${journey.transfers === 1 ? 'change' : 'changes'}`}
            </Text>
            {active && journey.legs.map((leg, legIndex) => (
              <View key={legIndex} style={styles.leg}>
                <View style={[styles.legDot, { backgroundColor: legColor(leg) }]} />
                <Text style={styles.legText}>{legText(leg)}{leg.realTime ? ' · live' : ''}</Text>
              </View>
            ))}
            {active && (
              <Text style={styles.small}>
                {journey.legs.some(leg => leg.realTime) ? 'Times marked live include delays; the rest are scheduled.' : 'Scheduled times, delays not included.'}
                {operators(journey).map(({ name, url }) => (
                  <Text key={name}> · {url ? <Link label={name} url={url} /> : name}</Text>
                ))}
              </Text>
            )}
          </Pressable>
        );
      })}

      <Text style={styles.small}>
        Routes by <Link label="Transitous and its sources" url="https://transitous.org/sources/" />, map data © <Link label="OpenStreetMap" url="https://www.openstreetmap.org/copyright" />
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1, borderColor: '#c9d2dd', backgroundColor: '#ffffff' },
  chipActive: { borderColor: '#0065EB', backgroundColor: '#e6f0fe' },
  chipText: { fontSize: 13, fontWeight: '600', color: '#626b78' },
  chipTextActive: { color: '#0050bb' },
  search: { minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 20, backgroundColor: '#0065EB', paddingHorizontal: 16 },
  disabled: { opacity: 0.5 },
  searchText: { color: '#ffffff', fontSize: 14, fontWeight: '700' },
  note: { fontSize: 13, color: '#4d5765' },
  error: { fontSize: 13, color: '#a60000', backgroundColor: '#ffe5e5', borderRadius: 10, padding: 10 },
  warning: { fontSize: 13, color: '#7a4b00', backgroundColor: '#fff3d6', borderRadius: 10, padding: 10 },
  empty: { gap: 4 },
  journey: { borderWidth: 1, borderColor: '#dce2e9', borderRadius: 12, padding: 10, gap: 4 },
  journeyActive: { borderColor: '#0065EB', backgroundColor: '#f6faff' },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  time: { fontSize: 15, fontWeight: '700', color: '#263241' },
  duration: { fontSize: 14, fontWeight: '600', color: '#263241' },
  leg: { flexDirection: 'row', gap: 8, marginTop: 2 },
  legDot: { width: 10, height: 10, borderRadius: 5, marginTop: 4 },
  legText: { flex: 1, fontSize: 13, color: '#363d47' },
  small: { fontSize: 11, color: '#626b78' },
  link: { color: '#0065EB', textDecorationLine: 'underline' },
});
