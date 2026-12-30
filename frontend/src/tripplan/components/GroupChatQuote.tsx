import { StyleSheet, View } from 'react-native';
import type { GroupChatReply } from '../api/chatReplies';
import { colors } from '../../theme/tokens';
import { Text } from '../../theme/typography';

export default function GroupChatQuote({ reply }: { reply?: GroupChatReply | null }) {
  if (!reply) return null;
  return <View style={styles.quote} accessible accessibilityLabel={`Replying to ${reply.senderName}: ${reply.preview}`}>
    <Text numberOfLines={1} style={styles.sender}>{reply.senderName}</Text>
    <Text numberOfLines={2} style={styles.preview}>{reply.preview}</Text>
  </View>;
}

const styles = StyleSheet.create({
  quote: { borderLeftWidth: 3, borderLeftColor: colors.route, backgroundColor: colors.surface2,
    borderRadius: 12, borderCurve: 'continuous', paddingHorizontal: 10, paddingVertical: 8, gap: 3, minWidth: 0, flexShrink: 1 },
  sender: { color: colors.routeStrong, fontSize: 12, fontWeight: '700' },
  preview: { color: colors.ink2, fontSize: 13, lineHeight: 18 },
});