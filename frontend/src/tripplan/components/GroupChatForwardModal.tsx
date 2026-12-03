import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator, Modal, Pressable, ScrollView,
  StyleSheet, Text, TextInput, View,
} from 'react-native';
import { Check, Forward, MessageCircle, Search, X } from 'lucide-react-native';
import * as Crypto from 'expo-crypto';
import { forwardGroupChatMessage, type GroupChatMessage } from '../api/groupChat';
import { listTripGroups, type CreatedTripGroup } from '../api/tripGroups';
import GroupPicture from './GroupPicture';

const BLUE = '#0065EB';

interface Props {
  sourceGroupId: string;
  message: GroupChatMessage;
  onClose: () => void;
  onForwardedToCurrentGroup?: (saved: GroupChatMessage) => void;
}

function messagePreview(message: GroupChatMessage): string {
  if (message.body.trim()) return message.body.trim();
  switch (message.messageType) {
    case 'IMAGE': return 'Photo';
    case 'VIDEO': return 'Video';
    case 'DOCUMENT': return message.document?.fileName ?? 'Document';
    case 'LOCATION': return message.location?.title || 'Shared location';
    default: return 'Message';
  }
}

export default function GroupChatForwardModal({
  sourceGroupId, message, onClose, onForwardedToCurrentGroup,
}: Props) {
  const [groups, setGroups] = useState<CreatedTripGroup[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    listTripGroups()
      .then((items) => {
        if (!active) return;
        const sorted = [...items].sort((a, b) => {
          if (a.id === sourceGroupId) return 1;
          if (b.id === sourceGroupId) return -1;
          return a.name.localeCompare(b.name);
        });
        setGroups(sorted);
      })
      .catch((reason) => {
        if (active) setError(reason instanceof Error ? reason.message : 'Could not load your groups.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [sourceGroupId]);

  const filteredGroups = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return groups;
    return groups.filter((group) => group.name.toLowerCase().includes(trimmed));
  }, [groups, query]);

  function toggleGroup(groupId: string) {
    if (sending) return;
    setSelectedIds((current) =>
      current.includes(groupId)
        ? current.filter((id) => id !== groupId)
        : [...current, groupId],
    );
  }

  async function submitForward() {
    if (sending || selectedIds.length === 0) return;
    setSending(true);
    setError(null);
    const results = await Promise.allSettled(
      selectedIds.map((targetGroupId) =>
        forwardGroupChatMessage(targetGroupId, Crypto.randomUUID(), sourceGroupId, message.id),
      ),
    );
    const failedTargets: string[] = [];
    results.forEach((result, index) => {
      const targetId = selectedIds[index];
      if (result.status === 'fulfilled') {
        if (targetId === sourceGroupId) {
          onForwardedToCurrentGroup?.(result.value);
        }
      } else {
        failedTargets.push(targetId);
      }
    });
    setSending(false);
    if (failedTargets.length === 0) {
      onClose();
      return;
    }
    setSelectedIds(failedTargets);
    setError(
      failedTargets.length === selectedIds.length
        ? 'Could not forward the message. Please try again.'
        : `Forwarded to ${selectedIds.length - failedTargets.length} group(s), but ${failedTargets.length} failed.`,
    );
  }

  return (
    <Modal visible animationType="fade" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={sending ? undefined : onClose} />
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Forward size={19} color={BLUE} />
            <Text style={styles.title}>Forward message</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close forward modal"
              disabled={sending}
              onPress={onClose}
              style={styles.closeButton}
            >
              <X size={20} color="#65758B" />
            </Pressable>
          </View>

          <View style={styles.previewBox}>
            <Text style={styles.previewLabel}>From {message.senderName}</Text>
            <Text style={styles.previewText} numberOfLines={2}>{messagePreview(message)}</Text>
          </View>

          <View style={styles.searchBox}>
            <Search size={16} color="#78869A" />
            <TextInput
              accessibilityLabel="Search groups"
              placeholder="Search your groups…"
              placeholderTextColor="#8A96A6"
              value={query}
              onChangeText={setQuery}
              style={styles.searchInput}
            />
          </View>

          {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}

          {loading ? (
            <View style={styles.centerState}>
              <ActivityIndicator color={BLUE} />
            </View>
          ) : filteredGroups.length === 0 ? (
            <View style={styles.centerState}>
              <Text style={styles.emptyText}>
                {groups.length === 0 ? 'You have not joined any groups yet.' : 'No matching groups.'}
              </Text>
            </View>
          ) : (
            <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
              {filteredGroups.map((group) => {
                const selected = selectedIds.includes(group.id);
                return (
                  <Pressable
                    key={group.id}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: selected }}
                    disabled={sending}
                    onPress={() => toggleGroup(group.id)}
                    style={[styles.groupRow, selected && styles.groupRowSelected]}
                  >
                    {group.pictureUrl
                      ? <GroupPicture groupId={group.id} size={40} />
                      : <View style={styles.groupIcon}><MessageCircle size={19} color={BLUE} /></View>}
                    <View style={styles.groupInfo}>
                      <Text style={styles.groupName} numberOfLines={1}>{group.name}</Text>
                      {group.id === sourceGroupId && (
                        <Text style={styles.currentBadge}>Current group</Text>
                      )}
                    </View>
                    <View style={[styles.checkbox, selected && styles.checkboxSelected]}>
                      {selected && <Check size={14} color="#fff" />}
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          <View style={styles.footer}>
            <Pressable
              accessibilityRole="button"
              disabled={sending}
              onPress={onClose}
              style={styles.cancelButton}
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={sending || selectedIds.length === 0}
              onPress={() => { void submitForward(); }}
              style={[styles.sendButton, (sending || selectedIds.length === 0) && styles.disabled]}
            >
              {sending
                ? <ActivityIndicator size="small" color="#fff" />
                : <>
                    <Forward size={16} color="#fff" />
                    <Text style={styles.sendText}>
                      {selectedIds.length > 0 ? `Forward (${selectedIds.length})` : 'Forward'}
                    </Text>
                  </>}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(20, 36, 63, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  sheet: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '82%',
    backgroundColor: '#fff',
    borderRadius: 22,
    padding: 16,
    gap: 12,
    shadowColor: '#14243f',
    shadowOpacity: 0.2,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1, fontSize: 17, fontWeight: '800', color: '#202632' },
  closeButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  previewBox: {
    backgroundColor: '#F5F8FF',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderLeftWidth: 3,
    borderLeftColor: BLUE,
    gap: 2,
  },
  previewLabel: { fontSize: 11, fontWeight: '700', color: BLUE },
  previewText: { fontSize: 13, color: '#253043' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F5F7FB',
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 42,
  },
  searchInput: { flex: 1, fontSize: 14, color: '#202632', outlineWidth: 0 },
  list: { flexGrow: 0, maxHeight: 280 },
  listContent: { gap: 8 },
  groupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E7ECF4',
    backgroundColor: '#fff',
  },
  groupRowSelected: { borderColor: BLUE, backgroundColor: '#F3F8FF' },
  groupIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: '#E3EFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupInfo: { flex: 1, minWidth: 0 },
  groupName: { fontSize: 14, fontWeight: '700', color: '#202632' },
  currentBadge: { fontSize: 11, color: '#78869A', marginTop: 1 },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: '#B8C4D4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxSelected: { backgroundColor: BLUE, borderColor: BLUE },
  centerState: { paddingVertical: 28, alignItems: 'center' },
  emptyText: { color: '#78869A', fontSize: 13 },
  error: { color: '#C51B2D', fontSize: 12 },
  footer: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, paddingTop: 4 },
  cancelButton: {
    minHeight: 42,
    paddingHorizontal: 14,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F3F6FA',
  },
  cancelText: { color: '#46566D', fontSize: 13, fontWeight: '700' },
  sendButton: {
    minHeight: 42,
    paddingHorizontal: 16,
    borderRadius: 12,
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: BLUE,
  },
  sendText: { color: '#fff', fontSize: 13, fontWeight: '800' },
  disabled: { opacity: 0.5 },
});