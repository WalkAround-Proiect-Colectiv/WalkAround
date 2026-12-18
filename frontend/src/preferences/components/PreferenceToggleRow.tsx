import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { authColors as colors } from '../../auth/components/AuthLayout';

type PreferenceToggleRowProps = {
  label: string;
  description?: string | null;
  checked: boolean;
  disabled: boolean;
  icon?: LucideIcon | null;
  onToggle: () => void;
};

export function PreferenceToggleRow({
  label,
  description,
  checked,
  disabled,
  icon: Icon,
  onToggle,
}: PreferenceToggleRowProps) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled }}
      aria-checked={checked}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onToggle}
      style={({ pressed }) => [
        styles.row,
        checked && styles.rowSelected,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      {Icon && <Icon size={18} strokeWidth={2} color={checked ? colors.primary : colors.muted} />}
      <View style={styles.textGroup}>
        <Text style={[styles.label, checked && styles.labelSelected]}>{label}</Text>
        {!!description && <Text style={styles.description}>{description}</Text>}
      </View>
      <View
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        <Switch
          value={checked}
          disabled={disabled}
          trackColor={{ false: '#CBD5E1', true: '#91BEFF' }}
          thumbColor={checked ? colors.primary : '#F8FAFC'}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
  },
  rowSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.blueTint,
  },
  textGroup: {
    flex: 1,
    gap: 2,
  },
  label: {
    fontSize: 15,
    color: colors.text,
  },
  labelSelected: {
    color: colors.primary,
    fontWeight: '600',
  },
  description: {
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
  pressed: {
    opacity: 0.7,
  },
  disabled: {
    opacity: 0.5,
  },
});
