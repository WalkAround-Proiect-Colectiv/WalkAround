import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { X } from 'lucide-react-native';
import type { VisitedCity } from './api';

export default function JournalCityCard({ place, onClose, bottomOffset = 24 }: {
  place: VisitedCity; onClose(): void; bottomOffset?: number;
}) {
  const router = useRouter();
  return <View style={[styles.card, { bottom: bottomOffset }]} accessibilityLabel={`${place.city} journal trip`}>
    <View style={styles.row}>
      <Text style={styles.city}>{place.city}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Close journal city" onPress={onClose} style={styles.close}>
        <X size={20} color="#425669" />
      </Pressable>
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel={`Open ${place.city} journal trip`}
      onPress={() => router.push({ pathname: '/journal/[id]', params: { id: place.tripId } })} style={styles.link}>
      <Text style={styles.linkText}>Open journal trip →</Text>
    </Pressable>
  </View>;
}

const styles = StyleSheet.create({
  card: { position: 'absolute', alignSelf: 'center', backgroundColor: '#fff', padding: 16,
    borderRadius: 18, minWidth: 220, maxWidth: '90%', elevation: 5, shadowColor: '#123', shadowOpacity: 0.18,
    shadowRadius: 10, shadowOffset: { width: 0, height: 3 } },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 20 },
  city: { fontSize: 18, fontWeight: '700', color: '#17374c', flexShrink: 1 },
  close: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  link: { minHeight: 44, justifyContent: 'center' }, linkText: { color: '#0065eb', fontWeight: '600' },
});
