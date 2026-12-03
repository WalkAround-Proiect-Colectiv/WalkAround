import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, FileText, ImageIcon, RefreshCw, Video } from 'lucide-react-native';
import { getGroupChatImageUrl, getGroupChatMedia, type GroupChatMediaType, type GroupChatMessage } from '../api/groupChat';
import GroupChatDocumentCard from './GroupChatDocumentCard';
import GroupChatImagePreview, { type PreviewImage } from './GroupChatImagePreview';
import GroupChatVideoCard from './GroupChatVideoCard';
import GroupChatVideoPreview, { type PreviewVideo } from './GroupChatVideoPreview';

const BLUE = '#0065EB';
const tabs = [
  { type: 'IMAGE', label: 'Images', Icon: ImageIcon },
  { type: 'VIDEO', label: 'Videos', Icon: Video },
  { type: 'DOCUMENT', label: 'Documents', Icon: FileText },
] as const;

function MediaImage({ groupId, message, onPreview }: {
  groupId: string; message: GroupChatMessage; onPreview: (image: PreviewImage) => void;
}) {
  const [url, setUrl] = useState(message.image?.url ?? '');
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const attemptedRefresh = useRef(false);
  async function refresh() {
    if (busy) return;
    if (attemptedRefresh.current) { setFailed(true); return; }
    attemptedRefresh.current = true;
    setBusy(true);
    try { setUrl((await getGroupChatImageUrl(groupId, message.id)).url); setFailed(false); }
    catch { setFailed(true); }
    finally { setBusy(false); }
  }
  return <View style={styles.imageCard}>
    {failed ? <Pressable accessibilityRole="button" accessibilityLabel="Retry image" style={styles.imageFallback}
      onPress={() => { attemptedRefresh.current = false; void refresh(); }}>
      <RefreshCw size={22} color={BLUE} /><Text style={styles.meta}>Retry image</Text>
    </Pressable> : <Pressable accessibilityRole="button" accessibilityLabel={`Preview image from ${message.senderName}`}
      onPress={() => onPreview({ uri: url, width: message.image?.width ?? 1, height: message.image?.height ?? 1,
        groupId, messageId: message.id })}>
      <Image source={{ uri: url }} style={styles.thumbnail} resizeMode="cover" onError={() => { void refresh(); }} />
      {busy && <ActivityIndicator style={styles.imageLoading} color={BLUE} />}
    </Pressable>}
    <View style={styles.imageDetails}>
      <Text style={styles.sender} numberOfLines={1}>{message.senderName}</Text>
      <Text style={styles.meta}>{new Date(message.createdAt).toLocaleDateString()}</Text>
      {Boolean(message.body) && <Text style={styles.caption} numberOfLines={2}>{message.body}</Text>}
    </View>
  </View>;
}

export default function GroupChatMediaSection({ groupId, groupName, onClose }: {
  groupId: string; groupName: string; onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [type, setType] = useState<GroupChatMediaType>('IMAGE');
  const [items, setItems] = useState<GroupChatMessage[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreviewImage | null>(null);
  const [videoPreview, setVideoPreview] = useState<PreviewVideo | null>(null);
  const generation = useRef(0);
  const fetching = useRef(false);
  const lastRequestWasReset = useRef(true);

  async function load(reset: boolean, requestGeneration = generation.current) {
    if (fetching.current || (!reset && next === null)) return;
    fetching.current = true;
    lastRequestWasReset.current = reset;
    setLoading(true);
    setError(null);
    try {
      const page = await getGroupChatMedia(groupId, type, reset ? undefined : next!);
      if (requestGeneration !== generation.current) return;
      setItems(current => reset ? page.items : [...current, ...page.items.filter(item => !current.some(existing => existing.id === item.id))]);
      setNext(page.nextBeforeSequence);
    } catch (reason) {
      if (requestGeneration === generation.current) setError(reason instanceof Error ? reason.message : 'Could not load shared media.');
    } finally {
      if (requestGeneration === generation.current) { fetching.current = false; setLoading(false); }
    }
  }

  useEffect(() => {
    const current = ++generation.current;
    fetching.current = false;
    setItems([]);
    setNext(null);
    setPreview(null);
    setVideoPreview(null);
    void load(true, current);
    return () => { generation.current++; };
    // Each tab starts a new cursor; stale responses must not replace the active tab.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId, type]);

  const columns = type === 'IMAGE' ? (width >= 800 ? 3 : 2) : 1;
  const label = tabs.find(tab => tab.type === type)!.label.toLowerCase();
  return <Modal visible animationType="slide" onRequestClose={onClose}>
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, 12) }]}>
      <View style={styles.content}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back to conversation" onPress={onClose} style={styles.back}>
            <ArrowLeft size={22} color="#253043" />
          </Pressable>
          <View style={styles.heading}><Text style={styles.title}>Shared media</Text><Text style={styles.subtitle} numberOfLines={1}>{groupName}</Text></View>
          <Pressable accessibilityRole="button" accessibilityLabel="Refresh shared media" disabled={loading}
            onPress={() => { void load(true); }} style={styles.back}><RefreshCw size={20} color={BLUE} /></Pressable>
        </View>
        <View style={styles.tabs} accessibilityRole="tablist">
          {tabs.map(({ type: value, label: title, Icon }) => <Pressable key={value} accessibilityRole="tab"
            accessibilityState={{ selected: type === value }} onPress={() => setType(value)}
            style={[styles.tab, type === value && styles.activeTab]}>
            <Icon size={19} color={type === value ? '#fff' : BLUE} />
            <Text style={[styles.tabText, type === value && styles.activeTabText]}>{title}</Text>
          </Pressable>)}
        </View>
        <Text style={styles.order}>Newest first</Text>
        <FlatList key={`${type}-${columns}`} data={items} numColumns={columns} keyExtractor={item => item.id}
          style={styles.list} contentContainerStyle={styles.listContent} columnWrapperStyle={columns > 1 ? styles.columns : undefined}
          renderItem={({ item }) => <View style={columns > 1 ? [styles.gridItem, { maxWidth: columns === 3 ? '33.333%' : '50%' }] : styles.documentItem}>
            {type === 'IMAGE' ? <MediaImage groupId={groupId} message={item} onPreview={setPreview} />
              : <><Text style={styles.documentDate}>{new Date(item.createdAt).toLocaleDateString()}</Text>
                {type === 'VIDEO'
                  ? <GroupChatVideoCard groupId={groupId} message={item} own={false} onPreview={setVideoPreview} />
                  : <GroupChatDocumentCard groupId={groupId} message={item} own={false} />}</>}
          </View>}
          ListEmptyComponent={!loading && !error ? <View style={styles.empty}>
            {type === 'IMAGE' ? <ImageIcon size={38} color={BLUE} /> : type === 'VIDEO' ? <Video size={38} color={BLUE} /> : <FileText size={38} color={BLUE} />}
            <Text style={styles.emptyTitle}>No {label} yet</Text>
            <Text style={styles.emptyText}>Send {label} in the conversation to see them here.</Text>
          </View> : undefined}
          ListFooterComponent={<View style={styles.footer}>
            {loading && <ActivityIndicator accessibilityLabel="Loading shared media" color={BLUE} />}
            {error && <><Text accessibilityRole="alert" style={styles.error}>{error}</Text>
              <Pressable accessibilityRole="button" onPress={() => { void load(lastRequestWasReset.current); }} style={styles.loadMore}><Text style={styles.loadMoreText}>Try again</Text></Pressable></>}
            {!loading && !error && next !== null && <Pressable accessibilityRole="button" onPress={() => { void load(false); }} style={styles.loadMore}>
              <Text style={styles.loadMoreText}>Load more {label}</Text>
            </Pressable>}
          </View>} />
      </View>
      <GroupChatImagePreview key={`image-${preview?.messageId ?? 'none'}`}
        image={preview} onClose={() => setPreview(null)} />
      <GroupChatVideoPreview key={`video-${videoPreview?.messageId ?? 'none'}`}
        video={videoPreview} onClose={() => setVideoPreview(null)} />
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F6F8FC' },
  content: { flex: 1, width: '100%', maxWidth: 960, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  back: { width: 44, height: 44, borderRadius: 14, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  heading: { flex: 1, minWidth: 0 },
  title: { fontSize: 21, fontWeight: '800', color: '#253043' },
  subtitle: { fontSize: 12, color: '#65758B', marginTop: 3 },
  tabs: { flexDirection: 'row', gap: 8, paddingHorizontal: 16 },
  tab: { flex: 1, minHeight: 60, borderRadius: 14, backgroundColor: '#EAF3FF', alignItems: 'center', justifyContent: 'center', gap: 4 },
  activeTab: { backgroundColor: BLUE },
  tabText: { color: BLUE, fontSize: 12, fontWeight: '700' },
  activeTabText: { color: '#fff' },
  order: { color: '#65758B', fontSize: 12, paddingHorizontal: 18, paddingVertical: 14 },
  list: { flex: 1 },
  listContent: { paddingHorizontal: 16, paddingBottom: 16 },
  columns: { gap: 12 },
  gridItem: { flex: 1, maxWidth: '50%', marginBottom: 12 },
  documentItem: { marginBottom: 16, gap: 6 },
  documentDate: { color: '#65758B', fontSize: 11 },
  imageCard: { borderRadius: 16, overflow: 'hidden', backgroundColor: '#fff', borderWidth: 1, borderColor: '#E3EAF3' },
  thumbnail: { width: '100%', aspectRatio: 1, backgroundColor: '#E3EAF3' },
  imageFallback: { width: '100%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  imageLoading: { position: 'absolute', left: 0, right: 0, top: '45%' },
  imageDetails: { padding: 10, gap: 4 },
  sender: { color: '#23012C', fontSize: 12, fontWeight: '700' },
  meta: { fontSize: 11, color: '#65758B' },
  caption: { color: '#253043', fontSize: 12 },
  empty: { alignItems: 'center', paddingVertical: 60, gap: 12 },
  emptyTitle: { color: '#253043', fontSize: 18, fontWeight: '700' },
  emptyText: { color: '#65758B', fontSize: 13, textAlign: 'center', maxWidth: 280, lineHeight: 20 },
  footer: { alignItems: 'center', paddingVertical: 16, gap: 12 },
  error: { color: '#C51B2D', fontSize: 13, textAlign: 'center' },
  loadMore: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 20, borderRadius: 12, backgroundColor: '#EAF3FF' },
  loadMoreText: { color: BLUE, fontSize: 13, fontWeight: '700' },
});
