import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { authColors as colors } from '../../auth/components/AuthLayout';
import type { PreferenceCategory, PreferenceQuestion } from '../api/preferences';
import { selectedCount } from '../selection';
import { PreferenceQuestionBlock } from './PreferenceQuestionBlock';

type PreferenceCategorySectionProps = {
  category: PreferenceCategory;
  questions: PreferenceQuestion[];
  selected: readonly string[];
  expanded: boolean;
  disabled: boolean;
  onToggleExpand: () => void;
  onToggleOption: (optionId: string) => void;
  onClearCategory: () => void;
};

export function PreferenceCategorySection({
  category,
  questions,
  selected,
  expanded,
  disabled,
  onToggleExpand,
  onToggleOption,
  onClearCategory,
}: PreferenceCategorySectionProps) {
  const count = selectedCount(selected, questions);

  return (
    <View style={styles.section}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={onToggleExpand}
        style={({ pressed }) => [styles.header, pressed && styles.pressed]}
      >
        <View style={styles.headerText}>
          <Text accessibilityRole="header" style={styles.title}>
            {category.title}
          </Text>
          <View style={[styles.badge, count > 0 && styles.badgeActive]}>
            <Text style={[styles.badgeText, count > 0 && styles.badgeTextActive]}>
              {count} selected
            </Text>
          </View>
        </View>
        {expanded ? (
          <ChevronUp size={20} color={colors.muted} />
        ) : (
          <ChevronDown size={20} color={colors.muted} />
        )}
      </Pressable>
      {expanded && (
        <View style={styles.body}>
          {questions.map(question => (
            <PreferenceQuestionBlock
              key={question.id}
              question={question}
              selected={selected}
              disabled={disabled}
              onToggleOption={onToggleOption}
            />
          ))}
          <Pressable
            accessibilityRole="button"
            disabled={disabled || count === 0}
            onPress={onClearCategory}
            style={[styles.clearLink, (disabled || count === 0) && styles.disabled]}
          >
            <Text style={styles.clearText}>Clear section</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    backgroundColor: '#fff',
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    minHeight: 54,
  },
  headerText: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.text,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#f1f5f9',
  },
  badgeActive: {
    backgroundColor: colors.blueTint,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.muted,
  },
  badgeTextActive: {
    color: colors.primary,
  },
  body: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    paddingTop: 6,
    gap: 20,
    borderTopWidth: 1,
    borderColor: '#eef0f3',
  },
  clearLink: {
    alignSelf: 'flex-start',
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  clearText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.primary,
  },
  pressed: {
    opacity: 0.7,
  },
  disabled: {
    opacity: 0.45,
  },
});
