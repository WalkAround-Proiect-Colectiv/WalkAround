import { useMemo } from 'react';
import { Image, Pressable, StyleSheet, Text } from 'react-native';
import { Camera, Map, Marker } from '@maplibre/maplibre-react-native';
import { atlasStyle, EUROPE_CENTER } from './visitedMap';
import { isSafeImageUrl, type VisitedCity } from './api';

export default function AtlasCanvas({ places, onSelect }: { places: VisitedCity[]; onSelect(place: VisitedCity): void }) {
  const style = useMemo(() => atlasStyle(places), [places]);
  return <Map style={{ flex: 1 }} mapStyle={style as any} logo={false} attribution>
    <Camera initialViewState={{ center: EUROPE_CENTER, zoom: 3.5 }} minZoom={2.5} maxZoom={9} />
    {places.filter(place => Number.isFinite(place.latitude) && Number.isFinite(place.longitude)).map(place =>
      <Marker key={`${place.tripId}:${place.dayId ?? 'trip'}`} id={`${place.tripId}:${place.dayId ?? 'trip'}`} lngLat={[place.longitude!, place.latitude!]} anchor="bottom">
        <Pressable accessibilityRole="button" accessibilityLabel={`Open ${place.city} journal trip`} onPress={() => onSelect(place)} style={styles.pin}>
          {isSafeImageUrl(place.thumbnailUrl) ? <Image source={{ uri: place.thumbnailUrl }} style={styles.photo} /> : <Text style={styles.star}>✦</Text>}
        </Pressable>
      </Marker>)}
  </Map>;
}
const styles = StyleSheet.create({ pin: { width: 42, height: 42, borderRadius: 21, borderWidth: 3, borderColor: '#fff', backgroundColor: '#167b68', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  photo: { width: 38, height: 38 }, star: { color: '#fff', fontSize: 24 } });
