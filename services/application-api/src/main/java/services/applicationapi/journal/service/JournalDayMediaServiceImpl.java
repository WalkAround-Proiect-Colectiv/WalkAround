package services.applicationapi.journal.service;

import java.io.IOException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;
import services.applicationapi.journal.configuration.JournalDayMediaProperties;
import services.applicationapi.journal.dto.JournalDayMedia;
import services.applicationapi.journal.repository.JournalDayMediaRepository;
import services.applicationapi.journal.repository.JournalDayRepository;

@Service
public class JournalDayMediaServiceImpl implements JournalDayMediaService {
    private static final Logger log = LoggerFactory.getLogger(JournalDayMediaServiceImpl.class);

    private final JournalDayRepository days;
    private final JournalDayMediaRepository media;
    private final JournalDayMediaStorage storage;
    private final JournalCoverImageProcessor images;
    private final JournalDayVideoValidator videos;
    private final JournalDayVoiceValidator voices;
    private final JournalDayMediaProperties properties;
    private final TransactionTemplate transactions;

    public JournalDayMediaServiceImpl(JournalDayRepository days, JournalDayMediaRepository media,
                                      JournalDayMediaStorage storage, JournalCoverImageProcessor images,
                                      JournalDayVideoValidator videos, JournalDayVoiceValidator voices,
                                      JournalDayMediaProperties properties,
                                      TransactionTemplate transactions) {
        this.days = days;
        this.media = media;
        this.storage = storage;
        this.images = images;
        this.videos = videos;
        this.voices = voices;
        this.properties = properties;
        this.transactions = transactions;
    }

    @Override
    public List<JournalDayMedia> list(UUID owner, UUID tripId, UUID dayId) {
        requireDay(owner, tripId, dayId);
        return media.list(dayId).stream().map(this::response).toList();
    }

    @Override
    public JournalDayMedia get(UUID owner, UUID tripId, UUID dayId, UUID mediaId) {
        requireDay(owner, tripId, dayId);
        return response(requireMedia(dayId, mediaId));
    }

    @Override
    public JournalDayMedia upload(UUID owner, UUID tripId, UUID dayId, UUID mediaId,
                                  String kind, MultipartFile file, Integer durationSeconds) {
        requireDay(owner, tripId, dayId);
        if (mediaId == null || (!"IMAGE".equals(kind) && !"VIDEO".equals(kind)
                && !"VOICE".equals(kind))) {
            throw new JournalDayException(HttpStatus.BAD_REQUEST, "Choose an image, MP4 video, or voice clip.");
        }
        byte[] bytes;
        String sha256;
        String contentType;
        String extension = null;
        Integer duration = null;
        if ("IMAGE".equals(kind)) {
            if (file == null || file.getContentType() == null
                    || !List.of("image/jpeg", "image/png").contains(file.getContentType())) {
                throw new JournalDayException(HttpStatus.BAD_REQUEST, "Choose a JPEG or PNG image.");
            }
            try {
                bytes = images.process(file.getBytes());
            } catch (IOException exception) {
                throw new JournalDayException(HttpStatus.BAD_REQUEST, "Could not read the selected image.");
            }
            sha256 = digest(bytes);
            contentType = "image/jpeg";
        } else if ("VIDEO".equals(kind)) {
            var video = videos.validate(file);
            bytes = video.bytes();
            sha256 = video.sha256();
            duration = video.durationSeconds();
            contentType = "video/mp4";
        } else {
            var voice = voices.validate(file, durationSeconds);
            bytes = voice.bytes();
            sha256 = voice.sha256();
            duration = voice.durationSeconds();
            contentType = voice.contentType();
            extension = voice.extension();
        }
        Integer mediaDuration = duration;
        String storedContentType = contentType;
        var existing = media.find(dayId, mediaId);
        if (existing.isPresent()) return sameUpload(existing.get(), kind, sha256);
        if (media.count(dayId) >= properties.maxItems()) {
            throw new JournalDayException(HttpStatus.BAD_REQUEST, "This day has reached its media limit.");
        }
        var uploaded = "IMAGE".equals(kind) ? storage.uploadImage(owner, tripId, bytes)
                : "VIDEO".equals(kind) ? storage.uploadVideo(owner, tripId, mediaId, bytes)
                : storage.uploadVoice(owner, tripId, mediaId, bytes, extension, contentType);
        JournalDayMediaRepository.Stored saved;
        try {
            saved = transactions.execute(status -> {
                if (!media.lockDay(owner, tripId, dayId)) {
                    throw new JournalDayException(HttpStatus.NOT_FOUND, "Journal day not found.");
                }
                var previous = media.find(dayId, mediaId);
                if (previous.isPresent()) return previous.get();
                if (media.count(dayId) >= properties.maxItems()) {
                    throw new JournalDayException(HttpStatus.BAD_REQUEST, "This day has reached its media limit.");
                }
                media.create(mediaId, dayId, kind, uploaded.fileId(), uploaded.filePath(), sha256,
                        mediaDuration, storedContentType, bytes.length);
                return requireMedia(dayId, mediaId);
            });
        } catch (RuntimeException exception) {
            storage.delete(uploaded.fileId());
            throw exception;
        }
        if (saved == null || !saved.fileId().equals(uploaded.fileId())) {
            storage.delete(uploaded.fileId());
            if (saved == null) throw new JournalDayException(HttpStatus.INTERNAL_SERVER_ERROR, "Could not save this media.");
            return sameUpload(saved, kind, sha256);
        }
        log.info("Journal day media {} uploaded for day {}", mediaId, dayId);
        return response(saved);
    }

    @Override
    public void delete(UUID owner, UUID tripId, UUID dayId, UUID mediaId) {
        String fileId = transactions.execute(status -> {
            if (!media.lockDay(owner, tripId, dayId)) {
                throw new JournalDayException(HttpStatus.NOT_FOUND, "Journal day not found.");
            }
            var stored = requireMedia(dayId, mediaId);
            media.delete(dayId, mediaId);
            return stored.fileId();
        });
        if (fileId != null) storage.delete(fileId);
        log.info("Journal day media {} deleted from day {}", mediaId, dayId);
    }

    private JournalDayMedia sameUpload(JournalDayMediaRepository.Stored stored, String kind, String sha256) {
        if (!stored.kind().equals(kind) || !stored.sha256().equals(sha256)) {
            throw new JournalDayException(HttpStatus.CONFLICT, "This media request was already used for a different file.");
        }
        return response(stored);
    }

    private JournalDayMedia response(JournalDayMediaRepository.Stored stored) {
        return new JournalDayMedia(stored.id(), stored.kind(), storage.url(stored.filePath()),
                "IMAGE".equals(stored.kind()) ? storage.thumbnailUrl(stored.filePath()) : null,
                stored.durationSeconds(), stored.contentType(), stored.sizeBytes());
    }

    private void requireDay(UUID owner, UUID tripId, UUID dayId) {
        if (days.find(owner, tripId, dayId).isEmpty()) {
            throw new JournalDayException(HttpStatus.NOT_FOUND, "Journal day not found.");
        }
    }

    private JournalDayMediaRepository.Stored requireMedia(UUID dayId, UUID mediaId) {
        return media.find(dayId, mediaId)
                .orElseThrow(() -> new JournalDayException(HttpStatus.NOT_FOUND, "Journal media not found."));
    }

    private String digest(byte[] bytes) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException(exception);
        }
    }
}
