import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { CalendarDays, ChevronLeft, ChevronRight, ArrowRight, X } from 'lucide-react-native';
import type { UpcomingEvent } from '../api/events';
import { formatEventWhen } from '../format';
import { Text } from '../../theme/typography';
import { colors, radii, shadows } from '../../theme/tokens';

const BLUE = colors.primary;
const INK = colors.ink;
const MUTED = colors.ink2;
const DEFAULT_CARD_WIDTH = 268;
const DEFAULT_CARD_HEIGHT = 128;
const SCREEN_MARGIN = 12;
const PIN_HEAD_OFFSET_Y = 38;
const PIN_BELOW_OFFSET_Y = 10;
const TAIL_SIZE = 12;

export interface EventMapPopupProps {
  event: UpcomingEvent;
  currentIndex: number;
  totalCount: number;
  screenPoint: { x: number; y: number };
  containerWidth: number;
  containerHeight: number;
  topInset?: number;
  onSeeMore(event: UpcomingEvent): void;
  onClose(): void;
  onPrevious?(): void;
  onNext?(): void;
}

export default function EventMapPopup({
  event,
  currentIndex,
  totalCount,
  screenPoint,
  containerWidth,
  containerHeight,
  topInset = 0,
  onSeeMore,
  onClose,
  onPrevious,
  onNext,
}: EventMapPopupProps) {
  const [measuredHeight, setMeasuredHeight] = useState(DEFAULT_CARD_HEIGHT);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') {
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const cardWidth = Math.min(
    DEFAULT_CARD_WIDTH,
    Math.max(200, containerWidth - SCREEN_MARGIN * 2),
  );

  // Hide popup if the projected pin is outside the visible map viewport.
  if (
    screenPoint.x < -32 ||
    screenPoint.x > containerWidth + 32 ||
    screenPoint.y < -32 ||
    screenPoint.y > containerHeight + 32
  ) {
    return null;
  }

  const minLeft = SCREEN_MARGIN;
  const maxLeft = Math.max(minLeft, containerWidth - cardWidth - SCREEN_MARGIN);
  const cardLeft = Math.min(
    maxLeft,
    Math.max(minLeft, screenPoint.x - cardWidth / 2),
  );

  const tailCenterInCard = Math.min(
    cardWidth - 22,
    Math.max(22, screenPoint.x - cardLeft),
  );
  const tailLeft = tailCenterInCard - TAIL_SIZE / 2;

  const minTop = Math.max(SCREEN_MARGIN, topInset + 56);
  const aboveTop = screenPoint.y - PIN_HEAD_OFFSET_Y - measuredHeight;
  const placeBelow = aboveTop < minTop;
  const cardTop = placeBelow
    ? Math.min(
        Math.max(minTop, containerHeight - measuredHeight - SCREEN_MARGIN),
        screenPoint.y + PIN_BELOW_OFFSET_Y,
      )
    : aboveTop;

  const whenLabel = formatEventWhen(event.startsAt, event.allDay, event.whenText);

  return (
    <View
      style={[
        styles.wrapper,
        {
          left: cardLeft,
          top: cardTop,
          width: cardWidth,
        },
      ]}
      onLayout={e => {
        const nextHeight = Math.round(e.nativeEvent.layout.height);
        if (nextHeight > 0 && Math.abs(nextHeight - measuredHeight) > 1) {
          setMeasuredHeight(nextHeight);
        }
      }}
    >
      {placeBelow && (
        <View
          pointerEvents="none"
          style={[styles.tail, styles.tailTop, { left: tailLeft }]}
        />
      )}

      <View style={styles.card}>
        <View style={styles.headerRow}>
          <Text style={styles.title} numberOfLines={2}>
            {event.title}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close event popup"
            hitSlop={12}
            onPress={onClose}
            style={({ pressed }) => [styles.closeButton, pressed && styles.pressed]}
          >
            <X size={18} color={MUTED} />
          </Pressable>
        </View>

        {Boolean(whenLabel) && (
          <View style={styles.dateRow}>
            <CalendarDays size={15} color={BLUE} />
            <Text style={styles.dateText} numberOfLines={1}>
              {whenLabel}
            </Text>
          </View>
        )}

        <View style={styles.footerRow}>
          {totalCount > 1 ? (
            <View style={styles.pager}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Previous event at this venue"
                hitSlop={8}
                onPress={onPrevious}
                style={({ pressed }) => [styles.pagerButton, pressed && styles.pressed]}
              >
                <ChevronLeft size={15} color={INK} />
              </Pressable>
              <Text style={styles.pagerText}>
                {`${currentIndex + 1} of ${totalCount}`}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Next event at this venue"
                hitSlop={8}
                onPress={onNext}
                style={({ pressed }) => [styles.pagerButton, pressed && styles.pressed]}
              >
                <ChevronRight size={15} color={INK} />
              </Pressable>
            </View>
          ) : (
            <View />
          )}

          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`See more about ${event.title}`}
            hitSlop={6}
            onPress={() => onSeeMore(event)}
            style={({ pressed }) => [styles.seeMoreLink, pressed && styles.pressed]}
          >
            <Text style={styles.seeMoreText}>See more</Text>
            <ArrowRight size={14} color={BLUE} />
          </Pressable>
        </View>
      </View>

      {!placeBelow && (
        <View
          pointerEvents="none"
          style={[styles.tail, styles.tailBottom, { left: tailLeft }]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    zIndex: 15,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.input,
    borderCurve: 'continuous',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 12,
    gap: 8,
    boxShadow: shadows.s2,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  title: {
    flex: 1,
    color: INK,
    fontSize: 15.5,
    fontWeight: '700',
    lineHeight: 20,
  },
  closeButton: {
    width: 32,
    height: 32,
    marginTop: -4,
    marginRight: -6,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface2,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dateText: {
    flex: 1,
    color: MUTED,
    fontSize: 13.5,
    fontWeight: '500',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  pager: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surface2,
    borderRadius: radii.pill,
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  pagerButton: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
  },
  pagerText: {
    color: INK,
    fontSize: 12.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  seeMoreLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  seeMoreText: {
    color: BLUE,
    fontSize: 14.5,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.65,
  },
  tail: {
    position: 'absolute',
    width: TAIL_SIZE,
    height: TAIL_SIZE,
    backgroundColor: colors.surface,
    transform: [{ rotate: '45deg' }],
  },
  tailBottom: {
    bottom: -TAIL_SIZE / 2 + 1,
  },
  tailTop: {
    top: -TAIL_SIZE / 2 + 1,
  },
});
