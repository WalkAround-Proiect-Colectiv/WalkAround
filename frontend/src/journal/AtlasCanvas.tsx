import { useMemo } from 'react';
import { Image, Pressable, StyleSheet, Text } from 'react-native';
import { Camera, GeoJSONSource, Layer, Map, Marker } from '@maplibre/maplibre-react-native';
import { atlasStyle, EUROPE_CENTER } from './visitedMap';
import { cityPoints } from './cityPoints';
import { isSafeImageUrl, type VisitedCity, type WishListCity } from './api';

export default function AtlasCanvas({ places, onSelect, wishCities = [], onWishSelect, onReferenceSelect, selectedWishCityId = null, mode = 'visited' }: {
  places: VisitedCity[]; onSelect(place: VisitedCity): void; wishCities?: WishListCity[];
  onWishSelect?(place: WishListCity): void; onReferenceSelect?(city: string): void;
  selectedWishCityId?: string | null; mode?: 'visited' | 'wish';
}) {
  const style = useMemo(() => atlasStyle(mode === 'visited' ? places : []), [places, mode]);
  return <Map style={{ flex: 1 }} mapStyle={style as any} logo={false} attribution>
    <Camera initialViewState={{ center: EUROPE_CENTER, zoom: 3.5 }} minZoom={2.5} maxZoom={9} />
    <GeoJSONSource id="reference-city-taps" data={cityPoints as any}
      onPress={event => {
        const city = event.nativeEvent.features?.[0]?.properties?.name;
        if (typeof city === 'string') onReferenceSelect?.(city);
      }}>
      <Layer id="reference-city-hit" type="circle" minzoom={4}
        style={{ circleRadius: 9, circleColor: '#365f77', circleOpacity: 0.01 }} />
    </GeoJSONSource>
    {mode === 'wish' && wishCities.map(place =>
      <Marker key={place.id} id={`wish-${place.id}`} lngLat={[place.longitude, place.latitude]} anchor="bottom">
        <Pressable accessibilityRole="button" accessibilityLabel={`${place.city} wish list city`}
          accessibilityState={{ selected: place.id === selectedWishCityId }} onPress={() => onWishSelect?.(place)}
          style={[styles.wishPin, place.id === selectedWishCityId && styles.selectedWishPin]}>
          <Text style={styles.star}>✦</Text>
        </Pressable>
      </Marker>)}
    {mode === 'visited' && places.filter(place => Number.isFinite(place.latitude) && Number.isFinite(place.longitude)).map(place =>
      <Marker key={`${place.tripId}:${place.dayId ?? 'trip'}`} id={`${place.tripId}:${place.dayId ?? 'trip'}`} lngLat={[place.longitude!, place.latitude!]} anchor="bottom">
        <Pressable accessibilityRole="button" accessibilityLabel={`Open ${place.city} journal trip`} onPress={() => onSelect(place)} style={styles.pin}>
          {isSafeImageUrl(place.thumbnailUrl) ? <Image source={{ uri: place.thumbnailUrl }} style={styles.photo} /> : <Text style={styles.star}>✦</Text>}
        </Pressable>
      </Marker>)}
  </Map>;
}
const styles = StyleSheet.create({ pin: { width: 42, height: 42, borderRadius: 21, borderWidth: 3, borderColor: '#fff', backgroundColor: '#167b68', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  wishPin: { width: 38, height: 38, borderRadius: 19, borderWidth: 3, borderColor: '#fff', backgroundColor: '#7650c4', alignItems: 'center', justifyContent: 'center' },
  selectedWishPin: { width: 44, height: 44, borderRadius: 22, borderWidth: 4, borderColor: '#ffc857', backgroundColor: '#56339a', elevation: 8 },
  photo: { width: 38, height: 38 }, star: { color: '#fff', fontSize: 24 } });
