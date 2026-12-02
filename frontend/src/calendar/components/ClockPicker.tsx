import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';

type Step = 'hour' | 'minute';

const DIAL_SIZE = 240;
const CENTER = DIAL_SIZE / 2;
const RADIUS = 94;
const MARKER_SIZE = 40;
const BLUE = '#0065EB';

export default function ClockPicker({ label, hour, minute, minuteOnly, onConfirm, onCancel }: {
  label: string;
  hour: number;
  minute: number;
  minuteOnly: boolean;
  onConfirm(hour: number, minute: number): void;
  onCancel(): void;
}) {
  const [selectedHour, setSelectedHour] = useState(hour);
  const [selectedMinute, setSelectedMinute] = useState(minute);
  const [step, setStep] = useState<Step>(minuteOnly ? 'minute' : 'hour');
  const values = Array.from({ length: 12 }, (_, index) => step === 'hour' ? index || 12 : index * 5);
  const angle = step === 'hour' ? (selectedHour % 12) * Math.PI / 6 : selectedMinute * Math.PI / 30;
  const selectedValue = step === 'hour' ? selectedHour % 12 || 12 : selectedMinute;

  function choose(value: number) {
    if (step === 'hour') {
      setSelectedHour((selectedHour < 12 ? 0 : 12) + value % 12);
      setStep('minute');
    } else {
      setSelectedMinute(value);
    }
  }

  function setPeriod(period: 'AM' | 'PM') {
    setSelectedHour((selectedHour % 12) + (period === 'PM' ? 12 : 0));
  }

  return <ScrollView contentContainerStyle={styles.content}>
    <Text style={styles.heading}>Set {label.toLowerCase()}</Text>
    <View style={styles.timeRow}>
      {!minuteOnly && <Pressable accessibilityRole="button" accessibilityLabel="Choose hour"
        onPress={() => setStep('hour')} style={[styles.timePart, step === 'hour' && styles.activeTimePart]}>
        <Text style={[styles.timeText, step === 'hour' && styles.activeTimeText]}>{String(selectedHour).padStart(2, '0')}</Text>
      </Pressable>}
      <Text style={styles.colon}>{minuteOnly ? `${String(selectedHour).padStart(2, '0')}:` : ':'}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Choose minute"
        onPress={() => setStep('minute')} style={[styles.timePart, step === 'minute' && styles.activeTimePart]}>
        <Text style={[styles.timeText, step === 'minute' && styles.activeTimeText]}>{String(selectedMinute).padStart(2, '0')}</Text>
      </Pressable>
    </View>
    {!minuteOnly && <View style={styles.periodRow}>
      {(['AM', 'PM'] as const).map(period => <Pressable key={period} accessibilityRole="button"
        accessibilityState={{ selected: (selectedHour < 12) === (period === 'AM') }}
        onPress={() => setPeriod(period)} style={[styles.periodButton,
          (selectedHour < 12) === (period === 'AM') && styles.selectedPeriod]}>
        <Text style={[styles.periodText, (selectedHour < 12) === (period === 'AM') && styles.selectedPeriodText]}>{period}</Text>
      </Pressable>)}
    </View>}

    <View style={styles.dial}>
      <Svg width={DIAL_SIZE} height={DIAL_SIZE} style={styles.hand} pointerEvents="none">
        <Line x1={CENTER} y1={CENTER} x2={CENTER + RADIUS * Math.sin(angle)}
          y2={CENTER - RADIUS * Math.cos(angle)} stroke={BLUE} strokeWidth={2} />
        <Circle cx={CENTER} cy={CENTER} r={5} fill={BLUE} />
      </Svg>
      {values.map((value, index) => {
        const markerAngle = index * Math.PI / 6;
        const selected = value === selectedValue;
        return <Pressable key={value} accessibilityRole="button"
          accessibilityLabel={step === 'hour' ? `${value} o'clock` : `${value} minutes`}
          accessibilityState={{ selected }} onPress={() => choose(value)}
          style={[styles.marker, selected && styles.selectedMarker, {
            left: CENTER + RADIUS * Math.sin(markerAngle) - MARKER_SIZE / 2,
            top: CENTER - RADIUS * Math.cos(markerAngle) - MARKER_SIZE / 2,
          }]}>
          <Text style={[styles.markerText, selected && styles.selectedMarkerText]}>
            {step === 'minute' ? String(value).padStart(2, '0') : value}
          </Text>
        </Pressable>;
      })}
    </View>

    {step === 'minute' && <View style={styles.adjustRow}>
      <Pressable accessibilityRole="button" accessibilityLabel="One minute earlier"
        accessibilityState={{ disabled: selectedMinute === 0 }} disabled={selectedMinute === 0}
        onPress={() => setSelectedMinute(value => value - 1)} style={[styles.adjustButton, selectedMinute === 0 && styles.disabled]}>
        <Text style={styles.adjustText}>−1</Text>
      </Pressable>
      <Text style={styles.adjustLabel}>Fine-tune minutes</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="One minute later"
        accessibilityState={{ disabled: selectedMinute === 59 }} disabled={selectedMinute === 59}
        onPress={() => setSelectedMinute(value => value + 1)} style={[styles.adjustButton, selectedMinute === 59 && styles.disabled]}>
        <Text style={styles.adjustText}>+1</Text>
      </Pressable>
    </View>}

    <View style={styles.actions}>
      <Pressable accessibilityRole="button" onPress={onCancel} style={styles.cancelButton}>
        <Text style={styles.cancelText}>Cancel</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => onConfirm(selectedHour, selectedMinute)} style={styles.confirmButton}>
        <Text style={styles.confirmText}>Set time</Text>
      </Pressable>
    </View>
  </ScrollView>;
}

const styles = StyleSheet.create({
  content: { alignItems: 'center', padding: 20, gap: 12 },
  heading: { alignSelf: 'flex-start', color: '#202632', fontSize: 20, fontWeight: '800' },
  timeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  timePart: { minWidth: 62, minHeight: 55, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  activeTimePart: { backgroundColor: '#E8F2FF' },
  timeText: { color: '#263241', fontSize: 32, fontWeight: '700' },
  activeTimeText: { color: BLUE },
  colon: { color: '#263241', fontSize: 32, fontWeight: '700' },
  periodRow: { flexDirection: 'row', gap: 8 },
  periodButton: { borderWidth: 1, borderColor: '#D5DFEA', borderRadius: 16, paddingHorizontal: 15, paddingVertical: 5 },
  selectedPeriod: { borderColor: BLUE, backgroundColor: '#E8F2FF' },
  periodText: { color: '#64748B', fontSize: 12, fontWeight: '700' },
  selectedPeriodText: { color: BLUE },
  dial: { width: DIAL_SIZE, height: DIAL_SIZE, backgroundColor: '#F1F5F9', borderRadius: CENTER, position: 'relative' },
  hand: { position: 'absolute', top: 0, left: 0 },
  marker: { position: 'absolute', width: MARKER_SIZE, height: MARKER_SIZE, borderRadius: MARKER_SIZE / 2, alignItems: 'center', justifyContent: 'center' },
  selectedMarker: { backgroundColor: BLUE },
  markerText: { color: '#263241', fontSize: 15, fontWeight: '700' },
  selectedMarkerText: { color: '#fff' },
  adjustRow: { width: '100%', maxWidth: 250, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  adjustButton: { width: 44, height: 36, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E8F2FF' },
  disabled: { opacity: 0.4 },
  adjustText: { color: BLUE, fontSize: 15, fontWeight: '800' },
  adjustLabel: { color: '#64748B', fontSize: 12 },
  actions: { width: '100%', flexDirection: 'row', gap: 10, marginTop: 6 },
  cancelButton: { flex: 1, minHeight: 44, borderRadius: 11, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' },
  cancelText: { color: '#435065', fontSize: 14, fontWeight: '700' },
  confirmButton: { flex: 1, minHeight: 44, borderRadius: 11, backgroundColor: BLUE, alignItems: 'center', justifyContent: 'center' },
  confirmText: { color: '#fff', fontSize: 14, fontWeight: '800' },
});
