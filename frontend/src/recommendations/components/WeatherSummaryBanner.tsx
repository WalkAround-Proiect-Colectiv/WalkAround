import { StyleSheet, View } from 'react-native';
import {
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  Sun,
  AlertCircle,
} from 'lucide-react-native';
import type { WeatherBucket } from '../recommendations.types';
import { Text } from '../../theme/typography';
import { colors, radii, shadows } from '../../theme/tokens';

const BLUE = colors.primary;
const INK = colors.ink;

const BUCKET_TINT: Record<WeatherBucket, string> = {
  CLEAR: colors.tint4,
  RAIN: colors.tint3,
  STORM: colors.tint5,
  SNOW: colors.tint3,
  FOG: colors.surface2,
  CLOUDY: colors.tint3,
};

export interface WeatherSummaryBannerProps {
  weatherBucket: WeatherBucket;
  temperatureC: number | null;
  weatherSummary: string;
  degraded: boolean;
  isStale: boolean;
}

function WeatherIcon({ bucket }: { bucket: WeatherBucket }) {
  switch (bucket) {
    case 'CLEAR':
      return <Sun size={28} color={colors.warnInk} />;
    case 'RAIN':
      return <CloudRain size={28} color={BLUE} />;
    case 'STORM':
      return <CloudLightning size={28} color={colors.danger} />;
    case 'SNOW':
      return <CloudSnow size={28} color={BLUE} />;
    case 'FOG':
      return <CloudFog size={28} color={colors.ink2} />;
    case 'CLOUDY':
    default:
      return <Cloud size={28} color={BLUE} />;
  }
}

export default function WeatherSummaryBanner({
  weatherBucket,
  temperatureC,
  weatherSummary,
  degraded,
  isStale,
}: WeatherSummaryBannerProps) {
  const showDegradedNotice = degraded || isStale;

  return (
    <View
      style={[styles.banner, { backgroundColor: BUCKET_TINT[weatherBucket] ?? colors.tint3 }]}
      accessibilityRole="summary"
    >
      <View style={styles.iconCircle}>
        <WeatherIcon bucket={weatherBucket} />
      </View>
      <View style={styles.copy}>
        <View style={styles.topRow}>
          <Text style={styles.summary}>{weatherSummary}</Text>
          {temperatureC != null && (
            <View style={styles.tempPill}>
              <Text style={styles.tempText}>{Math.round(temperatureC)}°C</Text>
            </View>
          )}
        </View>
        {showDegradedNotice ? (
          <View style={styles.staleRow}>
            <AlertCircle size={15} color={colors.warnInk} />
            <Text style={styles.staleText}>
              {degraded
                ? 'Live weather unavailable · showing general recommendations'
                : 'Showing recently cached weather conditions'}
            </Text>
          </View>
        ) : (
          <Text style={styles.subtext}>
            Activities ranked for current conditions and distance
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    padding: 20,
    borderRadius: radii.card,
    borderCurve: 'continuous',
    boxShadow: shadows.s1,
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: {
    flex: 1,
    gap: 4,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  summary: {
    flex: 1,
    color: INK,
    fontSize: 17,
    fontWeight: '800',
  },
  tempPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
  },
  tempText: {
    color: BLUE,
    fontSize: 14,
    fontWeight: '800',
  },
  subtext: {
    color: colors.ink2,
    fontSize: 14,
  },
  staleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  staleText: {
    flex: 1,
    color: colors.warnInk,
    fontSize: 13,
    fontWeight: '600',
  },
});
