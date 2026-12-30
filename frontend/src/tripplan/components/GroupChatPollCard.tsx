import { Pressable, StyleSheet, View } from 'react-native';
import { Check, ListChecks, LockKeyhole } from 'lucide-react-native';
import type { GroupChatMessage } from '../api/groupChat';
import GroupChatQuote from './GroupChatQuote';
import { colors, radii, shadows } from '../../theme/tokens';
import { Text } from '../../theme/typography';

interface Props {
  message: GroupChatMessage;
  own: boolean;
  busy: boolean;
  onVote: (optionId: string) => void;
  onClose: () => void;
}

export default function GroupChatPollCard({ message, own, busy, onVote, onClose }: Props) {
  const poll = message.poll;
  if (!poll) return null;
  const total = poll.options.reduce((sum, option) => sum + option.votes, 0);
  const closed = Boolean(poll.closedAt);
  const canVote = !closed && !busy;
  const voteHint = closed ? '' : poll.selectedOptionId
    ? ' · Tap another choice to change your vote'
    : ' · Choose one';

  return <View style={styles.card}>
    <View style={styles.eyebrow}>
      <ListChecks size={15} color={colors.primary} />
      <Text style={styles.eyebrowText}>GROUP POLL</Text>
      {closed && <View style={styles.closedBadge}><LockKeyhole size={11} color={colors.warnInk} />
        <Text style={styles.closedText}>Closed</Text></View>}
    </View>
    {!own && <Text style={styles.sender}>{message.senderName}</Text>}
    <GroupChatQuote reply={message.replyTo} />
    <Text style={styles.question}>{message.body}</Text>
    <View style={styles.options}>
      {poll.options.map((option) => {
        const selected = poll.selectedOptionId === option.id;
        const canSelect = canVote && !selected;
        const percent = total ? Math.round(option.votes / total * 100) : 0;
        const progressWidth: `${number}%` = `${percent}%`;
        return <Pressable key={option.id} accessibilityRole="button"
          accessibilityLabel={`${option.label}, ${option.votes} votes`}
          accessibilityState={{ selected, disabled: !canSelect }} disabled={!canSelect}
          onPress={() => onVote(option.id)} style={[styles.option, selected && styles.selectedOption]}>
          <View style={[styles.progress, { width: progressWidth }]} />
          <View style={styles.optionContent}>
            <Text style={[styles.optionLabel, selected && styles.selectedLabel]} numberOfLines={2}>
              {option.label}
            </Text>
            <View style={styles.countRow}>
              {selected && <Check size={13} color={colors.primary} />}
              <Text style={styles.count}>{option.votes} · {percent}%</Text>
            </View>
          </View>
        </Pressable>;
      })}
    </View>
    <View style={styles.footer}>
      <Text style={styles.footerText}>{total} {total === 1 ? 'vote' : 'votes'}
        {voteHint}
        {' · '}{new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
      </Text>
      {own && !closed && <Pressable accessibilityRole="button" disabled={busy} onPress={onClose}>
        <Text style={styles.closeText}>{busy ? 'Working…' : 'Close poll'}</Text>
      </Pressable>}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  card: { width: '100%', maxWidth: 450, alignSelf: 'center', padding: 18,
    borderRadius: radii.card, borderCurve: 'continuous', backgroundColor: colors.surface, gap: 12, boxShadow: shadows.s1 },
  eyebrow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  eyebrowText: { color: colors.primary, fontSize: 11, fontWeight: '800', letterSpacing: 0.8, flex: 1 },
  closedBadge: { flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: colors.warnBg, paddingHorizontal: 9, paddingVertical: 4, borderRadius: radii.pill },
  closedText: { color: colors.warnInk, fontSize: 11, fontWeight: '700' },
  sender: { color: colors.routeStrong, fontSize: 11.5, fontWeight: '800' },
  question: { color: colors.ink, fontSize: 16, fontWeight: '800', lineHeight: 22 },
  options: { gap: 8 },
  option: { overflow: 'hidden', minHeight: 44, borderRadius: radii.input, borderCurve: 'continuous',
    borderWidth: 1.5, borderColor: 'transparent', backgroundColor: colors.surface2 },
  selectedOption: { borderColor: colors.primary },
  progress: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: colors.primarySoft },
  optionContent: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 14, gap: 7 },
  optionLabel: { flex: 1, color: colors.ink, fontSize: 13.5, fontWeight: '600' },
  selectedLabel: { color: colors.ink, fontWeight: '800' },
  countRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  count: { color: colors.ink2, fontSize: 11.5, fontWeight: '700' },
  footer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  footerText: { color: colors.ink3, fontSize: 11.5 },
  closeText: { color: colors.danger, fontSize: 12, fontWeight: '800', paddingVertical: 12 },
});
