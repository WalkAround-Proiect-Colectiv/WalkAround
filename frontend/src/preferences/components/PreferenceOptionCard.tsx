import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Check, type LucideIcon } from 'lucide-react-native';
import { authColors as colors } from '../../auth/components/AuthLayout';

type PreferenceOptionCardProps = {
  label: string;
  checked: boolean;
  disabled: boolean;
  variant: 'checkbox' | 'radio';
  icon?: LucideIcon | null;
  onPress: () => void;
};

export function PreferenceOptionCard({
  label,
  checked,
  disabled,
  variant,
  icon: Icon,
  onPress,
}: PreferenceOptionCardProps) {
  return (
    <Pressable
      accessibilityRole={variant}
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled }}
      aria-checked={checked}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.option,
        checked && styles.optionSelected,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      {variant === 'radio' ? (
        <View style={[styles.radio, checked && styles.radioSelected]}>
          {checked && <View style={styles.radioDot} />}
        </View>
      ) : (
        <View style={[styles.checkbox, checked && styles.checkboxSelected]}>
          {checked && <Check size={15} color="#fff" strokeWidth={3} />}
        </View>
      )}
      {Icon && <Icon size={17} strokeWidth={2} color={checked ? colors.primary : colors.muted} />}
      <Text style={[styles.optionText, checked && styles.optionTextSelected]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
    maxWidth: '100%',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
  },
  optionSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.blueTint,
  },
  optionText: {
    fontSize: 15,
    color: colors.text,
    flexShrink: 1,
  },
  optionTextSelected: {
    color: colors.primary,
    fontWeight: '600',
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#767d87',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#767d87',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioSelected: {
    borderColor: colors.primary,
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.primary,
  },
  pressed: {
    opacity: 0.7,
  },
  disabled: {
    opacity: 0.5,
  },
});
