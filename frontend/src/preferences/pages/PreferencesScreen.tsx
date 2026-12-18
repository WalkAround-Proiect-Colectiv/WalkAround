import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Check, SlidersHorizontal, X } from 'lucide-react-native';
import { authColors as colors } from '../../auth/components/AuthLayout';
import { useSession } from '../../login/components/SessionProvider';
import { getPreferences, savePreferences, type PreferenceQuestion, type Preferences } from '../api/preferences';
import { PreferenceCategoryChipBar } from '../components/PreferenceCategoryChipBar';
import { PreferenceCategorySection } from '../components/PreferenceCategorySection';
import { clearCategory, groupByCategory, isDirty, toggleOption, unsavedChangeCount } from '../selection';

export default function PreferencesScreen() {
  const { session } = useSession();
  return <PreferencesContent key={session?.user.id} />;
}

function PreferencesContent() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [preferences, setPreferences] = useState<Preferences | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const scrollViewRef = useRef<ScrollViewInstance>(null);
  const sectionsTopYRef = useRef(0);
  const sectionOffsetsRef = useRef<Record<string, number>>({});
  const pendingScrollIdRef = useRef<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const groups = useMemo(() => (preferences ? groupByCategory(preferences) : []), [preferences]);
  const optionToQuestion = useMemo(() => {
    const map = new Map<string, PreferenceQuestion>();
    if (!preferences) return map;
    for (const question of preferences.questions) {
      for (const option of question.options) {
        map.set(option.id, question);
      }
    }
    return map;
  }, [preferences]);

  const dirty = preferences !== null && isDirty(selected, preferences.selectedOptionIds);
  const changeCount = preferences ? unsavedChangeCount(selected, preferences.selectedOptionIds) : 0;
  const allExpanded = groups.length > 0 && groups.every(group => expandedIds.has(group.category.id));

  useEffect(() => {
    let active = true;
    getPreferences()
      .then(result => {
        if (!active) return;
        setPreferences(result);
        setSelected(result.selectedOptionIds);
        const initialGroups = groupByCategory(result);
        const firstId = initialGroups.length > 0 ? initialGroups[0].category.id : null;
        setExpandedIds(firstId ? new Set([firstId]) : new Set());
        setActiveCategoryId(firstId);
      })
      .catch(reason => {
        if (active) setError(reason instanceof Error ? reason.message : 'Could not load your preferences.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  function leave() {
    if (saving.current) return;
    if (dirty) setConfirmLeave(true);
    else router.replace('/account');
  }

  function toggle(id: string) {
    if (saving.current) return;
    const question = optionToQuestion.get(id);
    if (!question) return;
    setSelected(current => toggleOption(current, question, id));
    setSaved(false);
    setError(null);
  }

  const scrollToCategory = useCallback((categoryId: string) => {
    const offset = sectionOffsetsRef.current[categoryId];
    if (offset === undefined) return;
    scrollViewRef.current?.scrollTo({
      y: Math.max(0, sectionsTopYRef.current + offset - 12),
      animated: true,
    });
    pendingScrollIdRef.current = null;
  }, []);

  useEffect(() => {
    const targetId = pendingScrollIdRef.current;
    if (!targetId) return;
    const frame = requestAnimationFrame(() => scrollToCategory(targetId));
    return () => cancelAnimationFrame(frame);
  }, [expandedIds, scrollToCategory]);

  function toggleExpand(categoryId: string) {
    setExpandedIds(current => {
      const next = new Set(current);
      if (next.has(categoryId)) {
        next.delete(categoryId);
      } else {
        next.add(categoryId);
        setActiveCategoryId(categoryId);
      }
      return next;
    });
  }

  function jumpToCategory(categoryId: string) {
    setActiveCategoryId(categoryId);
    pendingScrollIdRef.current = categoryId;
    if (expandedIds.has(categoryId)) {
      requestAnimationFrame(() => scrollToCategory(categoryId));
      return;
    }
    setExpandedIds(current => {
      const next = new Set(current);
      next.add(categoryId);
      return next;
    });
  }

  function toggleExpandAll() {
    if (allExpanded) {
      setExpandedIds(new Set());
    } else {
      setExpandedIds(new Set(groups.map(group => group.category.id)));
    }
  }

  function clearSection(questions: PreferenceQuestion[]) {
    if (saving.current) return;
    setSelected(current => clearCategory(current, questions));
    setSaved(false);
    setError(null);
  }

  function cancel() {
    if (saving.current || !preferences) return;
    setSelected(preferences.selectedOptionIds);
    setSaved(false);
    setError(null);
  }

  async function save() {
    if (saving.current || !dirty) return;
    saving.current = true;
    setBusy(true);
    setSaved(false);
    setError(null);
    try {
      const result = await savePreferences(selected);
      setPreferences(result);
      setSelected(result.selectedOptionIds);
      setSaved(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save your preferences. Please try again.');
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return <View style={[styles.screen, { paddingTop: insets.top }]}>
    <StatusBar style="dark" />
    <View style={styles.panel}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back to account" disabled={busy} onPress={leave} style={styles.iconButton}><ArrowLeft size={24} color={colors.text} /></Pressable>
        <Text accessibilityRole="header" style={styles.heading}>Preferences</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Close preferences" disabled={busy} onPress={leave} style={styles.iconButton}><X size={24} color={colors.text} /></Pressable>
      </View>
      {!loading && preferences && groups.length > 1 && (
        <PreferenceCategoryChipBar
          groups={groups}
          selected={selected}
          activeCategoryId={activeCategoryId}
          onSelectCategory={jumpToCategory}
        />
      )}
      <ScrollView ref={scrollViewRef} contentContainerStyle={styles.content}>
        {loading ? <ActivityIndicator color={colors.primary} accessibilityLabel="Loading preferences" /> : !preferences ? <>
          <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
          <Pressable accessibilityRole="button" onPress={() => { setLoading(true); setError(null); setAttempt(value => value + 1); }} style={styles.primary}><Text style={styles.primaryText}>Retry</Text></Pressable>
        </> : <>
          <View style={styles.intro}>
            <View style={styles.introIcon}><SlidersHorizontal size={30} color={colors.primary} /></View>
            <Text accessibilityRole="header" style={styles.title}>Your interests</Text>
            <Text style={styles.description}>Choose what you enjoy. All questions are optional, and you can change your answers anytime.</Text>
          </View>
          {groups.length === 0 && <Text style={styles.description}>No preference questions are available yet.</Text>}
          {groups.length > 1 && (
            <View style={styles.toolbar}>
              <Pressable accessibilityRole="button" onPress={toggleExpandAll} style={styles.expandAllButton}>
                <Text style={styles.link}>{allExpanded ? 'Collapse all' : 'Expand all'}</Text>
              </Pressable>
            </View>
          )}
          <View
            style={styles.sections}
            onLayout={event => {
              sectionsTopYRef.current = event.nativeEvent.layout.y;
            }}
          >
            {groups.map(group => (
              <View
                key={group.category.id}
                onLayout={event => {
                  sectionOffsetsRef.current[group.category.id] = event.nativeEvent.layout.y;
                  if (pendingScrollIdRef.current === group.category.id) {
                    scrollToCategory(group.category.id);
                  }
                }}
              >
                <PreferenceCategorySection
                  category={group.category}
                  questions={group.questions}
                  selected={selected}
                  expanded={expandedIds.has(group.category.id)}
                  disabled={busy}
                  onToggleExpand={() => toggleExpand(group.category.id)}
                  onToggleOption={toggle}
                  onClearCategory={() => clearSection(group.questions)}
                />
              </View>
            ))}
          </View>
          <Pressable accessibilityRole="button" disabled={busy || selected.length === 0} onPress={() => { setSelected([]); setSaved(false); setError(null); }} style={[styles.clearButton, (busy || selected.length === 0) && styles.disabled]}>
            <Text style={styles.link}>Clear selections</Text>
          </Pressable>
        </>}
      </ScrollView>
      {preferences && <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        {error && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
        {saved && <View accessibilityLiveRegion="polite" style={styles.success}><Check size={18} color={colors.primary} /><Text style={styles.link}>Preferences saved.</Text></View>}
        {dirty && <Text style={styles.dirtyHint}>{changeCount} unsaved {changeCount === 1 ? 'change' : 'changes'}</Text>}
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" disabled={busy || !dirty} onPress={cancel} style={[styles.cancel, (busy || !dirty) && styles.disabled]}><Text style={styles.link}>Cancel</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy || !dirty, busy }} disabled={busy || !dirty} onPress={() => void save()} style={[styles.primary, (busy || !dirty) && styles.disabled]}>
            {busy && <ActivityIndicator color="#fff" />}
            <Text style={styles.primaryText}>{busy ? 'Saving…' : 'Save preferences'}</Text>
          </Pressable>
        </View>
      </View>}
    </View>
    <Modal transparent visible={confirmLeave} animationType="fade" onRequestClose={() => setConfirmLeave(false)}>
      <View style={styles.backdrop}><View style={styles.dialog}>
        <Text accessibilityRole="header" style={styles.heading}>Discard your changes?</Text>
        <Text style={styles.description}>Your unsaved selections will be lost.</Text>
        <Pressable accessibilityRole="button" onPress={() => setConfirmLeave(false)} style={styles.primary}><Text style={styles.primaryText}>Keep editing</Text></Pressable>
        <Pressable accessibilityRole="button" onPress={() => { setConfirmLeave(false); router.replace('/account'); }} style={styles.clearButton}><Text style={styles.discard}>Discard changes</Text></Pressable>
      </View></View>
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, alignItems: 'center' },
  panel: { flex: 1, width: '100%', maxWidth: 560, backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12, borderBottomWidth: 1, borderColor: '#eef0f3' },
  heading: { fontSize: 20, fontWeight: '700', color: colors.text },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  content: { padding: 20, gap: 20 },
  intro: { alignItems: 'center', gap: 12 },
  introIcon: { width: 64, height: 64, borderRadius: 20, backgroundColor: colors.blueTint, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 26, fontWeight: '700', color: colors.text },
  description: { fontSize: 15, lineHeight: 23, color: colors.muted, textAlign: 'center' },
  toolbar: { flexDirection: 'row', justifyContent: 'flex-end' },
  expandAllButton: { paddingVertical: 6, paddingHorizontal: 8 },
  sections: { gap: 12 },
  disabled: { opacity: 0.5 },
  clearButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center', padding: 10 },
  link: { color: colors.primary, fontSize: 15, fontWeight: '600' },
  footer: { padding: 16, borderTopWidth: 1, borderColor: colors.border, gap: 12 },
  dirtyHint: { fontSize: 13, fontWeight: '600', color: colors.muted, textAlign: 'center' },
  actions: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 },
  primary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 14, backgroundColor: colors.primary },
  primaryText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  cancel: { minHeight: 48, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 18, borderRadius: 14, borderWidth: 1, borderColor: colors.border },
  success: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  error: { color: '#a60000', backgroundColor: '#fff5f5', padding: 12, borderRadius: 12, fontSize: 14, lineHeight: 21 },
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,0.35)' },
  dialog: { width: '100%', maxWidth: 380, padding: 24, gap: 20, backgroundColor: '#fff', borderRadius: 24 },
  discard: { color: '#a60000', fontSize: 15, fontWeight: '600' },
});
