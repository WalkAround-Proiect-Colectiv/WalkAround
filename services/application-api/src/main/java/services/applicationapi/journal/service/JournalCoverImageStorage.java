package services.applicationapi.journal.service;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.time.Clock;
import java.util.Base64;
import java.util.HexFormat;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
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
import org.springframework.web.server.ResponseStatusException;
import services.applicationapi.journal.configuration.JournalCoverImageProperties;
import services.applicationapi.journal.configuration.JournalImageKitProperties;
import tools.jackson.databind.JsonNode;

@Component
public class JournalCoverImageStorage {

    public record StoredCover(String fileId, String filePath) {}

    static final String ROOT_FOLDER = "/walkaround/journal-trips/";
    private static final Logger log = LoggerFactory.getLogger(JournalCoverImageStorage.class);
    private static final String FILE_ID = "[A-Za-z0-9_-]{1,200}";
    private static final long EXPIRY_STEP_SECONDS = 600;

    private final RestClient client;
    private final JournalImageKitProperties imageKit;
    private final JournalCoverImageProperties properties;
    private final Clock clock;

    @Autowired
    public JournalCoverImageStorage(
            @Qualifier("journalImageKitRestClient") RestClient client,
            JournalImageKitProperties imageKit,
            JournalCoverImageProperties properties,
            @Qualifier("journalClock") Clock clock
    ) {
        this.client = client;
        this.imageKit = imageKit;
        this.properties = properties;
        this.clock = clock;
    }

    public boolean isConfigured() {
        return !imageKit.privateKey().isBlank() && !imageKit.urlEndpoint().isBlank();
    }

    public StoredCover upload(UUID ownerId, UUID tripId, UUID imageId, byte[] jpeg) {
        requireConfigured();
        String folder = ROOT_FOLDER + ownerId + "/" + tripId;
        String fileName = imageId + ".jpg";
        String expectedPath = folder + "/" + fileName;

        HttpHeaders fileHeaders = new HttpHeaders();
        fileHeaders.setContentType(MediaType.IMAGE_JPEG);
        ByteArrayResource file = new ByteArrayResource(jpeg) {
            @Override
            public String getFilename() {
                return fileName;
            }
        };
        var parts = new LinkedMultiValueMap<String, Object>();
        parts.add("file", new HttpEntity<>(file, fileHeaders));
        parts.add("fileName", fileName);
        parts.add("folder", folder);
        parts.add("useUniqueFileName", "false");
        parts.add("overwriteFile", "false");
        parts.add("isPrivateFile", "true");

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
            if (!fileId.matches(FILE_ID) || !expectedPath.equals(filePath) || !"image".equals(fileType)) {
                if (fileId.matches(FILE_ID)) {
                    delete(fileId);
                }
                log.warn("ImageKit returned incomplete metadata for journal trip cover {}", tripId);
                throw unavailable();
            }
            return new StoredCover(fileId, expectedPath);
        } catch (RestClientResponseException exception) {
            log.warn("ImageKit upload returned HTTP {} for journal trip cover {}", exception.getStatusCode().value(), tripId);
            throw unavailable();
        } catch (RestClientException exception) {
            log.warn("ImageKit upload failed for journal trip cover {}: {}", tripId, exception.getClass().getSimpleName());
            throw unavailable();
        }
    }

    public String imageUrl(String filePath) {
        if (!isValidPath(filePath) || !isConfigured()) return null;
        return signedUrl(filePath.substring(1));
    }

    public String thumbnailUrl(String filePath) {
        if (!isValidPath(filePath) || !isConfigured()) return null;
        return signedUrl("tr:w-" + properties.thumbnailSize() + ",c-at_max/" + filePath.substring(1));
    }

    public void delete(String fileId) {
        if (!isConfigured() || fileId == null || !fileId.matches(FILE_ID)) {
            return;
        }
        try {
            client.delete()
                    .uri(imageKit.filesUrl() + "/" + fileId)
                    .header(HttpHeaders.AUTHORIZATION, authorization())
                    .retrieve()
                    .toBodilessEntity();
        } catch (RestClientException exception) {
            log.warn("Could not remove ImageKit file {}: {}", fileId, exception.getClass().getSimpleName());
        }
    }

    private String signedUrl(String relativePath) {
        long earliest = clock.instant().plus(imageKit.signedUrlTtl()).getEpochSecond();
        String expiry = String.valueOf(Math.ceilDiv(earliest, EXPIRY_STEP_SECONDS) * EXPIRY_STEP_SECONDS);
        try {
            Mac mac = Mac.getInstance("HmacSHA1");
            mac.init(new SecretKeySpec(imageKit.privateKey().getBytes(StandardCharsets.UTF_8), "HmacSHA1"));
            String signature = HexFormat.of().formatHex(
                    mac.doFinal((relativePath + expiry).getBytes(StandardCharsets.UTF_8)));
            return imageKit.urlEndpoint().replaceAll("/+$", "") + "/" + relativePath
                    + "?ik-t=" + expiry + "&ik-s=" + signature;
        } catch (GeneralSecurityException exception) {
            throw unavailable();
        }
    }

    private static boolean isValidPath(String filePath) {
        return filePath != null && filePath.startsWith(ROOT_FOLDER) && !filePath.contains("..");
    }

    private void requireConfigured() {
        if (!isConfigured()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Cover image storage is not configured.");
        }
    }

    private static ResponseStatusException unavailable() {
        return new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Cover image storage is temporarily unavailable.");
    }

    private String authorization() {
        String credentials = imageKit.privateKey() + ":";
        return "Basic " + Base64.getEncoder().encodeToString(credentials.getBytes(StandardCharsets.UTF_8));
    }
}
