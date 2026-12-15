import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { VisitedCity } from './api';
import { JournalPage } from './ui';
import AtlasCanvas from './AtlasCanvas';
import { useVisitedCities } from './useVisitedCities';
import JournalCityCard from './JournalCityCard';

export default function VisitedMapScreen() {
  const { places, loading, error, retry } = useVisitedCities();
  const [selected, setSelected] = useState<VisitedCity | null>(null);
  return <JournalPage title="Your visited cities" root>
    <View style={styles.fill}>
      <AtlasCanvas places={places} onSelect={setSelected} />
      {loading && <View style={styles.notice}><ActivityIndicator /><Text>Loading visited cities…</Text></View>}
      {!!error && <Pressable style={styles.notice} onPress={retry}><Text>{error} Tap to retry.</Text></Pressable>}
      {!loading && !error && !places.length && <View style={styles.notice}><Text>No visited cities yet.</Text></View>}
      {selected && <JournalCityCard place={selected} onClose={() => setSelected(null)} />}
    </View>
  </JournalPage>;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  notice: { position: 'absolute', top: 16, alignSelf: 'center', backgroundColor: '#fff', padding: 14,
    borderRadius: 16, flexDirection: 'row', gap: 8 },
});
