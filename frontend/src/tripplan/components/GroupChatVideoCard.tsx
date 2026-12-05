import { useState } from 'react';
import { StyleSheet, Text, View, Pressable, Platform } from 'react-native';
import { PlayCircle } from 'lucide-react-native';
import { Video, ResizeMode } from 'expo-av';
import { getGroupChatVideoUrl, type GroupChatMessage } from '../api/groupChat';
import type { PreviewVideo } from './GroupChatVideoPreview';
import GroupChatForwardedBadge from './GroupChatForwardedBadge';

interface Props {
    groupId: string;
    message: GroupChatMessage;
    own: boolean;
    onPreview: (video: PreviewVideo) => void;
}

export default function GroupChatVideoCard({ groupId, message, own, onPreview }: Props) {
    const [url, setUrl] = useState(message.video?.url ?? '');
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
            const videoResponse = await getGroupChatVideoUrl(groupId, message.id);
            setUrl(videoResponse.url);
            setFailed(false);
        } catch {
            setFailed(true);
        } finally {
            setRefreshing(false);
        }
    }

    return <View style={[styles.card, own ? styles.own : styles.other]}>
        {!own && <Text style={styles.sender}>{message.senderName}</Text>}
        {message.forwarded && <View style={styles.forwardedWrap}><GroupChatForwardedBadge light={own} /></View>}

        {failed ? <Text style={styles.missing}>Video unavailable</Text>
            : <Pressable
                accessibilityRole="button"
                accessibilityLabel="Play chat video"
                onPress={() => onPreview({ uri: url, durationSeconds: message.video?.durationSeconds ?? 0, groupId, messageId: message.id })}
                style={styles.thumbnailContainer}
            >
                {Platform.OS === 'web' ? (
                    url ? (
                        <video
                            src={url}
                            style={{ width: '100%', height: '100%', objectFit: 'fill' }}
                            muted
                            playsInline
                            onError={() => { void refreshUrl(); }}
                            onLoadedData={(e) => { e.currentTarget.currentTime = 0.1; }}
                        />
                    ) : <View style={styles.placeholder} />
                ) : (
                    <Video
                        source={{ uri: url }}
                        style={StyleSheet.absoluteFill}
                        useNativeControls={false}
                        resizeMode={ResizeMode.STRETCH}
                        shouldPlay={false}
                        isMuted={true}
                        positionMillis={100}
                        onError={() => { void refreshUrl(); }}
                    />
                )}

                <View style={styles.overlay}>
                    <PlayCircle size={44} color="#ffffff" opacity={0.9} />
                </View>
            </Pressable>
        }

        {Boolean(message.body) && <Text style={own ? styles.ownCaption : styles.caption}>{message.body}</Text>}
        <Text style={own ? styles.ownTime : styles.time}>
            {new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </Text>
    </View>;
}

const styles = StyleSheet.create({
    card: { width: '72%', maxWidth: 300, padding: 7, borderRadius: 18, gap: 6 },
    forwardedWrap: { marginHorizontal: 5 },
    own: { alignSelf: 'flex-end', backgroundColor: '#0065EB', borderBottomRightRadius: 6 },
    other: { alignSelf: 'flex-start', backgroundColor: '#fff', borderWidth: 1, borderColor: '#E7ECF4', borderBottomLeftRadius: 6 },
    sender: { color: '#23012C', fontSize: 11, fontWeight: '800', marginHorizontal: 5 },
    thumbnailContainer: { position: 'relative', width: '100%', aspectRatio: 4 / 3, borderRadius: 13, overflow: 'hidden', backgroundColor: '#101A2B' },
    placeholder: { width: '100%', height: '100%', backgroundColor: '#101A2B' },
    overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.2)' },
    caption: { color: '#253043', fontSize: 14, marginHorizontal: 5 },
    ownCaption: { color: '#fff', fontSize: 14, marginHorizontal: 5 },
    missing: { color: '#6C788B', fontSize: 12, margin: 10 },
    time: { color: '#8793A3', fontSize: 10, alignSelf: 'flex-end', marginHorizontal: 5 },
    ownTime: { color: '#D9E9FF', fontSize: 10, alignSelf: 'flex-end', marginHorizontal: 5 },
});