package services.applicationapi.tripplan;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import services.applicationapi.tripplan.configurations.GroupChatVoiceProperties;
import services.applicationapi.tripplan.service.exceptions.GroupChatInvalidMessageException;
import services.applicationapi.tripplan.service.groupchat.AudioGroupChatVoiceValidator;

class GroupChatVoiceValidatorTest {

    private final AudioGroupChatVoiceValidator validator =
            new AudioGroupChatVoiceValidator(new GroupChatVoiceProperties(2_097_152L, 60, Duration.ofMinutes(5)));

    @Test
    void acceptsValidM4aAndWebmAudioBytes() {
        byte[] m4a = new byte[]{0x00, 0x00, 0x00, 0x18, 'f', 't', 'y', 'p', 'M', '4', 'A', ' '};
        var m4aResult = validator.validate(
                new MockMultipartFile("audio", "voice.m4a", "audio/mp4", m4a), 12);
        assertThat(m4aResult.extension()).isEqualTo("m4a");
        assertThat(m4aResult.metadata().contentType()).isEqualTo("audio/mp4");
        assertThat(m4aResult.metadata().durationSeconds()).isEqualTo(12);
        assertThat(m4aResult.metadata().sizeBytes()).isEqualTo(m4a.length);
        assertThat(m4aResult.sha256()).hasSize(64);

        byte[] webm = new byte[]{0x1A, 0x45, (byte) 0xDF, (byte) 0xA3, 0x01, 0x02};
        var webmResult = validator.validate(
                new MockMultipartFile("audio", "voice.webm", "audio/webm", webm), 60);
        assertThat(webmResult.extension()).isEqualTo("webm");
        assertThat(webmResult.metadata().contentType()).isEqualTo("audio/webm");
        assertThat(webmResult.metadata().durationSeconds()).isEqualTo(60);
        assertThat(webmResult.metadata().sizeBytes()).isEqualTo(webm.length);
        assertThat(webmResult.sha256()).hasSize(64);
    }

    @Test
    void rejectsEmptyOversizedInvalidDurationAndUnsupportedAudio() {
        byte[] m4a = new byte[]{0x00, 0x00, 0x00, 0x18, 'f', 't', 'y', 'p', 'M', '4', 'A', ' '};

        assertThatThrownBy(() -> validator.validate(
                new MockMultipartFile("audio", "voice.m4a", "audio/mp4", new byte[0]), 5))
                .isInstanceOf(GroupChatInvalidMessageException.class);
        assertThatThrownBy(() -> validator.validate(null, 5))
                .isInstanceOf(GroupChatInvalidMessageException.class);

        byte[] oversized = new byte[2_097_153];
        System.arraycopy(m4a, 0, oversized, 0, m4a.length);
        assertThatThrownBy(() -> validator.validate(
                new MockMultipartFile("audio", "voice.m4a", "audio/mp4", oversized), 10))
                .isInstanceOf(GroupChatInvalidMessageException.class);

        assertThatThrownBy(() -> validator.validate(
                new MockMultipartFile("audio", "voice.m4a", "audio/mp4", m4a), null))
                .isInstanceOf(GroupChatInvalidMessageException.class);
        assertThatThrownBy(() -> validator.validate(
                new MockMultipartFile("audio", "voice.m4a", "audio/mp4", m4a), 0))
                .isInstanceOf(GroupChatInvalidMessageException.class);
        assertThatThrownBy(() -> validator.validate(
                new MockMultipartFile("audio", "voice.m4a", "audio/mp4", m4a), -1))
                .isInstanceOf(GroupChatInvalidMessageException.class);
        assertThatThrownBy(() -> validator.validate(
                new MockMultipartFile("audio", "voice.m4a", "audio/mp4", m4a), 61))
                .isInstanceOf(GroupChatInvalidMessageException.class);

        byte[] mp3 = "ID3\u0003\u0000\u0000\u0000\u0000".getBytes(StandardCharsets.US_ASCII);
        assertThatThrownBy(() -> validator.validate(
                new MockMultipartFile("audio", "fake.m4a", "audio/mp4", mp3), 5))
                .isInstanceOf(GroupChatInvalidMessageException.class);
    }
}
