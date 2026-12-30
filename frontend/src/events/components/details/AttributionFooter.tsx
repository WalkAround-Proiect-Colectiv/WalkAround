import { StyleSheet } from 'react-native';
import { Text } from '../../../theme/typography';
import { colors } from '../../../theme/tokens';

export interface AttributionFooterProps {
  attribution: string | null;
}

export default function AttributionFooter({ attribution }: AttributionFooterProps) {
  if (!attribution) {
    return null;
  }
  return <Text style={styles.attribution}>{attribution}</Text>;
}

const styles = StyleSheet.create({
  attribution: {
    color: colors.ink3,
    fontSize: 12,
    textAlign: 'center',
    marginTop: 8,
  },
});
