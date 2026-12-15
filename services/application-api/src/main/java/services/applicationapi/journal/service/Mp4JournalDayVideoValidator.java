package services.applicationapi.journal.service;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.channels.Channels;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import org.mp4parser.IsoFile;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;
import services.applicationapi.journal.configuration.JournalDayMediaProperties;

@Component
public class Mp4JournalDayVideoValidator implements JournalDayVideoValidator {
    private final JournalDayMediaProperties properties;

    public Mp4JournalDayVideoValidator(JournalDayMediaProperties properties) {
        this.properties = properties;
    }

    @Override
    public ValidVideo validate(MultipartFile file) {
        if (file == null || file.isEmpty() || !"video/mp4".equalsIgnoreCase(file.getContentType())) {
            throw new JournalDayException(HttpStatus.BAD_REQUEST, "Choose a valid MP4 video.");
        }
        if (file.getSize() > properties.videoMaxBytes()) {
            throw new JournalDayException(HttpStatus.CONTENT_TOO_LARGE, "The selected video is too large.");
        }
        try {
            byte[] bytes = file.getBytes();
            int duration;
            try (IsoFile mp4 = new IsoFile(Channels.newChannel(new ByteArrayInputStream(bytes)))) {
                var movie = mp4.getMovieBox();
                if (movie == null || movie.getMovieHeaderBox() == null) throw new IOException("Missing MP4 movie header");
                long timescale = movie.getMovieHeaderBox().getTimescale();
                long ticks = movie.getMovieHeaderBox().getDuration();
                if (timescale <= 0 || ticks <= 0) throw new IOException("Invalid MP4 duration");
                duration = Math.toIntExact(Math.ceilDiv(ticks, timescale));
            }
            if (duration > properties.videoMaxDurationSeconds()) {
                throw new JournalDayException(HttpStatus.BAD_REQUEST, "The selected video is too long.");
            }
            String sha256 = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
            return new ValidVideo(bytes, sha256, duration);
        } catch (JournalDayException exception) {
            throw exception;
        } catch (IOException | NoSuchAlgorithmException | RuntimeException exception) {
            throw new JournalDayException(HttpStatus.BAD_REQUEST, "Could not read the selected MP4 video.");
        }
    }
}
