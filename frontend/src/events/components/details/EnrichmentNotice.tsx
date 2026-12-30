import { StyleSheet, View } from 'react-native';
import { Info } from 'lucide-react-native';
import type { EnrichmentStatus } from '../../api/events';
import { Text } from '../../../theme/typography';
import { colors, radii } from '../../../theme/tokens';

export interface EnrichmentNoticeProps {
  enrichment: EnrichmentStatus | null;
}

export default function EnrichmentNotice({ enrichment }: EnrichmentNoticeProps) {
  if (enrichment !== 'UNAVAILABLE') {
    return null;
  }

  return (
    <View accessibilityRole="alert" style={styles.notice}>
      <Info size={18} color={colors.warnInk} />
      <Text style={styles.text}>Some details couldn&apos;t be loaded right now.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.warnBg,
    borderRadius: radii.input,
    borderCurve: 'continuous',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  text: { flex: 1, color: colors.warnInk, fontSize: 14, fontWeight: '600' },
});
