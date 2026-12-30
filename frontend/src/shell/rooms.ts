import { BookOpen, Compass, Map as MapIcon, UserRound, Users, type LucideIcon } from 'lucide-react-native';
import type { RoomKey } from '../theme/tokens';

export type RoomItem = { key: RoomKey; href: '/map' | '/explore' | '/trip-groups' | '/journal' | '/account'; icon: LucideIcon; prefixes: string[] };

export const ROOM_ITEMS: RoomItem[] = [
  { key: 'map', href: '/map', icon: MapIcon, prefixes: ['/map'] },
  { key: 'explore', href: '/explore', icon: Compass, prefixes: ['/explore', '/events', '/recommendations'] },
  { key: 'trips', href: '/trip-groups', icon: Users, prefixes: ['/trip-group', '/trip-plan'] },
  { key: 'journal', href: '/journal', icon: BookOpen, prefixes: ['/journal'] },
  { key: 'you', href: '/account', icon: UserRound, prefixes: ['/account', '/preferences', '/home'] },
];

export const CHROMELESS_ROUTES = ['/', '/login', '/register'];

export function roomForPath(pathname: string): RoomKey | null {
  return ROOM_ITEMS.find(item => item.prefixes.some(prefix => pathname === prefix || pathname.startsWith(prefix)))?.key ?? null;
}

export function showsShell(pathname: string) {
  return !CHROMELESS_ROUTES.includes(pathname);
}
