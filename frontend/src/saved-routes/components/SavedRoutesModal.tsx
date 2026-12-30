import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MapPin, Route, Trash2, X } from 'lucide-react-native';
import { authenticatedRequest } from '../../login/api/session';
import { reversePlaceName } from '../../map/placeName';
import { colors, fonts, MIN_TOUCH, radii, shadows } from '../../theme/tokens';
import { Text } from '../../theme/typography';

type SavedRoute = {
    id: number;
    startLat: number;
    startLng: number;
    endLat: number;
    endLng: number;
    createdAt: string;
};

type Props = {
    visible: boolean;
    onClose: () => void;
    onSelectRoute: (destination: { lat: number; lng: number }, routeId: number) => void;
};

export default function SavedRoutesModal({ visible, onClose, onSelectRoute }: Props) {
    const [routes, setRoutes] = useState<SavedRoute[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [destinationNames, setDestinationNames] = useState<Record<number, string>>({});
    const insets = useSafeAreaInsets();
    useEffect(() => {
        if (!visible) return;
        let active = true;
        queueMicrotask(() => {
            if (active) {
                setLoading(true);
                setError(null);
            }
        });

        authenticatedRequest<SavedRoute[]>('/api/v1/saved-routes', { method: 'GET' })
            .then(data => {
                if (active) {
                    setRoutes(data);
                    setLoading(false);
                }
            })
            .catch(err => {
                if (active) {
                    console.error('Failed to fetch saved routes:', err);
                    setError('Could not load saved routes.');
                    setLoading(false);
                }
            });

        return () => { active = false; };
    }, [visible]);

    useEffect(() => {
        if (!visible || routes.length === 0) return;
        const controller = new AbortController();
        void Promise.all(routes.map(async route => {
            const place = await reversePlaceName(route.endLat, route.endLng, controller.signal);
            return [route.id, place?.name ?? 'Selected destination'] as const;
        })).then(entries => {
            if (!controller.signal.aborted) setDestinationNames(Object.fromEntries(entries));
        }).catch(() => {});
        return () => controller.abort();
    }, [visible, routes]);

    async function handleDelete(id: number) {
        try {
            await authenticatedRequest(`/api/v1/saved-routes/${id}`, { method: 'DELETE' });
            setRoutes(prev => prev.filter(r => r.id !== id));
        } catch (err) {
            console.error('Failed to delete route:', err);
        }
    }

    return (
        <Modal visible={visible} animationType="slide" transparent>
            <View style={styles.overlay}>
                <View style={[styles.container, { paddingBottom: 20 + insets.bottom }]}>
                    <View style={styles.header}>
                        <View style={styles.titleRow}>
                            <Route size={24} color={colors.routeStrong} strokeWidth={2.2} />
                            <Text accessibilityRole="header" style={styles.title}>My Routes</Text>
                        </View>
                        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={styles.closeBtn}>
                            <X size={22} color={colors.ink} strokeWidth={2.2} />
                        </Pressable>
                    </View>

                    {loading ? (
                        <View style={styles.centerContent}>
                            <ActivityIndicator size="large" color={colors.primary} />
                        </View>
                    ) : error ? (
                        <View style={styles.centerContent}>
                            <Text style={styles.errorText}>{error}</Text>
                        </View>
                    ) : routes.length === 0 ? (
                        <View style={styles.centerContent}>
                            <Text style={styles.emptyText}>You have no saved routes.</Text>
                        </View>
                    ) : (
                        <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
                            {routes.map(route => (
                                <View key={route.id} style={styles.card}>
                                    <Pressable
                                        style={styles.cardContent}
                                        onPress={() => onSelectRoute({ lat: route.endLat, lng: route.endLng }, route.id)}
                                    >
                                        <MapPin size={20} color={colors.danger} style={styles.icon} />
                                        <View style={styles.textContainer}>
                                            <Text style={styles.destText}>
                                                Destination: {destinationNames[route.id] || 'Looking up location...'}
                                            </Text>
                                            <Text style={styles.dateText}>
                                                Saved: {new Date(route.createdAt).toLocaleDateString()}
                                            </Text>
                                        </View>
                                    </Pressable>
                                    <Pressable
                                        accessibilityRole="button"
                                        accessibilityLabel="Delete saved route"
                                        style={styles.deleteBtn}
                                        onPress={() => handleDelete(route.id)}
                                    >
                                        <Trash2 size={20} color={colors.danger} />
                                    </Pressable>
                                </View>
                            ))}
                        </ScrollView>
                    )}
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    overlay: { flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' },
    container: { backgroundColor: colors.bg, borderTopLeftRadius: radii.sheet, borderTopRightRadius: radii.sheet, borderCurve: 'continuous', maxHeight: '80%', minHeight: '50%', boxShadow: shadows.s3 } as ViewStyle,
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 24, paddingVertical: 20 },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    title: { fontFamily: fonts.display, fontSize: 26, color: colors.ink },
    closeBtn: { width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: radii.pill, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
    centerContent: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 200 },
    errorText: { color: colors.danger, fontSize: 15, fontWeight: '600' },
    emptyText: { color: colors.ink2, fontSize: 15, fontWeight: '500' },
    list: { flexShrink: 1 },
    listContent: { paddingHorizontal: 16, paddingBottom: 8, gap: 12 },
    card: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: radii.input, borderCurve: 'continuous', overflow: 'hidden', boxShadow: shadows.s1 } as ViewStyle,
    cardContent: { flex: 1, minHeight: 64, flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12 },
    icon: { flexShrink: 0 },
    textContainer: { flex: 1 },
    destText: { fontSize: 15, fontWeight: '700', color: colors.ink, marginBottom: 4 },
    dateText: { fontSize: 13, color: colors.ink2 },
    deleteBtn: { minWidth: 56, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.dangerBg }
});