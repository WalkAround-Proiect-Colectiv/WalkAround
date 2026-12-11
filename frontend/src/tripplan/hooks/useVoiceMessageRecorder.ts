import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
  type RecordingOptions,
} from 'expo-audio';
import {
  meteringToLevel,
  preferredWebMimeType,
  shouldRollOver,
  toDurationSeconds,
  VOICE_MAX_SECONDS,
  type VoiceClip,
  type VoiceMimeType,
} from '../voice/voiceMessage';

export interface VoiceRecorderState {
  isRecording: boolean;
  isStarting: boolean;
  elapsedMs: number;
  levels: number[];
  error: string | null;
}

export interface VoiceRecorderActions {
  start(): Promise<void>;
  finish(): Promise<void>;
  cancel(): Promise<void>;
}

const MAX_LEVEL_BARS = 32;

/**
 * Records voice messages using expo-audio, automatically rolling over at 60 seconds
 * into a continuation clip without dropping the active recording UI.
 */
export function useVoiceMessageRecorder(
  onClipReady: (clip: VoiceClip) => void,
): VoiceRecorderState & VoiceRecorderActions {
  const onClipReadyRef = useRef(onClipReady);
  useEffect(() => {
    onClipReadyRef.current = onClipReady;
  }, [onClipReady]);

  const mimeType: VoiceMimeType = useMemo(() => {
    if (Platform.OS !== 'web') return 'audio/mp4';
    return preferredWebMimeType((type) =>
      typeof MediaRecorder !== 'undefined'
      && typeof MediaRecorder.isTypeSupported === 'function'
      && MediaRecorder.isTypeSupported(type),
    );
  }, []);

  const recordingOptions: RecordingOptions = useMemo(() => ({
    ...RecordingPresets.HIGH_QUALITY,
    isMeteringEnabled: true,
    web: { mimeType, bitsPerSecond: 128000 },
  }), [mimeType]);

  const recorder = useAudioRecorder(recordingOptions);
  const recorderState = useAudioRecorderState(recorder, 200);

  const [isRecording, setIsRecording] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [levels, setLevels] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);

  const activeRef = useRef(false);
  const busyRef = useRef(false);

  const restorePlaybackMode = useCallback(async () => {
    await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
  }, []);

  const start = useCallback(async () => {
    if (busyRef.current || activeRef.current) return;
    busyRef.current = true;
    setIsStarting(true);
    setError(null);
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        setError('Allow microphone access to record voice messages.');
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      activeRef.current = true;
      setIsRecording(true);
      setElapsedMs(0);
      setLevels([]);
    } catch {
      setError('Could not start voice recording. Please try again.');
      await restorePlaybackMode();
    } finally {
      setIsStarting(false);
      busyRef.current = false;
    }
  }, [recorder, restorePlaybackMode]);

  useEffect(() => {
    if (!isRecording || !activeRef.current || busyRef.current) return;

    setElapsedMs(recorderState.durationMillis);
    setLevels((current) => [...current.slice(-(MAX_LEVEL_BARS - 1)), meteringToLevel(recorderState.metering)]);

    if (!shouldRollOver(recorderState.durationMillis)) return;

    let cancelled = false;
    const rollOver = async () => {
      busyRef.current = true;
      try {
        await recorder.stop();
        const uri = recorder.uri;
        if (uri) {
          onClipReadyRef.current({ uri, durationSeconds: VOICE_MAX_SECONDS, mimeType });
        }
        if (activeRef.current && !cancelled) {
          setElapsedMs(0);
          setLevels([]);
          await recorder.prepareToRecordAsync();
          recorder.record();
        }
      } catch {
        activeRef.current = false;
        setIsRecording(false);
        setError('Recording stopped after sending the previous part.');
        await restorePlaybackMode();
      } finally {
        busyRef.current = false;
      }
    };

    void rollOver();
    return () => {
      cancelled = true;
    };
  }, [isRecording, mimeType, recorder, recorderState.durationMillis, recorderState.metering, restorePlaybackMode]);

  const finish = useCallback(async () => {
    if (!activeRef.current || busyRef.current) return;
    busyRef.current = true;
    activeRef.current = false;
    try {
      const durationMs = Math.max(recorderState.durationMillis, recorder.getStatus().durationMillis);
      await recorder.stop();
      const uri = recorder.uri;
      setIsRecording(false);
      setElapsedMs(0);
      setLevels([]);
      await restorePlaybackMode();
      if (durationMs < 1000 || !uri) {
        setError('Voice message is too short.');
      } else {
        onClipReadyRef.current({ uri, durationSeconds: toDurationSeconds(durationMs), mimeType });
      }
    } catch {
      setIsRecording(false);
      setElapsedMs(0);
      setLevels([]);
      await restorePlaybackMode();
      setError('Could not save the voice message. Please try again.');
    } finally {
      busyRef.current = false;
    }
  }, [mimeType, recorder, recorderState.durationMillis, restorePlaybackMode]);

  const cancel = useCallback(async () => {
    if (!activeRef.current || busyRef.current) return;
    busyRef.current = true;
    activeRef.current = false;
    try {
      await recorder.stop().catch(() => {});
      setIsRecording(false);
      setElapsedMs(0);
      setLevels([]);
      setError(null);
      await restorePlaybackMode();
    } finally {
      busyRef.current = false;
    }
  }, [recorder, restorePlaybackMode]);

  useEffect(() => {
    return () => {
      if (activeRef.current) {
        activeRef.current = false;
        void recorder.stop().catch(() => {});
        void setAudioModeAsync({ allowsRecording: false }).catch(() => {});
      }
    };
  }, [recorder]);

  return {
    isRecording,
    isStarting,
    elapsedMs,
    levels,
    error,
    start,
    finish,
    cancel,
  };
}
