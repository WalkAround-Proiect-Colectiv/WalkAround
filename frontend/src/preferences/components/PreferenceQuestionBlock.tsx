import { StyleSheet, Text, View } from 'react-native';
import { authColors as colors } from '../../auth/components/AuthLayout';
import type { PreferenceQuestion } from '../api/preferences';
import { displayStyle, selectedCount } from '../selection';
import { PreferenceOptionCard } from './PreferenceOptionCard';
import { getOptionIcon } from './preferenceOptionIcons';
import { PreferenceToggleRow } from './PreferenceToggleRow';

type PreferenceQuestionBlockProps = {
  question: PreferenceQuestion;
  selected: readonly string[];
  disabled: boolean;
  onToggleOption: (optionId: string) => void;
};

export function PreferenceQuestionBlock({
  question,
  selected,
  disabled,
  onToggleOption,
}: PreferenceQuestionBlockProps) {
  const style = displayStyle(question);
  const count = selectedCount(selected, [question]);
  const hint =
    style === 'cards-single'
      ? 'Choose one'
      : style === 'toggles'
        ? `${count} enabled`
        : `Select all that apply · ${count} selected`;

  return (
    <View style={styles.question}>
      <Text accessibilityRole="header" style={styles.questionTitle}>
        {question.title}
      </Text>
      {!!question.description && <Text style={styles.description}>{question.description}</Text>}
      <Text style={styles.hint}>{hint}</Text>
      {style === 'toggles' ? (
        <View style={styles.toggleList}>
          {question.options.map(option => (
            <PreferenceToggleRow
              key={option.id}
              label={option.label}
              icon={getOptionIcon(option.id)}
              checked={selected.includes(option.id)}
              disabled={disabled}
              onToggle={() => onToggleOption(option.id)}
            />
          ))}
        </View>
      ) : (
        <View style={styles.options}>
          {question.options.map(option => (
            <PreferenceOptionCard
              key={option.id}
              label={option.label}
              icon={getOptionIcon(option.id)}
              checked={selected.includes(option.id)}
              disabled={disabled}
              variant={style === 'cards-single' ? 'radio' : 'checkbox'}
              onPress={() => onToggleOption(option.id)}
            />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  question: {
    gap: 10,
  },
  questionTitle: {
    fontSize: 17,
    lineHeight: 24,
    fontWeight: '700',
    color: colors.text,
  },
  description: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
  },
  hint: {
    fontSize: 13,
    color: colors.muted,
  },
  options: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  toggleList: {
    gap: 8,
  },
});
