package services.applicationapi.journal.service;

import java.io.IOException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;
import services.applicationapi.journal.configuration.JournalDayMediaProperties;

@Component
public class AudioJournalDayVoiceValidator implements JournalDayVoiceValidator {
    private final JournalDayMediaProperties properties;

    public AudioJournalDayVoiceValidator(JournalDayMediaProperties properties) {
        this.properties = properties;
    }

    @Override
    public ValidVoice validate(MultipartFile file, Integer durationSeconds) {
        if (file == null || file.isEmpty()) {
            throw invalid("Record a voice clip first.");
        }
        if (durationSeconds == null || durationSeconds < 1
                || durationSeconds > properties.voiceMaxDurationSeconds()) {
            throw invalid("Voice clips must be between 1 and "
                    + properties.voiceMaxDurationSeconds() + " seconds.");
        }
        if (file.getSize() > properties.voiceMaxBytes()) {
            throw new JournalDayException(HttpStatus.CONTENT_TOO_LARGE, "The voice clip is too large.");
        }
        try (var stream = file.getInputStream()) {
            byte[] bytes = stream.readNBytes(Math.toIntExact(Math.min(properties.voiceMaxBytes(),
                    Integer.MAX_VALUE - 1L)) + 1);
            if (bytes.length == 0 || bytes.length > properties.voiceMaxBytes()) {
                throw invalid("The voice clip is empty or too large.");
            }
            String contentType;
            String extension;
            if (bytes.length >= 8 && bytes[4] == 'f' && bytes[5] == 't'
                    && bytes[6] == 'y' && bytes[7] == 'p') {
                contentType = "audio/mp4";
                extension = "m4a";
            } else if (bytes.length >= 4 && bytes[0] == 0x1A && bytes[1] == 0x45
                    && bytes[2] == (byte) 0xDF && bytes[3] == (byte) 0xA3) {
                contentType = "audio/webm";
                extension = "webm";
            } else {
                throw invalid("Voice clips must be M4A or WebM audio.");
            }
            String sha256 = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
            return new ValidVoice(bytes, sha256, contentType, extension, durationSeconds);
        } catch (JournalDayException exception) {
            throw exception;
        } catch (IOException exception) {
            throw invalid("Could not read the voice clip.");
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException(exception);
        }
    }

    private JournalDayException invalid(String message) {
        return new JournalDayException(HttpStatus.BAD_REQUEST, message);
    }
}
