import { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Video, ResizeMode } from 'expo-av';
import { getGroupChatVideoUrl } from '../api/groupChat';

export interface PreviewVideo {
    uri: string;
    durationSeconds: number;
    groupId?: string;
    messageId?: string;
}

interface Props {
    video: PreviewVideo | null;
    onClose: () => void;
}

export default function GroupChatVideoPreview({ video, onClose }: Props) {
    const { width, height } = useWindowDimensions();
    const insets = useSafeAreaInsets();
    const [refreshedUrl, setRefreshedUrl] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);
    const [failed, setFailed] = useState(false);

    async function refreshVideo() {
        if (refreshing || failed) return;
        if (!video?.groupId || !video.messageId || refreshedUrl) {
            setFailed(true);
            return;
        }
        setRefreshing(true);
        try {
            const refreshed = await getGroupChatVideoUrl(video.groupId, video.messageId);
            if (refreshed.url === video.uri) {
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

    return <Modal visible={Boolean(video)} animationType="fade" transparent
                  statusBarTranslucent onRequestClose={onClose}>
        <View style={[styles.overlay, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }]}>
            <View style={styles.header}>
                <Text style={styles.title}>Video preview</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Close video preview"
                           onPress={onClose} style={styles.close}>
                    <X size={22} color="#253043" />
                </Pressable>
            </View>

            <View style={styles.videoArea}>
                {failed ? <Text style={styles.error}>Video unavailable</Text>
                    : video && (
                    <View style={{ width: availableWidth, height: availableHeight, alignItems: 'center', justifyContent: 'center' }}>
                        {Platform.OS === 'web' ? (
                            <video
                                src={refreshedUrl ?? video.uri}
                                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                                controls
                                autoPlay
                                onError={() => { void refreshVideo(); }}
                            />
                        ) : (
                            <Video
                                source={{ uri: refreshedUrl ?? video.uri }}
                                style={{ width: '100%', height: '100%' }}
                                useNativeControls
                                resizeMode={ResizeMode.CONTAIN}
                                shouldPlay
                                onError={() => { void refreshVideo(); }}
                            />
                        )}
                    </View>
                )}
            </View>

            <Text style={styles.hint}>Close to return to your message</Text>
        </View>
    </Modal>;
}

const styles = StyleSheet.create({
    overlay: { flex: 1, backgroundColor: '#101A2B', paddingHorizontal: 16 },
    header: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', zIndex: 10 },
    title: { color: '#fff', fontSize: 17, fontWeight: '800' },
    close: { width: 42, height: 42, borderRadius: 15, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
    videoArea: { flex: 1, alignItems: 'center', justifyContent: 'center', marginVertical: 10 },
    hint: { color: '#E4EAF3', fontSize: 12, textAlign: 'center', paddingVertical: 8 },
    error: { color: '#E4EAF3', fontSize: 14, alignSelf: 'center', marginTop: '50%' },
});