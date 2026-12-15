package services.applicationapi.tripplan.service.groupchat;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import services.applicationapi.tripplan.configurations.GroupChatVoiceProperties;
import services.applicationapi.tripplan.configurations.ImageKitProperties;
import services.applicationapi.tripplan.service.exceptions.GroupChatVoiceStorageException;
import tools.jackson.databind.JsonNode;

@Component
public class ImageKitGroupChatVoiceStorage implements GroupChatVoiceStorage {

    private static final Logger log = LoggerFactory.getLogger(ImageKitGroupChatVoiceStorage.class);
    private static final String VOICE_FOLDER_PREFIX = "/walkaround/group-chat-voice/";

    private final RestClient client;
    private final ImageKitProperties properties;
    private final GroupChatVoiceProperties voiceProperties;

    public ImageKitGroupChatVoiceStorage(
            @Qualifier("imageKitRestClient") RestClient client,
            ImageKitProperties properties,
            GroupChatVoiceProperties voiceProperties
    ) {
        this.client = client;
        this.properties = properties;
        this.voiceProperties = voiceProperties;
    }

    @Override
    public StoredVoice upload(UUID groupId, UUID messageId, byte[] data, String extension, String contentType) {
        requireConfigured();
        String folder = "/walkaround/group-chat-voice/" + groupId;
        String fileName = messageId + "-" + UUID.randomUUID() + "." + extension;
        String expectedPath = folder + "/" + fileName;

        HttpHeaders fileHeaders = new HttpHeaders();
        fileHeaders.setContentType(MediaType.parseMediaType(contentType));
        ByteArrayResource file = new ByteArrayResource(data) {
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
        parts.add("responseFields", "isPrivateFile");

        try {
            JsonNode response = client.post()
                    .uri(properties.uploadUrl())
                    .header(HttpHeaders.AUTHORIZATION, authorization())
                    .contentType(MediaType.MULTIPART_FORM_DATA)
                    .body(parts)
                    .retrieve()
                    .body(JsonNode.class);
            String fileId = response == null ? "" : response.path("fileId").asText();
            if (!fileId.matches("[A-Za-z0-9_-]{1,200}")
                    || !expectedPath.equals(response.path("filePath").asText())
                    || !response.path("isPrivateFile").asBoolean()) {
                if (fileId.matches("[A-Za-z0-9_-]{1,200}")) {
                    delete(new StoredVoice(fileId, expectedPath));
                }
                log.warn("ImageKit returned incomplete voice metadata for message {}", messageId);
                throw new GroupChatVoiceStorageException("Voice message upload could not be completed");
            }
            log.info("Uploaded group chat voice message {} in group {}", messageId, groupId);
            return new StoredVoice(fileId, expectedPath);
        } catch (RestClientResponseException exception) {
            String requestId = exception.getResponseHeaders() == null ? null
                    : exception.getResponseHeaders().getFirst("x-ik-requestId");
            log.warn("ImageKit voice upload returned HTTP {} for message {} (request ID {})",
                    exception.getStatusCode().value(), messageId, requestId);
            throw new GroupChatVoiceStorageException("Voice message storage is temporarily unavailable");
        } catch (RestClientException exception) {
            log.warn("ImageKit voice upload failed for message {}: {}", messageId,
                    exception.getClass().getSimpleName());
            throw new GroupChatVoiceStorageException("Voice message storage is temporarily unavailable");
        }
    }

    @Override
    public String signedUrl(String filePath) {
        requireConfigured();
        if (filePath == null || !filePath.startsWith(VOICE_FOLDER_PREFIX)) {
            throw new GroupChatVoiceStorageException("Voice message path is invalid");
        }
        String expiry = String.valueOf(Instant.now().plus(voiceProperties.signedUrlTtl()).getEpochSecond());
        String path = filePath.substring(1);
        try {
            Mac mac = Mac.getInstance("HmacSHA1");
            mac.init(new SecretKeySpec(properties.privateKey().getBytes(StandardCharsets.UTF_8), "HmacSHA1"));
            String signature = HexFormat.of().formatHex(mac.doFinal((path + expiry)
                    .getBytes(StandardCharsets.UTF_8)));
            return properties.urlEndpoint().replaceAll("/+$", "") + filePath
                    + "?ik-t=" + expiry + "&ik-s=" + signature;
        } catch (GeneralSecurityException exception) {
            throw new GroupChatVoiceStorageException("Voice message access is temporarily unavailable");
        }
    }

    @Override
    public void delete(StoredVoice voice) {
        if (voice == null || properties.privateKey().isBlank()) return;
        String fileId = voice.fileId();
        if (fileId == null || !fileId.matches("[A-Za-z0-9_-]{1,200}")) return;
        try {
            client.delete()
                    .uri(properties.filesUrl() + "/" + fileId)
                    .header(HttpHeaders.AUTHORIZATION, authorization())
                    .retrieve()
                    .toBodilessEntity();
        } catch (RestClientException exception) {
            log.warn("Could not remove unused ImageKit file {}: {}", fileId,
                    exception.getClass().getSimpleName());
        }
    }

    private void requireConfigured() {
        if (properties.privateKey().isBlank() || properties.urlEndpoint().isBlank()) {
            throw new GroupChatVoiceStorageException("Voice message uploads are not configured");
        }
    }

    private String authorization() {
        String credentials = properties.privateKey() + ":";
        return "Basic " + Base64.getEncoder().encodeToString(
                credentials.getBytes(StandardCharsets.UTF_8));
    }
}
