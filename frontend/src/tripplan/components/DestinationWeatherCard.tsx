import { useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import {
  ArrowRight, Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain,
  CloudSnow, CloudSun, Droplets, RefreshCw, Sun, Wind, type LucideIcon,
} from 'lucide-react-native';
import type { CitySuggestion, DestinationWeather, HistoricalWeather, WeatherDay } from '../api/tripPlanning';
import { colors, radii, shadows } from '../../theme/tokens';
import { Text } from '../../theme/typography';

const BLUE = colors.primary;
const PURPLE = colors.ink;
const INK = colors.ink;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function condition(code: number | null): { label: string; Icon: LucideIcon } {
  if (code === 0) return { label: 'Clear sky', Icon: Sun };
  if (code === 1 || code === 2) return { label: 'Partly cloudy', Icon: CloudSun };
  if (code === 3) return { label: 'Cloudy', Icon: Cloud };
  if (code === 45 || code === 48) return { label: 'Foggy', Icon: CloudFog };
  if (code != null && code >= 51 && code <= 57) return { label: 'Drizzle', Icon: CloudDrizzle };
  if (code != null && ((code >= 61 && code <= 67) || (code >= 80 && code <= 82))) {
    return { label: 'Rainy', Icon: CloudRain };
  }
  if (code != null && ((code >= 71 && code <= 77) || (code >= 85 && code <= 86))) {
    return { label: 'Snowy', Icon: CloudSnow };
  }
  if (code != null && code >= 95) return { label: 'Thunderstorms', Icon: CloudLightning };
  return { label: 'Conditions unavailable', Icon: Cloud };
}

function dayLabel(value: string): string {
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return `${WEEKDAYS[date.getUTCDay()]} ${day}`;
}

function addDays(value: string, count: number): string {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + count)).toISOString().slice(0, 10);
}

function temperature(value: number | null): string {
  return value == null ? '—' : `${Math.round(value)}°`;
}

function measure(value: number | null, unit: string): string {
  return value == null ? '—' : `${Math.round(value)} ${unit}`;
}

function precipitation(value: number | null): string {
  return value == null ? '—' : `${value.toFixed(1)} mm`;
}

export default function DestinationWeatherCard({
  city, weather, busy, error, history, historyBusy, historyError,
  checkInDate, stayingNights, onLoad, onLoadHistory,
}: {
  city: CitySuggestion | null;
  weather: DestinationWeather | null;
  busy: boolean;
  error: string | null;
  history: HistoricalWeather | null;
  historyBusy: boolean;
  historyError: string | null;
  checkInDate: string;
  stayingNights: string;
  onLoad(): void;
  onLoadHistory(): void;
}) {
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedHistoryYear, setSelectedHistoryYear] = useState<number | null>(null);
  const nights = Number(stayingNights);
  const validStay = /^\d{4}-\d{2}-\d{2}$/.test(checkInDate)
    && /^\d+$/.test(stayingNights) && nights >= 1 && nights <= 365;
  const tripEnd = /^\d{4}-\d{2}-\d{2}$/.test(checkInDate)
    && Number.isInteger(nights) && nights > 0 ? addDays(checkInDate, nights) : null;
  const days = weather?.days ?? [];
  const selected: WeatherDay | undefined = days.find((day) => day.date === selectedDate) ?? days[0];
  const selectedCondition = condition(selected?.weatherCode ?? null);
  const SelectedIcon = selectedCondition.Icon;
  const lastDate = days[days.length - 1]?.date;
  const tripOutsideForecast = tripEnd && lastDate && checkInDate > lastDate;
  const tripPartiallyCovered = tripEnd && lastDate && checkInDate <= lastDate
    && tripEnd > addDays(lastDate, 1);
  const historicalYear = history?.years.find((year) => year.year === selectedHistoryYear)
    ?? history?.years[0];
  const historicalDays = historicalYear?.days ?? [];
  const highTemperatures = historicalDays.flatMap((day) => day.temperatureMaxC == null ? [] : [day.temperatureMaxC]);
  const averageHigh = highTemperatures.length
    ? Math.round(highTemperatures.reduce((sum, value) => sum + value, 0) / highTemperatures.length)
    : null;
  const rainTotals = historicalDays.map((day) => day.precipitationMm);
  const totalRain = rainTotals.every((value) => value != null)
    ? rainTotals.reduce<number>((sum, value) => sum + (value ?? 0), 0)
    : null;

  return <View style={styles.card}>
    <View style={styles.heading}>
      <View style={styles.headingCopy}>
        <Text style={styles.eyebrow}>DESTINATION WEATHER</Text>
        <Text style={styles.title}>A look at the days ahead</Text>
        <Text style={styles.helper}>{city
          ? `Explore the next 14 days in ${city.name}, ${city.country}`
          : 'Choose a destination city to see its forecast'}</Text>
      </View>
      <CloudSun size={28} color={BLUE} />
    </View>

    {city && <Pressable accessibilityRole="button" disabled={busy} onPress={onLoad}
      style={[styles.loadButton, busy && styles.disabled]}>
      {busy ? <ActivityIndicator color={colors.onPrimary} /> : weather ? <RefreshCw size={17} color={colors.onPrimary} /> : <ArrowRight size={17} color={colors.onPrimary} />}
      <Text style={styles.loadText}>{busy ? 'Checking forecast…' : weather ? 'Refresh forecast' : 'Show 14-day forecast'}</Text>
    </Pressable>}
    {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}

    {selected && <>
      <View style={styles.featured}>
        <View style={styles.featuredTop}>
          <View style={styles.featuredCopy}>
            <Text style={styles.featuredDay}>{dayLabel(selected.date)}</Text>
            <Text style={styles.featuredCondition}>{selectedCondition.label}</Text>
          </View>
          <SelectedIcon size={43} color={colors.onPrimary} strokeWidth={1.7} />
        </View>
        <Text style={styles.featuredTemperature}>
          {temperature(selected.temperatureMaxC)} <Text style={styles.featuredLow}>/ {temperature(selected.temperatureMinC)}</Text>
        </Text>
        <View style={styles.featuredMetrics}>
          <View style={styles.metric}><Droplets size={15} color={colors.onPrimary} />
            <Text style={styles.metricText}>{measure(selected.precipitationProbabilityPercent, '%')} rain chance</Text></View>
          <View style={styles.metric}><Wind size={15} color={colors.onPrimary} />
            <Text style={styles.metricText}>{measure(selected.windSpeedMaxKmh, 'km/h')} wind</Text></View>
          <View style={styles.metric}><Droplets size={15} color={colors.onPrimary} />
            <Text style={styles.metricText}>{precipitation(selected.precipitationMm)} precipitation</Text></View>
        </View>
      </View>

      <Text style={styles.sectionLabel}>DAILY OUTLOOK · {weather?.timezone}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.days}>
        {days.map((day) => {
          const { Icon, label } = condition(day.weatherCode);
          const active = day.date === selected.date;
          const duringStay = Boolean(tripEnd && day.date >= checkInDate && day.date < tripEnd);
          return <Pressable key={day.date} accessibilityRole="button"
            accessibilityLabel={`${dayLabel(day.date)}, ${label}, ${temperature(day.temperatureMaxC)} high${duringStay ? ', during your stay' : ''}`}
            accessibilityState={{ selected: active }} onPress={() => setSelectedDate(day.date)}
            style={[styles.dayTile, active && styles.dayTileActive, duringStay && styles.dayTileTrip]}>
            <Text style={[styles.dayName, active && styles.dayTextActive]}>{dayLabel(day.date)}</Text>
            <Icon size={25} color={active ? colors.onPrimary : BLUE} />
            <Text style={[styles.dayTemperature, active && styles.dayTextActive]}>{temperature(day.temperatureMaxC)}</Text>
            <Text style={[styles.dayLow, active && styles.dayTextActive]}>{temperature(day.temperatureMinC)}</Text>
            {duringStay && <View style={[styles.tripDot, active && styles.tripDotActive]} />}
          </Pressable>;
        })}
      </ScrollView>

      {tripEnd && <Text style={styles.tripNote}>{tripOutsideForecast
        ? 'Your stay starts after this forecast window. Check again closer to departure.'
        : tripPartiallyCovered
          ? 'Only part of your stay is in the forecast window. Check again closer to departure.'
          : 'Highlighted days fall within your selected stay.'}</Text>}
      {!tripEnd && <Text style={styles.tripNote}>Choose a flight or check-in date and nights to highlight your stay.</Text>}
      <Text style={styles.source}>Forecast by Open-Meteo · Daily conditions may change.</Text>
      <Pressable accessibilityRole="link" onPress={() => { void Linking.openURL('https://open-meteo.com/'); }}>
        <Text style={styles.sourceLink}>About this forecast</Text>
      </Pressable>
    </>}

    {city && <View style={styles.historySection}>
      <View style={styles.historyHeading}>
        <Text style={styles.sectionLabel}>PAST STAYS</Text>
        <Text style={styles.historyTitle}>What was it like in previous years?</Text>
        <Text style={styles.tripNote}>Compare every day of your selected stay with the same period in past years.</Text>
      </View>

      {validStay ? <Pressable accessibilityRole="button" disabled={historyBusy} onPress={onLoadHistory}
        style={[styles.historyButton, historyBusy && styles.disabled]}>
        {historyBusy ? <ActivityIndicator color={BLUE} /> : <RefreshCw size={16} color={BLUE} />}
        <Text style={styles.historyButtonText}>{historyBusy ? 'Loading past weather…'
          : history ? 'Refresh past years' : 'Compare past years'}</Text>
      </Pressable> : <Text style={styles.tripNote}>
        Choose a check-in date and 1 to 365 nights to compare past weather.
      </Text>}
      {historyError && <Text accessibilityRole="alert" style={styles.error}>{historyError}</Text>}

      {history && <>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.historyTabs}>
          {history.years.map((year) => <Pressable key={year.startDate} accessibilityRole="button"
            accessibilityState={{ selected: historicalYear?.startDate === year.startDate }}
            onPress={() => setSelectedHistoryYear(year.year)}
            style={[styles.historyTab, historicalYear?.startDate === year.startDate && styles.historyTabActive]}>
            <Text style={[styles.historyTabText, historicalYear?.startDate === year.startDate && styles.historyTabTextActive]}>
              {year.year}
            </Text>
          </Pressable>)}
        </ScrollView>

        {historicalYear && <>
          <View style={styles.historySummary}>
            <Text style={styles.historyRange}>{historicalYear.startDate} to {historicalYear.endDate}</Text>
            <View style={styles.historyStats}>
              <Text style={styles.historyStat}>{temperature(averageHigh)} average high</Text>
              <Text style={styles.historyStat}>{precipitation(totalRain)} total rain</Text>
            </View>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.days}>
            {historicalDays.map((day) => {
              const { Icon, label } = condition(day.weatherCode);
              return <View key={day.date} accessibilityLabel={`${dayLabel(day.date)}, ${label}`}
                style={styles.historyDayTile}>
                <Text style={styles.dayName}>{dayLabel(day.date)}</Text>
                <Icon size={23} color={BLUE} />
                <Text style={styles.dayTemperature}>{temperature(day.temperatureMaxC)}</Text>
                <Text style={styles.dayLow}>{temperature(day.temperatureMinC)} low</Text>
                <Text style={styles.historyDayMetric}>{precipitation(day.precipitationMm)} rain</Text>
                <Text style={styles.historyDayMetric}>{measure(day.windSpeedMaxKmh, 'km/h')} wind</Text>
              </View>;
            })}
          </ScrollView>
          <Text style={styles.source}>Historical reanalysis by Open-Meteo · Past weather does not predict your trip.</Text>
          <Pressable accessibilityRole="link" onPress={() => { void Linking.openURL('https://open-meteo.com/en/docs/historical-weather-api'); }}>
            <Text style={styles.sourceLink}>About historical data</Text>
          </Pressable>
        </>}
      </>}
    </View>}
  </View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radii.card, borderCurve: 'continuous', padding: 22, gap: 15, boxShadow: shadows.s1 },
  heading: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  headingCopy: { flex: 1, gap: 4 },
  eyebrow: { color: PURPLE, fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  title: { color: INK, fontSize: 19, fontWeight: '800' },
  helper: { color: colors.ink2, fontSize: 13, lineHeight: 19 },
  loadButton: { minHeight: 48, borderRadius: radii.pill, backgroundColor: BLUE, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  loadText: { color: colors.onPrimary, fontSize: 14, fontWeight: '800' },
  disabled: { opacity: 0.55 },
  error: { color: colors.danger, fontSize: 13, lineHeight: 19 },
  featured: { backgroundColor: BLUE, borderRadius: radii.input, borderCurve: 'continuous', padding: 20, gap: 10, overflow: 'hidden' },
  featuredTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  featuredCopy: { gap: 3 },
  featuredDay: { color: colors.primarySoft, fontSize: 13, fontWeight: '700' },
  featuredCondition: { color: colors.onPrimary, fontSize: 17, fontWeight: '800' },
  featuredTemperature: { color: colors.onPrimary, fontSize: 41, fontWeight: '800', letterSpacing: -1 },
  featuredLow: { color: colors.primarySoft, fontSize: 23, fontWeight: '600' },
  featuredMetrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  metric: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metricText: { color: colors.onPrimary, fontSize: 12, fontWeight: '700' },
  sectionLabel: { color: PURPLE, fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  days: { gap: 8, paddingRight: 4 },
  dayTile: { width: 76, minHeight: 122, borderRadius: radii.input, borderCurve: 'continuous', backgroundColor: colors.tint3, paddingVertical: 11, alignItems: 'center', gap: 5 },
  dayTileActive: { backgroundColor: BLUE },
  dayTileTrip: { borderWidth: 2, borderColor: PURPLE },
  dayName: { color: INK, fontSize: 11.5, fontWeight: '800' },
  dayTextActive: { color: colors.onPrimary },
  dayTemperature: { color: INK, fontSize: 17, fontWeight: '800' },
  dayLow: { color: colors.ink2, fontSize: 12 },
  tripDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: PURPLE },
  tripDotActive: { backgroundColor: colors.onPrimary },
  tripNote: { color: colors.ink2, fontSize: 12.5, lineHeight: 18 },
  source: { color: colors.ink3, fontSize: 11.5 },
  sourceLink: { color: BLUE, fontSize: 12, fontWeight: '800' },
  historySection: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 18, gap: 12 },
  historyHeading: { gap: 4 },
  historyTitle: { color: INK, fontSize: 16, fontWeight: '800' },
  historyButton: { minHeight: 46, borderRadius: radii.pill, borderWidth: 1.5, borderColor: colors.lineStrong,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  historyButtonText: { color: BLUE, fontSize: 13, fontWeight: '800' },
  historyTabs: { gap: 8, paddingRight: 4 },
  historyTab: { minWidth: 68, minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 9, borderRadius: radii.pill,
    backgroundColor: colors.tint3, alignItems: 'center' },
  historyTabActive: { backgroundColor: PURPLE },
  historyTabText: { color: PURPLE, fontSize: 12.5, fontWeight: '800' },
  historyTabTextActive: { color: colors.onPrimary },
  historySummary: { backgroundColor: colors.surface2, borderRadius: radii.input, borderCurve: 'continuous', padding: 14, gap: 6 },
  historyRange: { color: INK, fontSize: 12.5, fontWeight: '800' },
  historyStats: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  historyStat: { color: colors.ink2, fontSize: 12.5, fontWeight: '700' },
  historyDayTile: { minWidth: 100, borderRadius: radii.input, borderCurve: 'continuous', backgroundColor: colors.tint3,
    paddingVertical: 11, paddingHorizontal: 9, alignItems: 'center', gap: 5 },
  historyDayMetric: { color: colors.ink2, fontSize: 11 },
});
