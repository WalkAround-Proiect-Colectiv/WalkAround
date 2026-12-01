import { useEffect, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { environment } from '../config/environment';
import { authenticatedFetch } from '../login/api/session';

const OSM_POI_ID = /^osm:[nwr]\/[1-9][0-9]{0,18}$/;

export type PoiDetailsData = {
  openingHours: string | null;
  description: string | null;
  descriptionSource: string | null;
  descriptionUrl: string | null;
};

const text = (value: unknown) => typeof value === 'string' && value.trim() ? value.trim() : null;

export async function fetchPoiDetails(poiId: string, signal?: AbortSignal): Promise<PoiDetailsData | null> {
  if (!OSM_POI_ID.test(poiId)) return null;
  const params = new URLSearchParams({ id: poiId });
  const response = await authenticatedFetch(`${environment.apiBaseUrl}/api/places/details?${params.toString()}`, { signal });
  if (!response.ok) return null;
  const result = await response.json() as Record<string, unknown>;
  const descriptionUrl = text(result.descriptionUrl);
  return {
    openingHours: text(result.openingHours),
    description: text(result.description),
    descriptionSource: text(result.descriptionSource),
    descriptionUrl: descriptionUrl?.startsWith('https://') ? descriptionUrl : null,
  };
}

/** Shows the description and opening hours of an OpenStreetMap POI; renders nothing when neither is known. */
export default function PoiDetails({ poiId }: { poiId: string }) {
  const [details, setDetails] = useState<PoiDetailsData | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setDetails(null);
    fetchPoiDetails(poiId, controller.signal)
      .then(value => { if (!controller.signal.aborted) setDetails(value); })
      .catch(() => { /* details are optional; hide them on any failure */ });
    return () => controller.abort();
  }, [poiId]);

  if (!details?.description && !details?.openingHours) return null;
  const { description, descriptionSource, descriptionUrl, openingHours } = details;
  return <View>
    {!!description && <View style={styles.section}>
      <Text style={styles.description}>{description}</Text>
      {!!descriptionSource && <Text
        style={[styles.source, descriptionUrl ? styles.link : null]}
        accessibilityRole={descriptionUrl ? 'link' : undefined}
        onPress={descriptionUrl ? () => { void Linking.openURL(descriptionUrl); } : undefined}
      >Source: {descriptionSource}</Text>}
    </View>}
    {!!openingHours && <View style={styles.section}>
      <Text style={styles.label}>Opening hours</Text>
      {openingHours.split(';').map(part => part.trim()).filter(Boolean).map((part, index) =>
        <Text key={index} style={styles.line}>{part}</Text>)}
    </View>}
  </View>;
}

const styles = StyleSheet.create({
  section: { marginTop: 6, marginBottom: 4 },
  description: { color: '#1f2933', fontSize: 13, lineHeight: 19 },
  source: { color: '#626b78', fontSize: 11, marginTop: 2 },
  link: { textDecorationLine: 'underline' },
  label: { color: '#1f2933', fontSize: 13, fontWeight: '600', marginBottom: 2 },
  line: { color: '#626b78', fontSize: 12, lineHeight: 18 },
});
