import React, { useState } from 'react';
import { Modal, View, Pressable, StyleSheet, Switch, ActivityIndicator, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DangerousZoneCategory, CATEGORY_LABELS } from '../dangerousZone.types';
import { reportDangerousZone } from '../api/dangerousZoneApi';
import { X } from 'lucide-react-native';
import { colors, fonts, MIN_TOUCH, radii } from '../../theme/tokens';
import { Text, TextInput } from '../../theme/typography';

export type DangerousZoneModalProps = {
    visible: boolean;
    onClose: () => void;
    currentLat: number;
    currentLng: number;
    onSuccess: () => void;
};

export default function DangerousZoneModal({ visible, onClose, currentLat, currentLng, onSuccess }: DangerousZoneModalProps) {
    const [selectedCategory, setSelectedCategory] = useState<DangerousZoneCategory>(DangerousZoneCategory.CRIME);
    const [description, setDescription] = useState('');
    const [is247, setIs247] = useState(true);
    const [startTime, setStartTime] = useState('22:00');
    const [endTime, setEndTime] = useState('06:00');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [successMessage, setSuccessMessage] = useState<string | null>(null);
    const insets = useSafeAreaInsets();
    async function handleSubmit()
    {
        if (!is247)
        {
            const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;
            if (!timeRegex.test(startTime) || !timeRegex.test(endTime))
            {
                setError('Please enter time in valid HH:mm format (e.g., 08:30, 22:00).');
                return;
            }
        }
        setLoading(true);
        setError(null);
        setSuccessMessage(null);
        try
        {
            await reportDangerousZone({
                lat: currentLat,
                lng: currentLng,
                category: selectedCategory,
                description: description.trim() || undefined,
                is24_7: is247,
                startTime: is247 ? undefined : `${startTime}:00`,
                endTime: is247 ? undefined : `${endTime}:00`,
            });
            setSuccessMessage('Dangerous zone reported successfully!');
            setTimeout(() => {
                onSuccess();
                onClose();
                setSuccessMessage(null);
            }, 2000);
        }
        catch (err)
        {
            setError(err instanceof Error ? err.message : 'Failed to submit report. Please try again.');
        }
        finally
        {
            setLoading(false);
        }
    }

    return (
        <Modal visible={visible} animationType="slide" transparent>
            <View style={styles.overlay}>
                <View style={[styles.container, { paddingBottom: 24 + insets.bottom }]}>
                    <View style={styles.header}>
                        <Text accessibilityRole="header" style={styles.title}>Report Dangerous Zone</Text>
                        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={styles.closeButton}>
                            <X size={22} color={colors.ink} strokeWidth={2.2} />
                        </Pressable>
                    </View>

                    <Text style={styles.label}>Select Category:</Text>
                    <View style={styles.categoriesContainer}>
                        {Object.values(DangerousZoneCategory).map((cat) => (
                            <Pressable
                                key={cat}
                                style={[styles.categoryChip, selectedCategory === cat && styles.selectedChip]}
                                onPress={() => setSelectedCategory(cat)}
                            >
                                <Text style={[styles.chipText, selectedCategory === cat && styles.selectedChipText]}>
                                    {CATEGORY_LABELS[cat]}
                                </Text>
                            </Pressable>
                        ))}
                    </View>

                    <Text style={styles.label}>Description (optional):</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="Extra details"
                        value={description}
                        onChangeText={setDescription}
                        multiline
                    />

                    <View style={styles.switchRow}>
                        <Text style={styles.label}>Active 24/7?</Text>
                        <Switch value={is247} onValueChange={setIs247} trackColor={{ true: colors.primary, false: colors.lineStrong }} thumbColor={colors.white} />
                    </View>

                    {!is247 && (
                        <View style={styles.timeRow}>
                            <View style={styles.timeField}>
                                <Text style={styles.label}>From:</Text>
                                <TextInput style={styles.timeInput} value={startTime} onChangeText={setStartTime} placeholder="HH:mm" />
                            </View>
                            <View style={styles.timeField}>
                                <Text style={styles.label}>To:</Text>
                                <TextInput style={styles.timeInput} value={endTime} onChangeText={setEndTime} placeholder="HH:mm" />
                            </View>
                        </View>
                    )}

                    {error && <Text style={styles.errorText}>{error}</Text>}
                    {successMessage && <Text style={styles.successText}>{successMessage}</Text>}
                    {!successMessage && (
                        <Pressable style={styles.submitButton} onPress={handleSubmit} disabled={loading}>
                            {loading ? <ActivityIndicator color={colors.white} /> : <Text style={styles.submitButtonText}>Submit Report</Text>}
                        </Pressable>
                    )}
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    overlay: { flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' },
    container: { backgroundColor: colors.bg, borderTopLeftRadius: radii.sheet, borderTopRightRadius: radii.sheet, borderCurve: 'continuous', padding: 24, gap: 16 } as ViewStyle,
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    title: { fontFamily: fonts.display, fontSize: 24, color: colors.ink, flexShrink: 1 },
    closeButton: { width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: radii.pill, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
    label: { fontSize: 14, fontWeight: '700', color: colors.ink2 },
    categoriesContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    categoryChip: { minHeight: MIN_TOUCH, justifyContent: 'center', paddingHorizontal: 16, borderRadius: radii.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
    selectedChip: { backgroundColor: colors.danger, borderColor: colors.danger },
    chipText: { fontSize: 14, fontWeight: '600', color: colors.ink },
    selectedChipText: { color: colors.white, fontWeight: '700' },
    input: { borderWidth: 1, borderColor: colors.line, borderRadius: radii.input, borderCurve: 'continuous', backgroundColor: colors.surface, color: colors.ink, padding: 14, minHeight: 72, fontSize: 15, textAlignVertical: 'top' } as ViewStyle,
    switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: MIN_TOUCH },
    timeRow: { flexDirection: 'row', gap: 16 },
    timeField: { flex: 1, gap: 4 },
    timeInput: { borderWidth: 1, borderColor: colors.line, borderRadius: radii.input, borderCurve: 'continuous', backgroundColor: colors.surface, color: colors.ink, paddingHorizontal: 14, paddingVertical: 12, minHeight: MIN_TOUCH, fontSize: 15 } as ViewStyle,
    errorText: { color: colors.danger, backgroundColor: colors.dangerBg, padding: 12, borderRadius: radii.small, overflow: 'hidden', fontSize: 13 },
    successText: { color: colors.safeInk, backgroundColor: colors.safeBg, padding: 12, borderRadius: radii.small, overflow: 'hidden', fontSize: 15, fontWeight: '700', textAlign: 'center', marginVertical: 8 },
    submitButton: { backgroundColor: colors.danger, minHeight: 54, paddingHorizontal: 24, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
    submitButtonText: { color: colors.white, fontWeight: '700', fontSize: 16 },
});