import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { BedDouble, CalendarDays, ExternalLink, MapPin, Star } from 'lucide-react-native';
import type { AccommodationOffer } from '../api/tripPlanning';
import { colors, radii, shadows } from '../../theme/tokens';
import { Text } from '../../theme/typography';

const BLUE = colors.primary;
const INK = colors.ink;

function priceLabel(amount: number, currency: string): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency', currency: currency || 'EUR', maximumFractionDigits: 2,
  }).format(amount);
}

function dateLabel(value: string): string {
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function AccommodationOfferCard({ offer, index, adults }: {
  offer: AccommodationOffer; index: number; adults: number;
}) {
  const [linkError, setLinkError] = useState<string | null>(null);
  const bookingOptions = offer.bookingOptions ?? [];
  const amenities = offer.amenities ?? [];
  const roomTypes = offer.roomTypes ?? [];

  async function openLink(url: string) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:' || !parsed.hostname || parsed.username || parsed.password ||
          parsed.search.toLowerCase().includes('api_key')) {
        throw new Error('Invalid accommodation link');
      }
      await Linking.openURL(url);
      setLinkError(null);
    } catch {
      setLinkError('Could not open this website. Please try another option.');
    }
  }

  return <View style={styles.card}>
    <View style={styles.topRow}>
      <View style={styles.icon}><BedDouble size={21} color={BLUE} /></View>
      <View style={styles.nameColumn}>
        <Text style={styles.eyebrow}>STAY OPTION {index + 1}{offer.propertyType ? ` · ${offer.propertyType}` : ''}</Text>
        <Text style={styles.name}>{offer.name}</Text>
      </View>
    </View>

    <View style={styles.priceRow}>
      <View>
        <Text style={styles.price}>{priceLabel(offer.totalPrice, offer.currency)}</Text>
        <Text style={styles.priceHelp}>Total for the stay, including taxes and fees · {adults} adult{adults === 1 ? '' : 's'}</Text>
      </View>
    </View>

    <View style={styles.detailList}>
      <View style={styles.detailRow}>
        <CalendarDays size={17} color={BLUE} />
        <Text style={styles.detailText}>{dateLabel(offer.checkInDate)} → {dateLabel(offer.checkOutDate)}</Text>
      </View>
      {offer.address && <View style={styles.detailRow}>
        <MapPin size={17} color={BLUE} />
        <Text style={styles.detailText}>{offer.address}</Text>
      </View>}
      {offer.overallRating != null && <View style={styles.detailRow}>
        <Star size={17} color={colors.warnInk} fill={colors.tint4} />
        <Text style={styles.detailText}>{Number(offer.overallRating).toFixed(1)} rating{offer.reviews != null ? ` · ${offer.reviews.toLocaleString()} reviews` : ''}</Text>
      </View>}
    </View>

    {offer.description && <Text style={styles.description}>{offer.description}</Text>}

    {roomTypes.length > 0 && <View style={styles.group}>
      <Text style={styles.groupTitle}>ROOM TYPES SHOWN</Text>
      <View style={styles.chips}>{roomTypes.map((room, roomIndex) => <View key={`${room}-${roomIndex}`} style={styles.chip}>
        <Text style={styles.chipText}>{room}</Text>
      </View>)}</View>
      <Text style={styles.note}>Room names are indicative; booking options may offer different rooms.</Text>
    </View>}

    {amenities.length > 0 && <View style={styles.group}>
      <Text style={styles.groupTitle}>AMENITIES</Text>
      <View style={styles.chips}>{amenities.map((amenity, amenityIndex) => <View key={`${amenity}-${amenityIndex}`} style={styles.chip}>
        <Text style={styles.chipText}>{amenity}</Text>
      </View>)}</View>
    </View>}

    <View style={styles.bookingGroup}>
      <Text style={styles.groupTitle}>VIEW BOOKING OPTIONS</Text>
      {bookingOptions.length > 0 ? bookingOptions.map((option, optionIndex) => <Pressable
        key={`${option.bookingUrl}-${optionIndex}`} accessibilityRole="link"
        accessibilityLabel={`View ${option.source || 'booking option'} for ${priceLabel(option.totalPrice, option.currency)}`}
        onPress={() => openLink(option.bookingUrl)} style={styles.bookingButton}>
        <View style={styles.bookingCopy}>
          <Text style={styles.bookingSource}>{option.source || 'Booking site'}</Text>
          <Text style={styles.bookingPrice}>{priceLabel(option.totalPrice, option.currency)} total</Text>
        </View>
        <ExternalLink size={17} color={colors.onPrimary} />
      </Pressable>) : <Text style={styles.note}>No direct booking link was provided for this offer.</Text>}
      {offer.propertyWebsiteUrl && <Pressable accessibilityRole="link" accessibilityLabel={`Visit ${offer.name} website`}
        onPress={() => openLink(offer.propertyWebsiteUrl!)} style={styles.websiteButton}>
        <Text style={styles.websiteText}>Visit property website</Text>
        <ExternalLink size={16} color={BLUE} />
      </Pressable>}
      {offer.propertyWebsiteUrl && <Text style={styles.note}>The property website may show a different price or may not support booking.</Text>}
      <Text style={styles.note}>Prices and availability can change when you open a booking site.</Text>
      {linkError && <Text accessibilityRole="alert" style={styles.error}>{linkError}</Text>}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radii.card, borderCurve: 'continuous', padding: 20, gap: 16, boxShadow: shadows.s1 },
  topRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  icon: { width: 46, height: 46, borderRadius: 16, borderCurve: 'continuous', backgroundColor: colors.tint3, alignItems: 'center', justifyContent: 'center' },
  nameColumn: { flex: 1, gap: 4 },
  eyebrow: { color: colors.ink3, fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  name: { color: INK, fontSize: 19, fontWeight: '800', lineHeight: 24 },
  priceRow: { borderRadius: radii.input, borderCurve: 'continuous', backgroundColor: colors.primarySoft, padding: 14 },
  price: { color: BLUE, fontSize: 24, fontWeight: '800' },
  priceHelp: { color: colors.ink2, fontSize: 12.5, marginTop: 3, lineHeight: 18 },
  detailList: { gap: 10 },
  detailRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 9 },
  detailText: { flex: 1, color: colors.ink, fontSize: 14, lineHeight: 20 },
  description: { color: colors.ink2, fontSize: 14, lineHeight: 21 },
  group: { gap: 9 },
  groupTitle: { color: colors.ink, fontSize: 11, fontWeight: '800', letterSpacing: 0.9 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: { borderRadius: radii.pill, backgroundColor: colors.surface2, paddingHorizontal: 12, paddingVertical: 7 },
  chipText: { color: colors.ink, fontSize: 12.5 },
  note: { color: colors.ink3, fontSize: 12, lineHeight: 18 },
  bookingGroup: { gap: 9, borderTopWidth: 1, borderColor: colors.line, paddingTop: 16 },
  bookingButton: { minHeight: 55, borderRadius: radii.input, borderCurve: 'continuous', backgroundColor: BLUE, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 9 },
  bookingCopy: { flex: 1, gap: 2 },
  bookingSource: { color: colors.onPrimary, fontSize: 14, fontWeight: '800' },
  bookingPrice: { color: colors.primarySoft, fontSize: 12.5 },
  websiteButton: { minHeight: 44, borderRadius: radii.pill, borderWidth: 1.5, borderColor: colors.lineStrong, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  websiteText: { color: BLUE, fontWeight: '800', fontSize: 13 },
  error: { color: colors.danger, fontSize: 13 },
});
