import React, { useState } from 'react';
import { Pressable, StyleSheet, type ViewStyle } from 'react-native';
import { AlertTriangle } from 'lucide-react-native';
import { colors, MIN_TOUCH, radii, shadows } from '../../theme/tokens';
import { Text } from '../../theme/typography';

export type DangerousZoneButtonProps = {
    onPress: () => void;
};

export default function DangerousZoneButton({ onPress }: DangerousZoneButtonProps) {
    const [hovered, setHovered] = useState(false);

    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel="Report dangerous zone"
            onHoverIn={() => setHovered(true)}
            onHoverOut={() => setHovered(false)}
            onPress={onPress}
            style={({ pressed }) => [styles.tool, pressed && styles.dim]}
        >
            <AlertTriangle size={22} color={colors.danger} strokeWidth={2.2} />
            {hovered && <Text style={styles.tooltip}>Report Danger</Text>}
        </Pressable>
    );
}

const styles = StyleSheet.create({
    tool: {
        width: 52,
        height: 52,
        minWidth: MIN_TOUCH,
        minHeight: MIN_TOUCH,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radii.pill,
        borderCurve: 'continuous',
        backgroundColor: colors.dangerBg,
        boxShadow: shadows.float,
        marginTop: 8,
    } as ViewStyle,
    dim: {
        opacity: 0.7,
    },
    tooltip: {
        position: 'absolute',
        right: 60,
        backgroundColor: colors.hud,
        color: colors.white,
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: radii.small,
        width: 120,
        fontSize: 12,
        fontWeight: '700',
        textAlign: 'center',
        overflow: 'hidden',
    },
});