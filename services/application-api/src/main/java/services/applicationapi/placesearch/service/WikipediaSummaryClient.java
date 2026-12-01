package services.applicationapi.placesearch.service;

import java.net.URI;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.util.UriUtils;
import services.applicationapi.placesearch.config.PlaceSearchProperties;
import tools.jackson.databind.JsonNode;

/**
 * Reads the short summary of the Wikipedia article named by an OSM {@code wikipedia} tag
 * ("lang:Title"). Results, including missing articles, are kept in a small in-memory cache;
 * transport failures are not cached so a later request can retry.
 */
@Component
public class WikipediaSummaryClient {

    public record Summary(String text, String url) {}

    private static final Logger log = LoggerFactory.getLogger(WikipediaSummaryClient.class);
    // The language becomes part of the host name, so only plain Wikipedia language codes are accepted.
    private static final Pattern TAG = Pattern.compile("([a-z]{2,3}(?:-[a-z]{2,8})?):(.{1,255})");
    private static final int CACHE_SIZE = 500;
    private static final int MAX_SUMMARY_LENGTH = 1200;

    private final RestClient restClient;
    private final Map<String, Optional<Summary>> cache = Collections.synchronizedMap(
            new LinkedHashMap<>(16, 0.75f, true) {
                @Override
                protected boolean removeEldestEntry(Map.Entry<String, Optional<Summary>> eldest) {
                    return size() > CACHE_SIZE;
                }
            });

    @Autowired
    public WikipediaSummaryClient(PlaceSearchProperties properties) {
        this(restClient(properties));
    }

    WikipediaSummaryClient(RestClient restClient) {
        this.restClient = restClient;
    }

    public Summary summary(String wikipediaTag) {
        Matcher matcher = wikipediaTag == null ? null : TAG.matcher(wikipediaTag.trim());
        if (matcher == null || !matcher.matches()) return null;
        String language = matcher.group(1);
        String title = matcher.group(2).trim().replace(' ', '_');
        if (title.isEmpty()) return null;
        String key = language + ":" + title;
        Optional<Summary> cached = cache.get(key);
        if (cached != null) return cached.orElse(null);

        URI uri = URI.create("https://" + language + ".wikipedia.org/api/rest_v1/page/summary/"
                + UriUtils.encodePathSegment(title, StandardCharsets.UTF_8));
        Optional<Summary> result;
        try {
            result = Optional.ofNullable(read(restClient.get().uri(uri).retrieve().body(JsonNode.class)));
        } catch (HttpClientErrorException.NotFound exception) {
            result = Optional.empty();
        } catch (RestClientException exception) {
            log.warn("Wikipedia summary lookup failed: {}", exception.getClass().getSimpleName());
            return null;
        }
        cache.put(key, result);
        return result.orElse(null);
    }

    private static Summary read(JsonNode response) {
        if (response == null || "disambiguation".equals(text(response, "type"))) return null;
        String extract = text(response, "extract");
        if (extract == null) return null;
        extract = extract.strip();
        if (extract.length() > MAX_SUMMARY_LENGTH) extract = extract.substring(0, MAX_SUMMARY_LENGTH).strip() + "…";
        return new Summary(extract, text(response.path("content_urls").path("desktop"), "page"));
    }

    private static String text(JsonNode node, String field) {
        JsonNode value = node.get(field);
        return value == null || !value.isTextual() || value.asText().isBlank() ? null : value.asText();
    }

    private static RestClient restClient(PlaceSearchProperties properties) {
        HttpClient httpClient = HttpClient.newBuilder()
                .connectTimeout(properties.timeout())
                .followRedirects(HttpClient.Redirect.NORMAL)
                .build();
        JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory(httpClient);
        requestFactory.setReadTimeout(properties.timeout());
        return RestClient.builder()
                .requestFactory(requestFactory)
                .defaultHeader("User-Agent", "WalkAround-university-project/1.0 (POI details)")
                .defaultHeader("Accept", "application/json")
                .build();
    }
}
