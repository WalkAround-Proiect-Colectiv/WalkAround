import type {
  PreferenceCategory,
  PreferenceOption,
  PreferenceQuestion,
  Preferences,
} from './api/preferences';

export type PreferenceDisplayStyle = 'cards-multiple' | 'cards-single' | 'toggles';

export type PreferenceCategoryGroup = {
  category: PreferenceCategory;
  questions: PreferenceQuestion[];
};

export const TOGGLE_QUESTION_IDS: ReadonlySet<string> = new Set([
  'safety_routes',
  'accessibility',
]);

type RawQuestion = Partial<PreferenceQuestion> & {
  id: string;
  title: string;
  options?: PreferenceOption[];
};

type RawPreferences = Partial<Omit<Preferences, 'questions'>> & {
  questions?: RawQuestion[];
};

export function normalizePreferences(raw: RawPreferences): Preferences {
  return {
    categories: Array.isArray(raw.categories) ? raw.categories : [],
    questions: Array.isArray(raw.questions)
      ? raw.questions.map(question => ({
          id: question.id,
          categoryId: typeof question.categoryId === 'string' ? question.categoryId : '',
          title: question.title,
          description: typeof question.description === 'string' ? question.description : null,
          selectionMode: question.selectionMode === 'SINGLE' ? 'SINGLE' : 'MULTIPLE',
          options: Array.isArray(question.options) ? question.options : [],
        }))
      : [],
    selectedOptionIds: Array.isArray(raw.selectedOptionIds) ? raw.selectedOptionIds : [],
  };
}

export function displayStyle(
  question: Pick<PreferenceQuestion, 'id' | 'selectionMode'>,
): PreferenceDisplayStyle {
  if (TOGGLE_QUESTION_IDS.has(question.id)) {
    return 'toggles';
  }
  return question.selectionMode === 'SINGLE' ? 'cards-single' : 'cards-multiple';
}

export function toggleOption(
  selected: readonly string[],
  question: Pick<PreferenceQuestion, 'selectionMode' | 'options'>,
  optionId: string,
): string[] {
  if (question.selectionMode === 'SINGLE') {
    if (selected.includes(optionId)) {
      return selected.filter(id => id !== optionId);
    }
    const questionOptionIds = new Set(question.options.map(option => option.id));
    return [...selected.filter(id => !questionOptionIds.has(id)), optionId];
  }
  return selected.includes(optionId)
    ? selected.filter(id => id !== optionId)
    : [...selected, optionId];
}

export function groupByCategory(
  preferences: Pick<Preferences, 'categories' | 'questions'>,
): PreferenceCategoryGroup[] {
  const byCategory = new Map<string, PreferenceQuestion[]>();
  const knownIds = new Set(preferences.categories.map(category => category.id));
  const other: PreferenceQuestion[] = [];

  for (const question of preferences.questions) {
    if (knownIds.has(question.categoryId)) {
      const bucket = byCategory.get(question.categoryId);
      if (bucket) {
        bucket.push(question);
      } else {
        byCategory.set(question.categoryId, [question]);
      }
    } else {
      other.push(question);
    }
  }

  const groups: PreferenceCategoryGroup[] = [];
  for (const category of preferences.categories) {
    const questions = byCategory.get(category.id);
    if (questions && questions.length > 0) {
      groups.push({ category, questions });
    }
  }

  if (other.length > 0) {
    groups.push({ category: { id: 'other', title: 'Other' }, questions: other });
  }

  return groups;
}

export function selectedCount(
  selected: readonly string[],
  questions: readonly Pick<PreferenceQuestion, 'options'>[],
): number {
  const selectedSet = new Set(selected);
  let count = 0;
  for (const question of questions) {
    for (const option of question.options) {
      if (selectedSet.has(option.id)) {
        count += 1;
      }
    }
  }
  return count;
}

export function unsavedChangeCount(
  selected: readonly string[],
  saved: readonly string[],
): number {
  const selectedSet = new Set(selected);
  const savedSet = new Set(saved);
  let changes = 0;
  for (const id of selectedSet) {
    if (!savedSet.has(id)) {
      changes += 1;
    }
  }
  for (const id of savedSet) {
    if (!selectedSet.has(id)) {
      changes += 1;
    }
  }
  return changes;
}

export function isDirty(
  selected: readonly string[],
  saved: readonly string[],
): boolean {
  return unsavedChangeCount(selected, saved) > 0;
}

export function clearCategory(
  selected: readonly string[],
  questions: readonly Pick<PreferenceQuestion, 'options'>[],
): string[] {
  const categoryOptionIds = new Set<string>();
  for (const question of questions) {
    for (const option of question.options) {
      categoryOptionIds.add(option.id);
    }
  }
  return selected.filter(id => !categoryOptionIds.has(id));
}
