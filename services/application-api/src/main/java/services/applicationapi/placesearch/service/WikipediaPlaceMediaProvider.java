package services.applicationapi.placesearch.service;

import java.net.URI;
import java.net.URISyntaxException;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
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
 * {@link PlaceMediaProvider} backed by the Wikipedia article named by an OSM {@code wikipedia} tag
 * ("lang:Title"): its short summary and the photos shown in it. Results, including missing articles, are kept
 * in small in-memory caches; transport failures are not cached so a later request can retry.
 */
@Component
public class WikipediaPlaceMediaProvider implements PlaceMediaProvider {

    private static final Logger log = LoggerFactory.getLogger(WikipediaPlaceMediaProvider.class);
    // The language becomes part of the host name, so only plain Wikipedia language codes are accepted.
    private static final Pattern TAG = Pattern.compile("([a-z]{2,3}(?:-[a-z]{2,8})?):(.{1,255})");
    private static final int CACHE_SIZE = 500;
    private static final int MAX_SUMMARY_LENGTH = 1200;
    private static final int MAX_CAPTION_LENGTH = 300;
    private static final int MAX_PHOTOS = 20;
    private static final Set<String> IMAGE_HOSTS = Set.of("upload.wikimedia.org", "thumb.wikimedia.org");
    // Photos of a place are JPEG/WebP; logos, coats of arms, maps and diagrams are almost always SVG, PNG, GIF or TIFF.
    private static final Set<String> PHOTO_EXTENSIONS = Set.of("jpg", "jpeg", "webp");
    // Words (Romanian stems and English words) that mark scans and graphics rather than views of the place,
    // matched against the file name and caption after removing diacritics.
    private static final Pattern NOT_A_PLACE = Pattern.compile("\\b(?:"
            + "bancnot\\w*|revers\\w*|avers\\w*|monede?\\w*|timbr\\w*|hart(?:a|i|ii|ile)|document\\w*|diplom\\w*|"
            + "scrisoar\\w*|manuscri\\w*|copert\\w*|semnatur\\w*|portret\\w*|diagram\\w*|grafic\\w*|"
            + "banknotes?|obverse|coins?|stamps?|maps?|cover|letters?|signatures?|portraits?|charts?)\\b");
    // Emblems: only checked in the file name, because a photo's caption may mention a coat of arms on the building.
    private static final Pattern EMBLEM = Pattern.compile("\\b(?:"
            + "stem(?:a|e|ei|ele)|steag\\w*|drapel\\w*|sigili\\w*|logo|coat of arms|coa|seals?|flags?)\\b");

    private final RestClient restClient;
    private final Map<String, Optional<Summary>> summaries = lruCache();
    private final Map<String, Optional<List<Photo>>> photos = lruCache();

    @Autowired
    public WikipediaPlaceMediaProvider(PlaceSearchProperties properties) {
        this(restClient(properties));
    }

    WikipediaPlaceMediaProvider(RestClient restClient) {
        this.restClient = restClient;
    }

    @Override
    public String sourceName() {
        return "Wikipedia";
    }

    @Override
    public Summary summary(String wikipediaTag) {
        return fetch(wikipediaTag, "summary", summaries, (article, response) -> readSummary(response));
    }

    /**
     * The article's photos of the place in page order (at most 20). If the article has none that pass
     * {@link #showsPlace} or its photo list is unavailable, the summary's lead image on its own, if it passes
     * the same check; otherwise an empty list.
     */
    @Override
    public List<Photo> photos(String wikipediaTag) {
        List<Photo> result = fetch(wikipediaTag, "media-list", photos, WikipediaPlaceMediaProvider::readPhotos);
        if (result != null && !result.isEmpty()) return result;
        Summary summary = summary(wikipediaTag);
        // The lead image is often a logo or coat of arms, so it gets the same check as the article's photos.
        if (summary == null || summary.imageUrl() == null
                || !showsPlace(URI.create(summary.imageUrl()).getPath(), null)) return List.of();
        String full = summary.fullImageUrl() != null ? summary.fullImageUrl() : summary.imageUrl();
        return List.of(new Photo(summary.imageUrl(), full, null, summary.url()));
    }

    private record Article(String language, String title) {}

    private interface Reader<T> {
        T read(Article article, JsonNode response);
    }

    private <T> T fetch(String wikipediaTag, String endpoint, Map<String, Optional<T>> cache, Reader<T> reader) {
        Matcher matcher = wikipediaTag == null ? null : TAG.matcher(wikipediaTag.trim());
        if (matcher == null || !matcher.matches()) return null;
        Article article = new Article(matcher.group(1), matcher.group(2).trim().replace(' ', '_'));
        if (article.title().isEmpty()) return null;
        String key = article.language() + ":" + article.title();
        Optional<T> cached = cache.get(key);
        if (cached != null) return cached.orElse(null);

        URI uri = URI.create("https://" + article.language() + ".wikipedia.org/api/rest_v1/page/" + endpoint + "/"
                + UriUtils.encodePathSegment(article.title(), StandardCharsets.UTF_8));
        Optional<T> result;
        try {
            result = Optional.ofNullable(reader.read(article, restClient.get().uri(uri).retrieve().body(JsonNode.class)));
        } catch (HttpClientErrorException.NotFound exception) {
            result = Optional.empty();
        } catch (RestClientException exception) {
            log.warn("Wikipedia {} lookup failed: {}", endpoint, exception.getClass().getSimpleName());
            return null;
        }
        cache.put(key, result);
        return result.orElse(null);
    }

    private static Summary readSummary(JsonNode response) {
        if (response == null || "disambiguation".equals(text(response, "type"))) return null;
        String extract = truncate(text(response, "extract"), MAX_SUMMARY_LENGTH);
        String image = wikimediaImage(text(response.path("thumbnail"), "source"));
        String fullImage = image == null ? null : wikimediaImage(text(response.path("originalimage"), "source"));
        if (extract == null && image == null) return null;
        return new Summary(extract, text(response.path("content_urls").path("desktop"), "page"), image, fullImage);
    }

    private static List<Photo> readPhotos(Article article, JsonNode response) {
        JsonNode items = response == null ? null : response.get("items");
        if (items == null || !items.isArray()) return List.of();
        List<Photo> result = new ArrayList<>();
        Set<String> seen = new LinkedHashSet<>();
        for (JsonNode item : items) {
            if (result.size() >= MAX_PHOTOS) break;
            if (!"image".equals(text(item, "type")) || item.path("showInGallery").isBoolean()
                    && !item.path("showInGallery").asBoolean()) continue;
            // srcset lists the same image at increasing scales: the first is the thumbnail, the last the largest.
            List<String> sources = new ArrayList<>();
            for (JsonNode source : item.path("srcset")) {
                String url = wikimediaImage(protocolRelative(text(source, "src")));
                if (url != null) sources.add(url);
            }
            if (sources.isEmpty() || !seen.add(sources.getFirst())) continue;
            String title = text(item, "title");
            String caption = truncate(text(item.path("caption"), "text"), MAX_CAPTION_LENGTH);
            if (title == null || !showsPlace(title, caption)) continue;
            String pageUrl = "https://" + article.language() + ".wikipedia.org/wiki/"
                    + UriUtils.encodePathSegment(title, StandardCharsets.UTF_8);
            result.add(new Photo(sources.getFirst(), sources.getLast(), caption, pageUrl));
        }
        return List.copyOf(result);
    }

    /**
     * Whether an article image looks like a photo of the place rather than a logo, map, coat of arms, diagram or
     * scanned document. {@code fileName} is the file title or the last part of its URL; {@code caption} may be null.
     * This is a heuristic: it cannot tell a photo of the place from a photo of somewhere else.
     */
    public static boolean showsPlace(String fileName, String caption) {
        if (fileName == null) return false;
        String name = fileName.substring(fileName.lastIndexOf('/') + 1);
        int dot = name.lastIndexOf('.');
        if (dot < 0 || !PHOTO_EXTENSIONS.contains(name.substring(dot + 1).toLowerCase(Locale.ROOT))) return false;
        String plainName = plain(name.substring(0, dot));
        String plainCaption = plain(caption == null ? "" : caption);
        return !EMBLEM.matcher(plainName).find()
                && !NOT_A_PLACE.matcher(plainName).find() && !NOT_A_PLACE.matcher(plainCaption).find();
    }

    /** Lower case, without diacritics, with everything but letters and digits turned into spaces. */
    private static String plain(String value) {
        return Normalizer.normalize(value, Normalizer.Form.NFD).replaceAll("\\p{M}", "")
                .toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", " ");
    }

    private static String protocolRelative(String url) {
        return url != null && url.startsWith("//") ? "https:" + url : url;
    }

    private static String truncate(String value, int maxLength) {
        if (value == null) return null;
        String stripped = value.strip();
        return stripped.length() > maxLength ? stripped.substring(0, maxLength).strip() + "…" : stripped;
    }

    /** Images are served from upload.wikimedia.org or thumb.wikimedia.org; nothing else is passed on to the app. */
    private static String wikimediaImage(String url) {
        if (url == null) return null;
        try {
            URI uri = new URI(url);
            return "https".equals(uri.getScheme()) && uri.getRawUserInfo() == null && uri.getPort() == -1
                    && IMAGE_HOSTS.contains(String.valueOf(uri.getHost())) ? url : null;
        } catch (URISyntaxException exception) {
            return null;
        }
    }

    private static String text(JsonNode node, String field) {
        JsonNode value = node.get(field);
        return value == null || !value.isTextual() || value.asText().isBlank() ? null : value.asText();
    }

    private static <T> Map<String, Optional<T>> lruCache() {
        return Collections.synchronizedMap(new LinkedHashMap<>(16, 0.75f, true) {
            @Override
            protected boolean removeEldestEntry(Map.Entry<String, Optional<T>> eldest) {
                return size() > CACHE_SIZE;
            }
        });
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
