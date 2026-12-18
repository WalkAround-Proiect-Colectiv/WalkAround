import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { authColors as colors } from '../../auth/components/AuthLayout';
import { selectedCount, type PreferenceCategoryGroup } from '../selection';

type PreferenceCategoryChipBarProps = {
  groups: readonly PreferenceCategoryGroup[];
  selected: readonly string[];
  activeCategoryId: string | null;
  onSelectCategory: (categoryId: string) => void;
};

export function PreferenceCategoryChipBar({
  groups,
  selected,
  activeCategoryId,
  onSelectCategory,
}: PreferenceCategoryChipBarProps) {
  return (
    <View style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        accessibilityRole="tablist"
        contentContainerStyle={styles.content}
      >
        {groups.map(group => {
          const active = activeCategoryId === group.category.id;
          const count = selectedCount(selected, group.questions);
          const accessibilityLabel =
            count > 0
              ? `${group.category.title}, ${count} selected`
              : group.category.title;

          return (
            <Pressable
              key={group.category.id}
              accessibilityRole="button"
              accessibilityLabel={accessibilityLabel}
              accessibilityState={{ selected: active }}
              onPress={() => onSelectCategory(group.category.id)}
              style={({ pressed }) => [
                styles.chip,
                active && styles.chipActive,
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {group.category.title}
              </Text>
              {count > 0 && (
                <View style={[styles.badge, active && styles.badgeActive]}>
                  <Text style={[styles.badgeText, active && styles.badgeTextActive]}>
                    {count}
                  </Text>
                </View>
              )}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderBottomWidth: 1,
    borderColor: '#eef0f3',
    backgroundColor: '#fff',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 36,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: '#fff',
  },
  chipActive: {
    borderColor: colors.primary,
    backgroundColor: colors.blueTint,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
  },
  chipTextActive: {
    color: colors.primary,
  },
  badge: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: 6,
    borderRadius: 999,
    backgroundColor: colors.blueTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeActive: {
    backgroundColor: colors.primary,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.primary,
  },
  badgeTextActive: {
    color: '#fff',
  },
  pressed: {
    opacity: 0.7,
  },
});
