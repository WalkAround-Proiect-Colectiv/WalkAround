import { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { getGroupChatImageUrl, type GroupChatMessage } from '../api/groupChat';
import type { PreviewImage } from './GroupChatImagePreview';
import GroupChatQuote from './GroupChatQuote';
import { colors } from '../../theme/tokens';
import { Text } from '../../theme/typography';

interface Props {
  groupId: string;
  message: GroupChatMessage;
  own: boolean;
  onPreview: (image: PreviewImage) => void;
}

export default function GroupChatImageCard({ groupId, message, own, onPreview }: Props) {
  const [url, setUrl] = useState(message.image?.url ?? '');
  const [refreshing, setRefreshing] = useState(false);
  const [refreshed, setRefreshed] = useState(false);
  const [failed, setFailed] = useState(false);

  async function refreshUrl() {
    if (refreshing || failed) return;
    if (refreshed) {
      setFailed(true);
      return;
    }
    setRefreshed(true);
    setRefreshing(true);
    try {
      const image = await getGroupChatImageUrl(groupId, message.id);
      setUrl(image.url);
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setRefreshing(false);
    }
  }

  const ratio = message.image ? message.image.width / message.image.height : 1;
  const displayRatio = Math.min(2, Math.max(0.75, ratio));

  return <View style={[styles.card, own ? styles.own : styles.other]}>
    {!own && <Text style={styles.sender}>{message.senderName}</Text>}
    <GroupChatQuote reply={message.replyTo} />
    {failed ? <Text style={styles.missing}>Image unavailable</Text>
      : <Pressable accessibilityRole="button" accessibilityLabel="Preview chat image"
        onPress={() => onPreview({ uri: url, width: message.image?.width ?? 1,
          height: message.image?.height ?? 1, groupId, messageId: message.id })}>
        <Image source={{ uri: url }} resizeMode="contain"
          style={[styles.image, { aspectRatio: displayRatio }]}
          onError={() => { void refreshUrl(); }} />
      </Pressable>}
    {Boolean(message.body) && <Text style={own ? styles.ownCaption : styles.caption}>{message.body}</Text>}
    <Text style={own ? styles.ownTime : styles.time}>
      {new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
    </Text>
  </View>;
}

const styles = StyleSheet.create({
  card: { width: '72%', maxWidth: 300, padding: 8, borderRadius: 22, borderCurve: 'continuous', gap: 6 },
  own: { alignSelf: 'flex-end', backgroundColor: colors.primary, borderBottomRightRadius: 8 },
  other: { alignSelf: 'flex-start', backgroundColor: colors.surface, borderBottomLeftRadius: 8 },
  sender: { color: colors.routeStrong, fontSize: 11.5, fontWeight: '800', marginHorizontal: 5 },
  image: { width: '100%', maxHeight: 320, borderRadius: 16, borderCurve: 'continuous', backgroundColor: colors.tint3 },
  caption: { color: colors.ink, fontSize: 14, marginHorizontal: 5 },
  ownCaption: { color: colors.onPrimary, fontSize: 14, marginHorizontal: 5 },
  missing: { color: colors.ink2, fontSize: 12.5, margin: 10 },
  time: { color: colors.ink3, fontSize: 11, alignSelf: 'flex-end', marginHorizontal: 5 },
  ownTime: { color: colors.primarySoft, fontSize: 11, alignSelf: 'flex-end', marginHorizontal: 5 },
});
