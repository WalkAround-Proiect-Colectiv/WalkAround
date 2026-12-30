import { createContext, use, type ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { colors, MIN_TOUCH, radii, shadows } from './tokens';
import { Text } from './typography';

export type ShellMetrics = { desktop: boolean; topOffset: number; bottomOffset: number };
export const ShellContext = createContext<ShellMetrics>({ desktop: false, topOffset: 0, bottomOffset: 0 });
export const useShell = () => use(ShellContext);

type ButtonKind = 'primary' | 'route' | 'soft' | 'white' | 'ghost' | 'danger' | 'glass';
type ButtonSize = 'sm' | 'md' | 'lg';

const BUTTON_COLORS: Record<ButtonKind, { bg: string; fg: string; border?: string; hover: string }> = {
  primary: { bg: colors.primary, fg: colors.onPrimary, hover: '#08565B' },
  route: { bg: colors.routeStrong, fg: colors.white, hover: '#A9186A' },
  soft: { bg: colors.primarySoft, fg: colors.primary, hover: '#C2E3E0' },
  white: { bg: colors.white, fg: colors.ink, hover: '#F3EEE4' },
  ghost: { bg: 'transparent', fg: colors.primary, border: colors.lineStrong, hover: 'rgba(10, 101, 107, 0.08)' },
  danger: { bg: colors.danger, fg: colors.white, hover: '#9C1927' },
  glass: { bg: 'rgba(255, 255, 255, 0.16)', fg: colors.white, border: 'rgba(255, 255, 255, 0.55)', hover: 'rgba(255, 255, 255, 0.28)' },
};

const BUTTON_HEIGHT: Record<ButtonSize, number> = { sm: MIN_TOUCH, md: 50, lg: 58 };

export function Button({
  label, onPress, kind = 'primary', size = 'md', icon: Icon, iconEnd: IconEnd, disabled, style, accessibilityLabel, fullWidth,
}: {
  label: string;
  onPress(): void;
  kind?: ButtonKind;
  size?: ButtonSize;
  icon?: LucideIcon;
  iconEnd?: LucideIcon;
  disabled?: boolean;
  fullWidth?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const palette = BUTTON_COLORS[kind];
  return <Pressable
    accessibilityRole="button"
    accessibilityLabel={accessibilityLabel ?? label}
    accessibilityState={{ disabled: Boolean(disabled) }}
    disabled={disabled}
    onPress={onPress}
    style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [{
      minHeight: BUTTON_HEIGHT[size],
      paddingHorizontal: size === 'sm' ? 18 : 24,
      borderRadius: radii.pill,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      backgroundColor: hovered || pressed ? palette.hover : palette.bg,
      borderWidth: palette.border ? 1.5 : 0,
      borderColor: palette.border,
      opacity: disabled ? 0.5 : 1,
      alignSelf: fullWidth ? 'stretch' : 'auto',
      boxShadow: kind === 'primary' || kind === 'route' ? shadows.float : undefined,
      transform: [{ scale: pressed ? 0.98 : 1 }],
    } as ViewStyle, style]}>
    {Icon && <Icon size={size === 'lg' ? 22 : 19} color={palette.fg} strokeWidth={2.2} />}
    <Text style={{ color: palette.fg, fontSize: size === 'lg' ? 17 : 15.5, fontWeight: '700' }}>{label}</Text>
    {IconEnd && <IconEnd size={size === 'lg' ? 22 : 19} color={palette.fg} strokeWidth={2.2} />}
  </Pressable>;
}

export function Card({ children, tint, style, padded = true }: { children: ReactNode; tint?: string; style?: StyleProp<ViewStyle>; padded?: boolean }) {
  return <View style={[{
    backgroundColor: tint ?? colors.surface,
    borderRadius: radii.card,
    borderCurve: 'continuous',
    padding: padded ? 20 : 0,
    boxShadow: shadows.s1,
  } as ViewStyle, style]}>{children}</View>;
}

export function Chip({ label, selected, onPress, icon: Icon }: { label: string; selected?: boolean; onPress(): void; icon?: LucideIcon }) {
  return <Pressable
    accessibilityRole="button"
    accessibilityState={{ selected: Boolean(selected) }}
    onPress={onPress}
    style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
      minHeight: MIN_TOUCH,
      paddingHorizontal: 16,
      borderRadius: radii.pill,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: selected ? colors.ink : hovered || pressed ? colors.surface2 : colors.surface,
      boxShadow: shadows.s1,
    })}>
    {Icon && <Icon size={17} color={selected ? colors.white : colors.primary} strokeWidth={2.2} />}
    <Text style={{ color: selected ? colors.white : colors.ink, fontSize: 14.5, fontWeight: '700' }}>{label}</Text>
  </Pressable>;
}

export function SectionTitle({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, marginBottom: 14 }}>
    <View style={{ flexShrink: 1 }}>
      <Text accessibilityRole="header" style={{ fontFamily: 'YoungSerif_400Regular', fontSize: 26, lineHeight: 30, color: colors.ink }}>{title}</Text>
      {!!subtitle && <Text style={{ color: colors.ink2, fontSize: 15, marginTop: 4 }}>{subtitle}</Text>}
    </View>
    {right}
  </View>;
}
