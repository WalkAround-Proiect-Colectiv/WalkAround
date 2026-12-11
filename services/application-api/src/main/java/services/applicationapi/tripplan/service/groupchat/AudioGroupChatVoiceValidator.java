package services.applicationapi.tripplan.service.groupchat;

import java.io.IOException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;
import services.applicationapi.tripplan.configurations.GroupChatVoiceProperties;
import services.applicationapi.tripplan.model.GroupChatVoiceMetadata;
import services.applicationapi.tripplan.service.exceptions.GroupChatInvalidMessageException;

@Component
@EnableConfigurationProperties(GroupChatVoiceProperties.class)
public class AudioGroupChatVoiceValidator implements GroupChatVoiceValidator {

    private final GroupChatVoiceProperties properties;

    public AudioGroupChatVoiceValidator(GroupChatVoiceProperties properties) {
        this.properties = properties;
    }

    @Override
    public ValidatedVoice validate(MultipartFile audio, Integer durationSeconds) {
        if (audio == null || audio.isEmpty()) {
            throw invalid("Record a voice message first");
        }
        if (durationSeconds == null || durationSeconds < 1 || durationSeconds > properties.maxDurationSeconds()) {
            throw invalid("Voice message duration must be between 1 and "
                    + properties.maxDurationSeconds() + " seconds");
        }
        if (audio.getSize() > properties.maxBytes()) {
            throw invalid("The voice message exceeds the upload size limit");
        }

        try (var stream = audio.getInputStream()) {
            byte[] bytes = stream.readNBytes((int) properties.maxBytes() + 1);
            if (bytes.length == 0) {
                throw invalid("Record a voice message first");
            }
            if (bytes.length > properties.maxBytes()) {
                throw invalid("The voice message exceeds the upload size limit");
            }

            DetectedFormat format = detectFormat(bytes);
            String hash = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
            return new ValidatedVoice(
                    bytes,
                    format.extension(),
                    hash,
                    new GroupChatVoiceMetadata(format.contentType(), durationSeconds, bytes.length)
            );
        } catch (IOException exception) {
            throw invalid("The voice message could not be read");
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException(exception);
        }
    }

    private DetectedFormat detectFormat(byte[] bytes) {
        // Inspect magic bytes instead of trusting client-supplied headers or filenames.
        if (bytes.length >= 8 && bytes[4] == 'f' && bytes[5] == 't' && bytes[6] == 'y' && bytes[7] == 'p') {
            return new DetectedFormat("audio/mp4", "m4a");
        }
        if (bytes.length >= 4 && bytes[0] == 0x1A && bytes[1] == 0x45
                && bytes[2] == (byte) 0xDF && bytes[3] == (byte) 0xA3) {
            return new DetectedFormat("audio/webm", "webm");
        }
        throw invalid("Voice messages must be M4A or WebM audio");
    }

    private GroupChatInvalidMessageException invalid(String message) {
        return new GroupChatInvalidMessageException(message);
    }

    private record DetectedFormat(String contentType, String extension) {
    }
}
