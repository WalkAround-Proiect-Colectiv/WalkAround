import { useEffect, useState } from 'react';
import { Animated, Platform, StyleSheet, Text, View } from 'react-native';
import { formatVoiceDuration, VOICE_MAX_MS } from '../voice/voiceMessage';

const BLUE = '#0065EB';
const RED = '#C51B2D';
const BAR_COUNT = 24;

interface Props {
  elapsedMs: number;
  levels: number[];
  partNumber?: number;
}

/**
 * Animated recording indicator and 60-second progress bar shown in place of the
 * text composer while a voice message is being recorded.
 */
export default function GroupChatVoiceRecorderBar({ elapsedMs, levels, partNumber }: Props) {
  const [pulse] = useState(() => new Animated.Value(1));

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 0.25,
          duration: 600,
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: 600,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [pulse]);

  const elapsedSeconds = Math.floor(Math.max(0, elapsedMs) / 1000);
  const progressPct = Math.min(100, Math.max(0, (elapsedMs / VOICE_MAX_MS) * 100));

  const visibleLevels = levels.slice(-BAR_COUNT);
  const bars = visibleLevels.length < BAR_COUNT
    ? [...Array<number>(BAR_COUNT - visibleLevels.length).fill(0.12), ...visibleLevels]
    : visibleLevels;

  return (
    <View
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={`Recording voice message, ${elapsedSeconds} seconds`}
      style={styles.container}
    >
      <View style={styles.row}>
        <View style={styles.timerGroup}>
          <Animated.View style={[styles.dot, { opacity: pulse }]} />
          <Text style={styles.elapsed}>{formatVoiceDuration(elapsedSeconds)}</Text>
          <Text style={styles.limit}>/ 1:00</Text>
          {partNumber !== undefined && partNumber > 1 && (
            <Text style={styles.part}>Part {partNumber}</Text>
          )}
        </View>
        <View style={styles.bars}>
          {bars.map((level, index) => (
            <View
              key={index}
              style={[
                styles.bar,
                { height: Math.round(4 + Math.min(1, Math.max(0.08, level)) * 16) },
              ]}
            />
          ))}
        </View>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${progressPct}%` }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    minHeight: 43,
    borderRadius: 15,
    backgroundColor: '#F5F7FB',
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 6,
    justifyContent: 'space-between',
    gap: 5,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  timerGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: RED,
  },
  elapsed: {
    color: '#202632',
    fontSize: 13,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  limit: {
    color: '#78869A',
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  part: {
    color: '#65758B',
    fontSize: 11,
    fontWeight: '700',
    marginLeft: 2,
  },
  bars: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 2,
    height: 20,
  },
  bar: {
    width: 2.5,
    borderRadius: 2,
    backgroundColor: BLUE,
  },
  track: {
    height: 3,
    borderRadius: 2,
    backgroundColor: '#DCE8FA',
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 2,
    backgroundColor: BLUE,
  },
});
