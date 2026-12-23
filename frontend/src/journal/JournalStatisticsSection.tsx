import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Bookmark, Globe, MapPin, RefreshCw, type LucideIcon } from 'lucide-react-native';
import { journalApi } from './client';
import { journalError, type JournalStatistics } from './api';
import { Command, styles } from './ui';

export default function JournalStatisticsSection() {
  const [statistics, setStatistics] = useState<JournalStatistics | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useFocusEffect(useCallback(() => {
    let active = true;
    setStatistics(null);
    setError(null);
    journalApi.statistics().then(value => {
      if (active) setStatistics(value);
    }).catch(failure => {
      if (active) setError(journalError(failure));
    });
    return () => { active = false; };
  }, [attempt]));

  return <View style={local.section}>
    <Text accessibilityRole="header" style={styles.heading}>Your travel statistics</Text>
    <Text style={styles.muted}>Unique cities and countries from your journal, matching your visited map. Wish list cities are counted separately.</Text>
    {error ? <View style={styles.field}>
      <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
      <Command label="Retry statistics" icon={RefreshCw} onPress={() => setAttempt(value => value + 1)} />
    </View> : statistics ? <View style={local.cards}>
      <Statistic label="Countries visited" value={statistics.countriesVisited} icon={Globe} />
      <Statistic label="Cities visited" value={statistics.citiesVisited} icon={MapPin} />
      <Statistic label="Wish list cities" value={statistics.targetCities} icon={Bookmark} />
    </View> : <ActivityIndicator color="#0065EB" accessibilityLabel="Loading travel statistics" />}
  </View>;
}

function Statistic({ label, value, icon: Icon }: { label: string; value: number; icon: LucideIcon }) {
  return <View accessible accessibilityLabel={`${label}: ${value}`} style={local.card}>
    <Icon size={22} color="#0065EB" />
    <Text style={local.value}>{value.toLocaleString()}</Text>
    <Text style={local.label}>{label}</Text>
  </View>;
}

const local = StyleSheet.create({
  section: { gap: 12 },
  cards: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card: { flexGrow: 1, flexBasis: 180, minWidth: 0, padding: 18, gap: 8,
    borderRadius: 24, borderWidth: 1, borderColor: '#e1e7eb', backgroundColor: '#fff' },
  value: { color: '#0065EB', fontSize: 32, fontWeight: '700' },
  label: { color: '#354257', fontSize: 14, lineHeight: 20 },
});
