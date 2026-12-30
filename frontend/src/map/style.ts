import type { LayerSpecification, StyleSpecification } from 'maplibre-gl';

// Defaults suit prototyping. Production deployments should point these at a licensed imagery provider.
export const SATELLITE_TILES_URL = process.env.EXPO_PUBLIC_SATELLITE_TILES_URL
  || 'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
export const SATELLITE_ATTRIBUTION = process.env.EXPO_PUBLIC_SATELLITE_ATTRIBUTION || 'Imagery © Esri, Maxar, Earthstar Geographics';
export const SATELLITE_MAX_ZOOM = 19;
export const TERRAIN_TILES_URL = process.env.EXPO_PUBLIC_TERRAIN_TILES_URL
  || 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
export const TERRAIN_ATTRIBUTION = 'Elevation © Mapzen, AWS Terrain Tiles';

export type Basemap = 'walkaround' | 'roads' | 'satellite' | 'terrain';

export const BASEMAPS: { id: Basemap; label: string; hint: string }[] = [
  { id: 'walkaround', label: 'WalkAround', hint: 'Warm, calm colours' },
  { id: 'roads', label: 'Roads', hint: 'Classic street map' },
  { id: 'satellite', label: 'Satellite', hint: 'Aerial imagery with labels' },
  { id: 'terrain', label: 'Terrain', hint: 'Relief and elevation' },
];

export const DEFAULT_BASEMAP: Basemap = 'walkaround';
export const TERRAIN_SOURCE_ID = 'terrain-dem';
const SHADE_SOURCE_ID = 'terrain-shade-dem';
export const TERRAIN_EXAGGERATION = 1.35;
export const SATELLITE_SOURCE_ID = 'satellite-imagery';

export function resolveStyleResources(input: StyleSpecification, styleUrl: string): StyleSpecification {
  const style = structuredClone(input);
  const absolute = (value: string) => new URL(value, styleUrl).href.replace(/%7B/gi, '{').replace(/%7D/gi, '}');
  for (const source of Object.values(style.sources)) {
    if ('url' in source && source.url) source.url = absolute(source.url);
    if ('tiles' in source && source.tiles) source.tiles = source.tiles.map(absolute);
  }
  if (style.glyphs) style.glyphs = absolute(style.glyphs);
  if (typeof style.sprite === 'string') style.sprite = absolute(style.sprite);
  else if (style.sprite) style.sprite = style.sprite.map(sprite => ({ ...sprite, url: absolute(sprite.url) }));
  return style;
}

type Paint = Record<string, unknown>;
const repaint = (layer: LayerSpecification, paint: Paint) => { layer.paint = { ...(layer.paint as Paint | undefined), ...paint } as never; };
const isRoadLine = (layer: LayerSpecification) => layer.type === 'line' && /^(road|bridge|tunnel)_/.test(layer.id);

// WalkAround basemap: warm cream land, soft sea blue, green parks and white streets.
const PALETTE = {
  land: '#F6EFDF',
  residential: '#F1E6D0',
  water: '#A9D8EE',
  park: '#CFE5C6',
  wood: '#C2DDBA',
  grass: '#D9EACB',
  sand: '#F2E3BC',
  building: '#E6D6BB',
  buildingEdge: '#D2BF9F',
  road: '#FFFFFF',
  roadMajor: '#FFF0CC',
  roadCasing: '#DDD0B8',
  roadMajorCasing: '#E8C98B',
  path: '#D9805F',
  text: '#274847',
  halo: '#FFF8EC',
};

// Flat vectors replace Liberty's low-zoom raster shading so the map stays crisp at every zoom.
function dropRasters(style: StyleSpecification) {
  style.layers = style.layers.filter(layer => layer.type !== 'raster');
  for (const key of Object.keys(style.sources)) if (style.sources[key].type === 'raster') delete style.sources[key];
}

function themeWalkAround(style: StyleSpecification) {
  dropRasters(style);
  for (const layer of style.layers) {
    const { id } = layer;
    if (layer.type === 'background') repaint(layer, { 'background-color': PALETTE.land });
    else if (layer.type === 'fill') {
      if (id === 'water') repaint(layer, { 'fill-color': PALETTE.water });
      else if (id === 'park') repaint(layer, { 'fill-color': PALETTE.park });
      else if (id === 'landcover_wood') repaint(layer, { 'fill-color': PALETTE.wood });
      else if (id === 'landcover_grass') repaint(layer, { 'fill-color': PALETTE.grass });
      else if (id === 'landcover_sand') repaint(layer, { 'fill-color': PALETTE.sand });
      else if (id === 'landuse_residential') repaint(layer, { 'fill-color': PALETTE.residential });
      else if (id === 'building') repaint(layer, { 'fill-color': PALETTE.building, 'fill-outline-color': PALETTE.buildingEdge });
    } else if (layer.type === 'fill-extrusion') {
      repaint(layer, { 'fill-extrusion-color': PALETTE.building, 'fill-extrusion-opacity': 0.92, 'fill-extrusion-vertical-gradient': true });
    } else if (layer.type === 'line') {
      if (id.startsWith('waterway')) repaint(layer, { 'line-color': PALETTE.water });
      else if (isRoadLine(layer)) {
        const major = /motorway|trunk|primary/.test(id);
        if (/rail|hatching/.test(id)) repaint(layer, { 'line-color': '#CDBFA6' });
        else if (/path|pedestrian/.test(id)) repaint(layer, { 'line-color': PALETTE.path });
        else if (/casing$/.test(id)) repaint(layer, { 'line-color': major ? PALETTE.roadMajorCasing : PALETTE.roadCasing });
        else repaint(layer, { 'line-color': major ? PALETTE.roadMajor : PALETTE.road });
      } else if (id.startsWith('boundary')) repaint(layer, { 'line-color': '#B48AA0' });
    } else if (layer.type === 'symbol') {
      repaint(layer, { 'text-color': PALETTE.text, 'text-halo-color': PALETTE.halo, 'text-halo-width': 1.4 });
    }
  }
}

function themeSatellite(style: StyleSpecification, tilesUrl: string) {
  style.layers = style.layers.filter(layer => layer.type === 'background' || layer.type === 'symbol'
    || (layer.type === 'line' && layer.id.startsWith('boundary_')));
  dropRasters(style);
  style.sources[SATELLITE_SOURCE_ID] = {
    type: 'raster', tiles: [tilesUrl], tileSize: 256, maxzoom: SATELLITE_MAX_ZOOM, attribution: SATELLITE_ATTRIBUTION,
  };
  const background = style.layers.findIndex(layer => layer.type === 'background');
  style.layers.splice(background + 1, 0, { id: 'satellite', type: 'raster', source: SATELLITE_SOURCE_ID, paint: { 'raster-fade-duration': 150 } });
  for (const layer of style.layers) {
    if (layer.type === 'background') repaint(layer, { 'background-color': '#0E1F2A' });
    else if (layer.type === 'line') repaint(layer, { 'line-color': 'rgba(255, 255, 255, 0.55)' });
    else if (layer.type === 'symbol') repaint(layer, { 'text-color': '#FFFFFF', 'text-halo-color': 'rgba(8, 16, 28, 0.82)', 'text-halo-width': 1.6 });
  }
}

function themeTerrain(style: StyleSpecification) {
  dropRasters(style);
  for (const layer of style.layers) {
    if (layer.type !== 'background' && layer.type !== 'fill') continue;
    if (layer.type === 'background') repaint(layer, { 'background-color': '#EEE9D8' });
    else if (layer.id === 'water') repaint(layer, { 'fill-color': '#9CD0E6' });
    else if (layer.id === 'landcover_wood' || layer.id === 'park') repaint(layer, { 'fill-color': '#BBD8A9' });
    else if (layer.id === 'landcover_grass') repaint(layer, { 'fill-color': '#D3E5BE' });
    else if (layer.id === 'landuse_residential') repaint(layer, { 'fill-opacity': 0 });
  }
  style.sources[SHADE_SOURCE_ID] = {
    type: 'raster-dem', tiles: [TERRAIN_TILES_URL], tileSize: 256, maxzoom: 15, encoding: 'terrarium', attribution: TERRAIN_ATTRIBUTION,
  };
  const anchor = style.layers.findIndex(layer => layer.id === 'aeroway_fill');
  style.layers.splice(anchor >= 0 ? anchor : style.layers.length, 0, {
    id: 'terrain-hillshade', type: 'hillshade', source: SHADE_SOURCE_ID,
    paint: {
      'hillshade-exaggeration': 0.7, 'hillshade-shadow-color': '#4B5A45', 'hillshade-highlight-color': '#FFFFFF',
      'hillshade-accent-color': '#6C7B5E', 'hillshade-illumination-direction': 315,
    },
  });
}

export function buildMapStyle(input: StyleSpecification, basemap: Basemap, satelliteTilesUrl = SATELLITE_TILES_URL): StyleSpecification {
  const style = structuredClone(input);
  style.sources[TERRAIN_SOURCE_ID] = {
    type: 'raster-dem', tiles: [TERRAIN_TILES_URL], tileSize: 256, maxzoom: 15, encoding: 'terrarium', attribution: TERRAIN_ATTRIBUTION,
  };
  delete style.terrain;
  if (basemap === 'walkaround') themeWalkAround(style);
  else if (basemap === 'satellite') themeSatellite(style, satelliteTilesUrl);
  else if (basemap === 'terrain') themeTerrain(style);
  else dropRasters(style);
  return style;
}
