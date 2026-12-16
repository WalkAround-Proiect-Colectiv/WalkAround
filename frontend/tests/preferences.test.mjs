import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  TOGGLE_QUESTION_IDS,
  clearCategory,
  displayStyle,
  groupByCategory,
  isDirty,
  normalizePreferences,
  selectedCount,
  toggleOption,
  unsavedChangeCount,
} from '../src/preferences/selection.ts';

const multipleQuestion = {
  id: 'trip_transport',
  categoryId: 'trips',
  title: 'How do you prefer to travel between cities?',
  description: null,
  selectionMode: 'MULTIPLE',
  options: [
    { id: 'trip_transport.plane', label: 'Plane' },
    { id: 'trip_transport.train', label: 'Train' },
    { id: 'trip_transport.bus', label: 'Bus' },
  ],
};

const singleQuestion = {
  id: 'trip_budget',
  categoryId: 'trips',
  title: 'What is your usual travel budget?',
  description: null,
  selectionMode: 'SINGLE',
  options: [
    { id: 'trip_budget.budget', label: 'Budget / economy' },
    { id: 'trip_budget.mid_range', label: 'Mid-range' },
    { id: 'trip_budget.comfort', label: 'Comfort / upscale' },
  ],
};

test('toggleOption adds and removes options for MULTIPLE questions', () => {
  const afterAdd = toggleOption(['hobbies.walking'], multipleQuestion, 'trip_transport.train');
  assert.deepEqual(afterAdd, ['hobbies.walking', 'trip_transport.train']);

  const afterRemove = toggleOption(afterAdd, multipleQuestion, 'trip_transport.train');
  assert.deepEqual(afterRemove, ['hobbies.walking']);
});

test('toggleOption replaces selection, taps again to clear, and preserves other questions for SINGLE', () => {
  const initial = ['hobbies.walking', 'trip_budget.budget'];

  const replaced = toggleOption(initial, singleQuestion, 'trip_budget.comfort');
  assert.deepEqual(replaced, ['hobbies.walking', 'trip_budget.comfort']);

  const cleared = toggleOption(replaced, singleQuestion, 'trip_budget.comfort');
  assert.deepEqual(cleared, ['hobbies.walking']);
});

test('groupByCategory preserves order, drops empty categories, and routes unknown categories to Other', () => {
  const groups = groupByCategory({
    categories: [
      { id: 'empty', title: 'Empty' },
      { id: 'trips', title: 'Trips' },
      { id: 'activities', title: 'Activities' },
    ],
    questions: [
      { ...multipleQuestion, categoryId: 'trips' },
      { ...singleQuestion, categoryId: 'trips' },
      {
        id: 'hobbies',
        categoryId: 'activities',
        title: 'Hobbies',
        description: null,
        selectionMode: 'MULTIPLE',
        options: [],
      },
      {
        id: 'legacy',
        categoryId: 'missing_category',
        title: 'Legacy',
        description: null,
        selectionMode: 'MULTIPLE',
        options: [],
      },
    ],
  });

  assert.deepEqual(
    groups.map(group => group.category.id),
    ['trips', 'activities', 'other'],
  );
  assert.deepEqual(
    groups[0].questions.map(question => question.id),
    ['trip_transport', 'trip_budget'],
  );
  assert.equal(groups[2].category.title, 'Other');
  assert.deepEqual(
    groups[2].questions.map(question => question.id),
    ['legacy'],
  );
});

test('displayStyle returns toggles for TOGGLE_QUESTION_IDS and card variants otherwise', () => {
  assert.ok(TOGGLE_QUESTION_IDS.has('safety_routes'));
  assert.ok(TOGGLE_QUESTION_IDS.has('accessibility'));

  assert.equal(displayStyle({ id: 'safety_routes', selectionMode: 'MULTIPLE' }), 'toggles');
  assert.equal(displayStyle({ id: 'accessibility', selectionMode: 'MULTIPLE' }), 'toggles');
  assert.equal(displayStyle({ id: 'trip_budget', selectionMode: 'SINGLE' }), 'cards-single');
  assert.equal(displayStyle({ id: 'trip_transport', selectionMode: 'MULTIPLE' }), 'cards-multiple');
});

test('isDirty and unsavedChangeCount are order-insensitive and count symmetric difference', () => {
  assert.equal(isDirty(['a', 'b'], ['b', 'a']), false);
  assert.equal(unsavedChangeCount(['a', 'b'], ['b', 'a']), 0);

  assert.equal(isDirty(['a', 'c'], ['a', 'b']), true);
  assert.equal(unsavedChangeCount(['a', 'c'], ['a', 'b']), 2);
});

test('selectedCount and clearCategory operate only on the given questions', () => {
  const selected = ['trip_transport.plane', 'trip_budget.budget', 'hobbies.walking'];
  assert.equal(selectedCount(selected, [multipleQuestion, singleQuestion]), 2);

  const cleared = clearCategory(selected, [multipleQuestion, singleQuestion]);
  assert.deepEqual(cleared, ['hobbies.walking']);
});

test('normalizePreferences supplies safe defaults for missing fields and preserves valid values', () => {
  const normalized = normalizePreferences({
    questions: [
      { id: 'q1', title: 'Question 1' },
      {
        id: 'q2',
        categoryId: 'trips',
        title: 'Question 2',
        description: 'Helper text',
        selectionMode: 'SINGLE',
        options: [{ id: 'q2.a', label: 'A' }],
      },
    ],
  });

  assert.deepEqual(normalized.categories, []);
  assert.deepEqual(normalized.selectedOptionIds, []);
  assert.deepEqual(normalized.questions[0], {
    id: 'q1',
    categoryId: '',
    title: 'Question 1',
    description: null,
    selectionMode: 'MULTIPLE',
    options: [],
  });
  assert.deepEqual(normalized.questions[1], {
    id: 'q2',
    categoryId: 'trips',
    title: 'Question 2',
    description: 'Helper text',
    selectionMode: 'SINGLE',
    options: [{ id: 'q2.a', label: 'A' }],
  });
});
