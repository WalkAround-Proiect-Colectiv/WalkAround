import type { ComponentRef, Ref } from 'react';
import {
  StyleSheet,
  Text as NativeText,
  TextInput as NativeTextInput,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
} from 'react-native';
import { colors, fonts } from './tokens';

const FAMILY_BY_WEIGHT: Record<string, string> = {
  '100': fonts.regular,
  '200': fonts.regular,
  '300': fonts.regular,
  '400': fonts.regular,
  normal: fonts.regular,
  '500': fonts.medium,
  '600': fonts.semibold,
  '700': fonts.bold,
  bold: fonts.bold,
  '800': fonts.heavy,
  '900': fonts.heavy,
};

// Custom font files ship one weight per family, so the requested weight selects the family
// and is removed from the style (React Native would otherwise synthesize a second bold).
export function resolveFontStyle(style: StyleProp<TextStyle>): TextStyle {
  const flat = StyleSheet.flatten(style) ?? {};
  const { fontWeight, fontFamily, ...rest } = flat;
  return { ...rest, fontFamily: fontFamily ?? FAMILY_BY_WEIGHT[String(fontWeight ?? '400')] ?? fonts.regular };
}

export function Text({ style, ...props }: TextProps) {
  return <NativeText {...props} style={resolveFontStyle(style)} />;
}

export function TextInput({ style, ref, placeholderTextColor, ...props }: TextInputProps & { ref?: Ref<ComponentRef<typeof NativeTextInput>> }) {
  return <NativeTextInput ref={ref} {...props} placeholderTextColor={placeholderTextColor ?? colors.placeholder}
    style={resolveFontStyle(style)} />;
}
