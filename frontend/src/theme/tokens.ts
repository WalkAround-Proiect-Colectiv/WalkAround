export const colors = {
  bg: '#FFF8EC',
  surface: '#FFFFFF',
  surface2: '#FBF0DD',
  ink: '#0F3D3E',
  ink2: '#41605F',
  ink3: '#46625F',
  placeholder: '#5E7775',
  line: 'rgba(15, 61, 62, 0.10)',
  lineStrong: 'rgba(15, 61, 62, 0.22)',
  primary: '#0A656B',
  primarySoft: '#D3ECEA',
  onPrimary: '#FFFFFF',
  tint1: '#FFD9C2',
  tint2: '#CDEBDD',
  tint3: '#D3EBF6',
  tint4: '#FFF0B3',
  tint5: '#F6D4DE',
  route: '#E8338F',
  routeStrong: '#C81E7A',
  routeSoft: '#FCE1EE',
  safeBg: '#D3F1E5',
  safeInk: '#0E6B4F',
  dangerBg: '#FDE3E5',
  danger: '#B81F2F',
  warnBg: '#FFF0B3',
  warnInk: '#6B5200',
  focus: '#0A656B',
  hud: '#0F3D3E',
  scrim: 'rgba(8, 16, 40, 0.55)',
  white: '#FFFFFF',
} as const;

export type RoomKey = 'map' | 'explore' | 'trips' | 'journal' | 'you';

export const rooms: Record<RoomKey, { field: string; stamp: string; label: string; line: string }> = {
  map: { field: '#D3EBF6', stamp: '#0F5E7A', label: 'Map', line: 'Your route, alive' },
  explore: { field: '#FFDCC9', stamp: '#8A3B10', label: 'Explore', line: 'Events, weather, safety' },
  trips: { field: '#FFF0B3', stamp: '#6B5200', label: 'Trips', line: 'Groups and plans' },
  journal: { field: '#F6D4DE', stamp: '#8A2D52', label: 'Journal', line: 'Your trip notes' },
  you: { field: '#CDEBDD', stamp: '#0E6B4F', label: 'You', line: 'Interests and settings' },
};

export const radii = { card: 30, input: 20, pill: 999, sheet: 36, photo: 26, small: 14 } as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, huge: 32 } as const;

export const shadows = {
  s1: '0 1px 2px rgba(16, 24, 32, 0.06), 0 6px 16px -8px rgba(16, 24, 32, 0.22)',
  s2: '0 14px 32px -14px rgba(16, 24, 32, 0.34)',
  s3: '0 28px 60px -22px rgba(16, 24, 32, 0.45)',
  float: '0 10px 28px -10px rgba(16, 24, 32, 0.45)',
} as const;

export const fonts = {
  display: 'YoungSerif_400Regular',
  regular: 'HankenGrotesk_400Regular',
  medium: 'HankenGrotesk_500Medium',
  semibold: 'HankenGrotesk_600SemiBold',
  bold: 'HankenGrotesk_700Bold',
  heavy: 'HankenGrotesk_800ExtraBold',
} as const;

export const DESKTOP_BREAKPOINT = 900;
export const NAV_HEIGHT_DESKTOP = 80;
export const MIN_TOUCH = 44;
