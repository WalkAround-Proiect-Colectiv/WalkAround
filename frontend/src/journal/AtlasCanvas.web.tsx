import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { Map, Marker, setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { atlasStyle, EUROPE_CENTER } from './visitedMap';
import { isSafeImageUrl, type VisitedCity } from './api';

export default function AtlasCanvas({ places, onSelect }: { places: VisitedCity[]; onSelect(place: VisitedCity): void }) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<Map | null>(null);
  const markers = useRef<Marker[]>([]);
  useEffect(() => {
    if (!container.current) return;
    setWorkerUrl('/maplibre/maplibre-gl-worker.mjs');
    const instance = new Map({ container: container.current, style: atlasStyle([]) as any,
      center: EUROPE_CENTER, zoom: 3.5, minZoom: 2.5, maxZoom: 9, attributionControl: {} });
    map.current = instance;
    return () => { markers.current.forEach(marker => marker.remove()); instance.remove(); map.current = null; };
  }, []);
  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    const update = () => {
      const source = instance.getSource('countries') as { setData(data: any): void } | undefined;
      source?.setData(atlasStyle(places).sources.countries.data);
      markers.current.forEach(marker => marker.remove());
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
    if (instance.isStyleLoaded()) update(); else instance.once('load', update);
    return () => { instance.off('load', update); markers.current.forEach(marker => marker.remove()); markers.current = []; };
  }, [places, onSelect]);
  return <View style={{ flex: 1 }}><div ref={container} style={{ width: '100%', height: '100%' }} /></View>;
}
