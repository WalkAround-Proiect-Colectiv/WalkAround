import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MapPin, Navigation } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import type { GroupChatMessage } from '../api/groupChat';
import { mapRedirectState } from '../../map/MapScreen';
import GroupChatForwardedBadge from './GroupChatForwardedBadge';

export default function GroupChatLocationCard({ message, own }: { message: GroupChatMessage, own: boolean }) {
    const router = useRouter();
    const loc = message.location;
    if (!loc) return null;

    function openMaps() {
        if (!loc) return;

        mapRedirectState.lat = loc.latitude;
        mapRedirectState.lng = loc.longitude;
        mapRedirectState.title = loc.title || 'Shared Location';
        mapRedirectState.desc = loc.description || '';
        router.push('/map');
    }

    return (
        <View style={[styles.card, own ? styles.ownCard : styles.otherCard]}>
            {!own && <Text style={styles.sender}>{message.senderName}</Text>}
            {message.forwarded && <GroupChatForwardedBadge light={own} />}

            <Pressable style={styles.mapContainer} onPress={openMaps}>
                <View style={styles.iconContainer}>
                    <MapPin size={24} color="#0065EB" />
                </View>
                <View style={styles.details}>
                    <Text style={styles.title} numberOfLines={2}>{loc.title || 'Shared Location'}</Text>
                    {loc.description ? <Text style={styles.desc} numberOfLines={2}>{loc.description}</Text> : null}
                    <View style={styles.navigateRow}>
                        <Navigation size={12} color="#65758B" />
                        <Text style={styles.coords}>{loc.latitude.toFixed(5)}, {loc.longitude.toFixed(5)}</Text>
                    </View>
                </View>
            </Pressable>

            {!!message.body && <Text style={own ? styles.ownText : styles.messageText}>{message.body}</Text>}
            <Text style={own ? styles.ownTime : styles.time}>
                {new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </Text>
        </View>
    );
}

const styles = StyleSheet.create({
    card: { maxWidth: '84%', borderRadius: 20, paddingHorizontal: 15, paddingVertical: 10, gap: 8 },
    ownCard: { alignSelf: 'flex-end', backgroundColor: '#0065EB', borderBottomRightRadius: 6 },
    otherCard: { alignSelf: 'flex-start', backgroundColor: '#fff', borderWidth: 1, borderColor: '#E7ECF4', borderBottomLeftRadius: 6 },
    sender: { color: '#23012C', fontWeight: '800', fontSize: 11 },
    mapContainer: { flexDirection: 'row', backgroundColor: '#fff', borderRadius: 12, padding: 10, gap: 12, alignItems: 'center' },
    iconContainer: { width: 44, height: 44, borderRadius: 12, backgroundColor: '#EAF3FF', alignItems: 'center', justifyContent: 'center' },
    details: { flex: 1 },
    title: { fontSize: 14, fontWeight: '700', color: '#202632' },
    desc: { fontSize: 12, color: '#65758B', marginTop: 2 },
    navigateRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
    coords: { fontSize: 11, color: '#65758B', fontWeight: '500' },
    ownText: { color: '#fff', fontSize: 14, lineHeight: 21 },
    messageText: { color: '#253043', fontSize: 14, lineHeight: 21 },
    ownTime: { color: '#D9E9FF', fontSize: 10, alignSelf: 'flex-end' },
    time: { color: '#8793A3', fontSize: 10, alignSelf: 'flex-end' },
});