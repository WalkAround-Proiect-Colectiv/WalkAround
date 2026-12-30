import { Pressable, StyleSheet, View } from 'react-native';
import { ExternalLink, Ticket } from 'lucide-react-native';
import type { TicketLinkGroups } from '../../details';
import { isSafeLink } from '../../format';
import { Text } from '../../../theme/typography';
import { colors, fonts, MIN_TOUCH, radii, shadows } from '../../../theme/tokens';

const BLUE = colors.primary;
const INK = colors.ink;
const MUTED = colors.ink2;

export interface TicketLinksProps {
  ticketGroups: TicketLinkGroups;
  eventUrl: string | null;
  venueUrl: string | null;
  onOpenLink(url: string): void;
}

export default function TicketLinks({
  ticketGroups,
  eventUrl,
  venueUrl,
  onOpenLink,
}: TicketLinksProps) {
  const { buy, info } = ticketGroups;
  const fallbackUrl = isSafeLink(venueUrl)
    ? venueUrl
    : isSafeLink(eventUrl)
      ? eventUrl
      : null;

  return (
    <View style={styles.card}>
      <Text style={styles.heading}>Tickets & links</Text>

      {buy.map(ticket => {
        const label = `Buy tickets${ticket.source ? ` · ${ticket.source}` : ''}`;
        return (
          <Pressable
            key={ticket.url}
            accessibilityRole="link"
            accessibilityLabel={label}
            onPress={() => onOpenLink(ticket.url)}
            style={styles.buyButton}
          >
            <Ticket size={18} color={colors.onPrimary} />
            <Text style={styles.buyButtonText}>{label}</Text>
            <ExternalLink size={16} color={colors.onPrimary} />
          </Pressable>
        );
      })}

      {info.map(ticket => {
        const label = `More info${ticket.source ? ` · ${ticket.source}` : ''}`;
        return (
          <Pressable
            key={ticket.url}
            accessibilityRole="link"
            accessibilityLabel={label}
            onPress={() => onOpenLink(ticket.url)}
            style={styles.infoRow}
          >
            <ExternalLink size={16} color={BLUE} />
            <Text style={styles.infoRowText}>{label}</Text>
          </Pressable>
        );
      })}

      {buy.length === 0 && info.length === 0 && (
        <View style={styles.emptyBlock}>
          <Text style={styles.emptyText}>
            No ticket links found. Check the venue&apos;s website.
          </Text>
          {fallbackUrl && (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel="Open event or venue website"
              onPress={() => onOpenLink(fallbackUrl)}
              style={styles.infoRow}
            >
              <ExternalLink size={16} color={BLUE} />
              <Text style={styles.infoRowText}>Visit official page</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.tint2,
    borderRadius: radii.card,
    borderCurve: 'continuous',
    padding: 20,
    gap: 12,
    boxShadow: shadows.s1,
  },
  heading: { color: INK, fontFamily: fonts.display, fontSize: 22, lineHeight: 28 },
  buyButton: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: BLUE,
    borderRadius: radii.pill,
    paddingHorizontal: 20,
    paddingVertical: 11,
    boxShadow: shadows.float,
  },
  buyButtonText: { color: colors.onPrimary, fontSize: 15.5, fontWeight: '700', flexShrink: 1 },
  infoRow: {
    minHeight: MIN_TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
  },
  infoRowText: { color: BLUE, fontSize: 14.5, fontWeight: '700', flexShrink: 1 },
  emptyBlock: { gap: 10 },
  emptyText: { color: MUTED, fontSize: 15, lineHeight: 21 },
});
