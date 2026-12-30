import { useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getGroupChatImageUrl } from '../api/groupChat';
import { colors, radii } from '../../theme/tokens';
import { Text } from '../../theme/typography';

export interface PreviewImage {
  uri: string;
  width: number;
  height: number;
  groupId?: string;
  messageId?: string;
}

interface Props {
  image: PreviewImage | null;
  onClose: () => void;
}

export default function GroupChatImagePreview({ image, onClose }: Props) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [refreshedUrl, setRefreshedUrl] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);

  async function refreshImage() {
    if (refreshing || failed) return;
    if (!image?.groupId || !image.messageId || refreshedUrl) {
      setFailed(true);
      return;
    }
    setRefreshing(true);
    try {
      const refreshed = await getGroupChatImageUrl(image.groupId, image.messageId);
      if (refreshed.url === image.uri) {
        setFailed(true);
      } else {
        setRefreshedUrl(refreshed.url);
      }
    } catch {
      setFailed(true);
    } finally {
      setRefreshing(false);
    }
  }

  const availableWidth = Math.max(1, width - 32);
  const availableHeight = Math.max(1, height - insets.top - insets.bottom - 120);
  const imageWidth = image?.width && image.width > 0 ? image.width : availableWidth;
  const imageHeight = image?.height && image.height > 0 ? image.height : availableHeight;
  const scale = Math.min(availableWidth / imageWidth, availableHeight / imageHeight);

  return <Modal visible={Boolean(image)} animationType="fade" transparent
    statusBarTranslucent onRequestClose={onClose}>
    <View style={[styles.overlay, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }]}>
      <View style={styles.header}>
        <Text style={styles.title}>Image preview</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Close image preview"
          onPress={onClose} style={styles.close}>
          <X size={22} color={colors.ink} />
        </Pressable>
      </View>
      <View style={styles.imageArea}>
        {failed ? <Text style={styles.error}>Image unavailable</Text>
          : image && <Image source={{ uri: refreshedUrl ?? image.uri }} resizeMode="contain"
            accessibilityLabel="Chat image preview" onError={() => { void refreshImage(); }}
            style={{ width: imageWidth * scale, height: imageHeight * scale }} />}
      </View>
      <Text style={styles.hint}>Close to return to your message</Text>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: colors.hud, paddingHorizontal: 16 },
  header: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: colors.white, fontSize: 17, fontWeight: '800' },
  close: { width: 44, height: 44, borderRadius: radii.pill, backgroundColor: colors.surface,
    alignItems: 'center', justifyContent: 'center' },
  imageArea: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  hint: { color: colors.primarySoft, fontSize: 12.5, textAlign: 'center', paddingVertical: 8 },
  error: { color: colors.primarySoft, fontSize: 14 },
});
