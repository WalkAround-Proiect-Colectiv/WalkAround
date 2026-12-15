package services.applicationapi.journal.service;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import services.applicationapi.journal.configuration.JournalImageKitProperties;
import tools.jackson.databind.JsonNode;

@Component
public class ImageKitJournalDayMediaStorage implements JournalDayMediaStorage {
    private static final Logger log = LoggerFactory.getLogger(ImageKitJournalDayMediaStorage.class);

    private final JournalCoverImageStorage covers;
    private final JournalImageKitProperties imageKit;
    private final RestClient client;

    public ImageKitJournalDayMediaStorage(JournalCoverImageStorage covers, JournalImageKitProperties imageKit,
                                         @Qualifier("journalDayMediaRestClient") RestClient client) {
        this.covers = covers;
        this.imageKit = imageKit;
        this.client = client;
    }

    @Override
    public StoredFile uploadImage(UUID owner, UUID tripId, byte[] jpeg) {
        var stored = covers.upload(owner, tripId, UUID.randomUUID(), jpeg);
        return new StoredFile(stored.fileId(), stored.filePath());
    }

    @Override
    public StoredFile uploadVideo(UUID owner, UUID tripId, UUID mediaId, byte[] mp4) {
        return uploadBinary(owner, tripId, mediaId, mp4, "mp4", "video/mp4");
    }

    @Override
    public StoredFile uploadVoice(UUID owner, UUID tripId, UUID mediaId, byte[] audio,
                                  String extension, String contentType) {
        return uploadBinary(owner, tripId, mediaId, audio, extension, contentType);
    }

    private StoredFile uploadBinary(UUID owner, UUID tripId, UUID mediaId, byte[] data,
                                    String extension, String contentType) {
        if (!covers.isConfigured()) {
            throw new JournalDayException(HttpStatus.SERVICE_UNAVAILABLE, "Journal media storage is not configured.");
        }
        String folder = JournalCoverImageStorage.ROOT_FOLDER + owner + "/" + tripId;
        String fileName = mediaId + "-" + UUID.randomUUID() + "." + extension;
        String expectedPath = folder + "/" + fileName;
        var bytes = new ByteArrayResource(data) {
            @Override
            public String getFilename() {
                return fileName;
            }
        };
        var fileHeaders = new HttpHeaders();
        fileHeaders.setContentType(MediaType.valueOf(contentType));
        var parts = new LinkedMultiValueMap<String, Object>();
        parts.add("file", new HttpEntity<>(bytes, fileHeaders));
        parts.add("fileName", fileName);
        parts.add("folder", folder);
        parts.add("useUniqueFileName", "false");
        parts.add("overwriteFile", "false");
        parts.add("isPrivateFile", "true");
        parts.add("responseFields", "isPrivateFile");

        try {
            JsonNode response = client.post()
                    .uri(imageKit.uploadUrl())
                    .header(HttpHeaders.AUTHORIZATION, authorization())
                    .contentType(MediaType.MULTIPART_FORM_DATA)
                    .body(parts)
                    .retrieve()
                    .body(JsonNode.class);
            String fileId = response == null ? "" : response.path("fileId").asString("");
            String filePath = response == null ? "" : response.path("filePath").asString("");
            String fileType = response == null ? "" : response.path("fileType").asString("");
            if (!fileId.matches("[A-Za-z0-9_-]{1,200}") || !expectedPath.equals(filePath)
                    || "image".equals(fileType) || !response.path("isPrivateFile").asBoolean()) {
                if (fileId.matches("[A-Za-z0-9_-]{1,200}")) covers.delete(fileId);
                log.warn("ImageKit returned invalid journal media metadata for media {}", mediaId);
                throw new JournalDayException(HttpStatus.SERVICE_UNAVAILABLE, "Media upload is temporarily unavailable.");
            }
            return new StoredFile(fileId, filePath);
        } catch (RestClientResponseException exception) {
            log.warn("ImageKit media upload returned HTTP {} for media {}", exception.getStatusCode().value(), mediaId);
            throw new JournalDayException(HttpStatus.SERVICE_UNAVAILABLE, "Media upload is temporarily unavailable.");
        } catch (RestClientException exception) {
            log.warn("ImageKit media upload failed for media {}: {}", mediaId, exception.getClass().getSimpleName());
            throw new JournalDayException(HttpStatus.SERVICE_UNAVAILABLE, "Media upload is temporarily unavailable.");
        }
    }

    @Override
    public String url(String filePath) {
        return covers.imageUrl(filePath);
    }

    @Override
    public String thumbnailUrl(String filePath) {
        return covers.thumbnailUrl(filePath);
    }

    @Override
    public void delete(String fileId) {
        covers.delete(fileId);
    }

    private String authorization() {
        return "Basic " + Base64.getEncoder().encodeToString(
                (imageKit.privateKey() + ":").getBytes(StandardCharsets.UTF_8));
    }
}
