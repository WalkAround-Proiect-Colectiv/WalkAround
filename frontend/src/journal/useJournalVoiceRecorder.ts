import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync,
  useAudioRecorder, useAudioRecorderState, type RecordingOptions } from 'expo-audio';
import { MAX_DAY_VOICE_SECONDS, type JournalVoiceClip } from './api';

export function useJournalVoiceRecorder(onReady: (clip: JournalVoiceClip) => void) {
  const ready = useRef(onReady);
  ready.current = onReady;
  const mimeType = useMemo<JournalVoiceClip['mimeType']>(() => {
    if (Platform.OS !== 'web') return 'audio/mp4';
    return typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/mp4')
      ? 'audio/mp4' : 'audio/webm';
  }, []);
  const options = useMemo<RecordingOptions>(() => ({
    ...RecordingPresets.HIGH_QUALITY,
    web: { mimeType, bitsPerSecond: 128000 },
  }), [mimeType]);
  const recorder = useAudioRecorder(options);
  const state = useAudioRecorderState(recorder, 200);
  const active = useRef(false);
  const busy = useRef(false);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const finish = useCallback(async () => {
    if (!active.current || busy.current) return;
    busy.current = true;
    active.current = false;
    try {
      const duration = Math.max(state.durationMillis, recorder.getStatus().durationMillis);
      await recorder.stop();
      if (!recorder.uri || duration < 1000) {
        setError('Record at least one second of audio.');
      } else {
        ready.current({ uri: recorder.uri, mimeType,
          durationSeconds: Math.min(MAX_DAY_VOICE_SECONDS, Math.ceil(duration / 1000)) });
      }
    } catch {
      setError('Could not save this recording. Try again.');
    } finally {
      setRecording(false);
      busy.current = false;
      await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
    }
  }, [mimeType, recorder, state.durationMillis]);

  useEffect(() => {
    if (recording && state.durationMillis >= MAX_DAY_VOICE_SECONDS * 1000) void finish();
  }, [finish, recording, state.durationMillis]);

  const start = useCallback(async () => {
    if (active.current || busy.current) return;
    busy.current = true;
    setError(null);
    try {
      if (!(await requestRecordingPermissionsAsync()).granted) {
        setError('Allow microphone access to record your story.');
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      active.current = true;
      setRecording(true);
    } catch {
      setError('Could not start recording. Try again.');
      await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
    } finally {
      busy.current = false;
    }
  }, [recorder]);

  const cancel = useCallback(async () => {
    if (!active.current || busy.current) return;
    busy.current = true;
    active.current = false;
    await recorder.stop().catch(() => {});
    await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
    setRecording(false);
    busy.current = false;
  }, [recorder]);

  useEffect(() => () => {
    if (active.current) {
      active.current = false;
      void recorder.stop().catch(() => {});
      void setAudioModeAsync({ allowsRecording: false }).catch(() => {});
    }
  }, [recorder]);

  return { recording, elapsedMs: state.durationMillis, error, start, finish, cancel };
}
