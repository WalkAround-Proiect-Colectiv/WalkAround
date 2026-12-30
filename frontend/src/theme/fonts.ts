import { useFonts } from 'expo-font';
import { YoungSerif_400Regular } from '@expo-google-fonts/young-serif';
import {
  HankenGrotesk_400Regular,
  HankenGrotesk_500Medium,
  HankenGrotesk_600SemiBold,
  HankenGrotesk_700Bold,
  HankenGrotesk_800ExtraBold,
} from '@expo-google-fonts/hanken-grotesk';
import { fonts } from './tokens';

export function useAppFonts() {
  const [loaded, error] = useFonts({
    [fonts.display]: YoungSerif_400Regular,
    [fonts.regular]: HankenGrotesk_400Regular,
    [fonts.medium]: HankenGrotesk_500Medium,
    [fonts.semibold]: HankenGrotesk_600SemiBold,
    [fonts.bold]: HankenGrotesk_700Bold,
    [fonts.heavy]: HankenGrotesk_800ExtraBold,
  });
  return loaded || Boolean(error);
}
