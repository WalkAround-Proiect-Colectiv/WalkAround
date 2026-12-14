import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Pause, Play } from 'lucide-react-native';
import { getGroupChatVoiceUrl, type GroupChatMessage } from '../api/groupChat';
import { formatVoiceDuration, voiceWaveform } from '../voice/voiceMessage';
import { claimPlayback, releasePlayback } from '../voice/voicePlayback';
import GroupChatQuote from './GroupChatQuote';

const BLUE = '#0065EB';

interface Props {
  groupId: string;
  message: GroupChatMessage;
  own: boolean;
  onNavigateReply?: (messageId: string) => void;
  replyNavigationDisabled?: boolean;
}

/**
 * Renders a themed voice message bubble with lazy signed-URL fetching,
 * waveform progress visualization, and single-active-playback coordination.
 */
export default function GroupChatVoiceCard({
  groupId,
  message,
  own,
  onNavigateReply,
  replyNavigationDisabled,
}: Props) {
  const voice = message.voice;
  const player = useAudioPlayer(null, { updateInterval: 150 });
  const status = useAudioPlayerStatus(player);

  const urlRef = useRef<string | null>(null);
  const retriedRef = useRef(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stopPlayback = useCallback(() => {
    player.pause();
  }, [player]);

  useEffect(() => {
    if (status.didJustFinish) {
      void player.seekTo(0);
      releasePlayback(stopPlayback);
    }
  }, [player, status.didJustFinish, stopPlayback]);

  useEffect(() => {
    return () => {
      releasePlayback(stopPlayback);
    };
  }, [stopPlayback]);

  const bars = useMemo(() => voiceWaveform(message.id, 28), [message.id]);

  if (!voice) return null;

  const totalSeconds = status.duration > 0 ? status.duration : voice.durationSeconds;
  const progress = totalSeconds > 0
    ? Math.min(1, Math.max(0, status.currentTime / totalSeconds))
    : 0;
  const displayedDuration = status.playing || status.currentTime > 0
    ? formatVoiceDuration(Math.max(0, Math.ceil(totalSeconds - status.currentTime)))
    : formatVoiceDuration(voice.durationSeconds);

  async function fetchAndLoad(): Promise<void> {
    const { url } = await getGroupChatVoiceUrl(groupId, message.id);
    if (new URL(url).protocol !== 'https:') {
      throw new Error('The voice message link is invalid.');
    }
    urlRef.current = url;
    player.replace({ uri: url });
    claimPlayback(stopPlayback);
    player.play();
  }

  async function togglePlay() {
    if (loading) return;
    if (status.playing) {
      player.pause();
      releasePlayback(stopPlayback);
      return;
    }
    if (Platform.OS === 'ios' && voice?.contentType === 'audio/webm') {
      setError("This voice message format isn't supported on this device.");
      return;
    }

    setError(null);
    if (urlRef.current && status.isLoaded) {
      try {
        claimPlayback(stopPlayback);
        player.play();
        return;
      } catch {
        // Fall through to refresh the signed URL once.
      }
    }

    setLoading(true);
    try {
      await fetchAndLoad();
    } catch {
      if (!retriedRef.current && urlRef.current) {
        retriedRef.current = true;
        urlRef.current = null;
        try {
          await fetchAndLoad();
          return;
        } catch {
          // Fall through to inline error message.
        }
      }
      setError(
        Platform.OS === 'ios' && voice?.contentType === 'audio/webm'
          ? "This voice message format isn't supported on this device."
          : 'Could not play voice message.',
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={[styles.card, own ? styles.ownCard : styles.otherCard]}>
      {!own && <Text style={styles.sender}>{message.senderName}</Text>}
      <GroupChatQuote
        reply={message.replyTo}
        onNavigate={onNavigateReply}
        disabled={replyNavigationDisabled}
      />
      <View style={styles.controlsRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={status.playing ? 'Pause voice message' : 'Play voice message'}
          disabled={loading}
          onPress={() => { void togglePlay(); }}
          style={[styles.playButton, own ? styles.ownPlayButton : styles.otherPlayButton]}
        >
          {loading ? (
            <ActivityIndicator size="small" color={own ? '#fff' : BLUE} />
          ) : status.playing ? (
            <Pause size={17} color={own ? '#fff' : BLUE} fill={own ? '#fff' : BLUE} />
          ) : (
            <Play size={17} color={own ? '#fff' : BLUE} fill={own ? '#fff' : BLUE} />
          )}
        </Pressable>

        <View style={styles.waveform}>
          {bars.map((heightRatio, index) => {
            const played = progress > 0 && index / bars.length <= progress;
            return (
              <View
                key={index}
                style={[
                  styles.waveBar,
                  { height: Math.round(6 + heightRatio * 18) },
                  own
                    ? (played ? styles.ownBarPlayed : styles.ownBarUnplayed)
                    : (played ? styles.otherBarPlayed : styles.otherBarUnplayed),
                ]}
              />
            );
          })}
        </View>

        <Text style={[styles.duration, own ? styles.ownDuration : styles.otherDuration]}>
          {displayedDuration}
        </Text>
      </View>

      {error && (
        <Text accessibilityRole="alert" style={own ? styles.ownError : styles.otherError}>
          {error}
        </Text>
      )}

      <Text style={own ? styles.ownTime : styles.time}>
        {new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '82%',
    maxWidth: 320,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 6,
  },
  ownCard: {
    alignSelf: 'flex-end',
    backgroundColor: BLUE,
    borderBottomRightRadius: 6,
    shadowColor: BLUE,
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  otherCard: {
    alignSelf: 'flex-start',
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#E7ECF4',
    borderBottomLeftRadius: 6,
    shadowColor: '#33415C',
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  sender: {
    color: '#23012C',
    fontWeight: '800',
    fontSize: 11,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  playButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ownPlayButton: {
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  otherPlayButton: {
    backgroundColor: '#EAF3FF',
  },
  waveform: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 2,
    height: 28,
  },
  waveBar: {
    width: 2.5,
    borderRadius: 2,
  },
  ownBarPlayed: {
    backgroundColor: '#fff',
  },
  ownBarUnplayed: {
    backgroundColor: 'rgba(255,255,255,0.45)',
  },
  otherBarPlayed: {
    backgroundColor: BLUE,
  },
  otherBarUnplayed: {
    backgroundColor: '#C5D6EE',
  },
  duration: {
    fontSize: 11,
    fontWeight: '700',
    minWidth: 32,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  ownDuration: {
    color: '#fff',
  },
  otherDuration: {
    color: '#46566D',
  },
  ownError: {
    color: '#FFE1E4',
    fontSize: 11,
  },
  otherError: {
    color: '#C51B2D',
    fontSize: 11,
  },
  ownTime: {
    color: '#D9E9FF',
    fontSize: 10,
    alignSelf: 'flex-end',
  },
  time: {
    color: '#8793A3',
    fontSize: 10,
    alignSelf: 'flex-end',
  },
});
