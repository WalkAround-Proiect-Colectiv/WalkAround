import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { View } from 'react-native';
import { Map, Marker, setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { atlasStyle, EUROPE_CENTER } from './visitedMap';
import { isSafeImageUrl, type VisitedCity, type WishListCity } from './api';

export default function AtlasCanvas({ places, onSelect, wishCities = [], onWishSelect, onReferenceSelect, selectedWishCityId = null, mode = 'visited' }: {
  places: VisitedCity[]; onSelect(place: VisitedCity): void; wishCities?: WishListCity[];
  onWishSelect?(place: WishListCity): void; onReferenceSelect?(city: string): void;
  selectedWishCityId?: string | null; mode?: 'visited' | 'wish';
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<Map | null>(null);
  const markers = useRef<Marker[]>([]);
  const [ready, setReady] = useState(false);
  const referenceSelected = useEffectEvent((city: string) => onReferenceSelect?.(city));
  useEffect(() => {
    if (!container.current) return;
    setWorkerUrl('/maplibre/maplibre-gl-worker.mjs');
    const instance = new Map({ container: container.current, style: atlasStyle([]) as any,
      center: EUROPE_CENTER, zoom: 3.5, minZoom: 2.5, maxZoom: 9, attributionControl: {} });
    map.current = instance;
    instance.on('load', () => setReady(true));
    instance.on('click', 'city-points', event => {
      const city = event.features?.[0]?.properties?.name;
      if (typeof city === 'string') referenceSelected(city);
    });
    return () => { markers.current.forEach(marker => marker.remove()); instance.remove(); map.current = null; };
  }, []);
  useEffect(() => {
    const instance = map.current;
    if (!instance || !ready) return;
    const update = () => {
      const source = instance.getSource('countries') as { setData(data: any): void } | undefined;
      source?.setData(atlasStyle(mode === 'visited' ? places : []).sources.countries.data);
      markers.current.forEach(marker => marker.remove());
      if (mode === 'wish') {
        markers.current = wishCities.map(place => {
          const selected = place.id === selectedWishCityId;
          const button = document.createElement('button');
          button.type = 'button'; button.title = `${place.city} wish list city`;
          button.setAttribute('aria-label', button.title);
          button.style.cssText = `width:${selected ? 44 : 38}px;height:${selected ? 44 : 38}px;border-radius:50%;border:${selected ? 4 : 3}px solid ${selected ? '#ffc857' : 'white'};background:${selected ? '#56339a' : '#7650c4'};color:white;font-size:24px;line-height:1;box-shadow:${selected ? '0 0 0 4px white,0 3px 12px #2348' : '0 2px 9px #2348'};cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0`;
          button.textContent = '✦';
          button.onclick = () => onWishSelect?.(place);
          return new Marker({ element: button, anchor: 'bottom' }).setLngLat([place.longitude, place.latitude]).addTo(instance);
        });
        return;
      }
      markers.current = places.filter(place => Number.isFinite(place.latitude) && Number.isFinite(place.longitude))
        .map(place => {
          const button = document.createElement('button');
          button.type = 'button'; button.title = `Open ${place.city} journal trip`;
          button.setAttribute('aria-label', button.title);
          button.style.cssText = 'width:42px;height:42px;border-radius:50%;border:3px solid white;background:#167b68;box-shadow:0 2px 9px #2348;cursor:pointer;overflow:hidden;padding:0';
          if (isSafeImageUrl(place.thumbnailUrl)) {
            const photo = document.createElement('img'); photo.src = place.thumbnailUrl;
            photo.alt = ''; photo.style.cssText = 'width:100%;height:100%;object-fit:cover'; button.append(photo);
          } else button.textContent = '✦';
          button.onclick = () => onSelect(place);
          return new Marker({ element: button, anchor: 'bottom' }).setLngLat([place.longitude!, place.latitude!]).addTo(instance);
        });
    };
    update();
    return () => { markers.current.forEach(marker => marker.remove()); markers.current = []; };
  }, [places, onSelect, wishCities, onWishSelect, selectedWishCityId, mode, ready]);
  return <View style={{ flex: 1 }}><div ref={container} style={{ width: '100%', height: '100%' }} /></View>;
}
