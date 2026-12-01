package services.applicationapi.placesearch.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.ExpectedCount.once;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withResourceNotFound;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

class WikipediaSummaryClientTest {

    private final RestClient.Builder builder = RestClient.builder();
    private final MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
    private final WikipediaSummaryClient client = new WikipediaSummaryClient(builder.build());

    @Test
    void readsAndCachesTheArticleSummary() {
        server.expect(once(), requestTo("https://ro.wikipedia.org/api/rest_v1/page/summary/Muzeul_de_Art%C4%83"))
                .andRespond(withSuccess("""
                        {"type":"standard","extract":" Un muzeu. ",
                         "content_urls":{"desktop":{"page":"https://ro.wikipedia.org/wiki/Muzeul_de_Art%C4%83"}}}
                        """, MediaType.APPLICATION_JSON));

        var summary = client.summary("ro:Muzeul de Artă");
        assertThat(summary).isEqualTo(new WikipediaSummaryClient.Summary(
                "Un muzeu.", "https://ro.wikipedia.org/wiki/Muzeul_de_Art%C4%83"));
        assertThat(client.summary("ro:Muzeul de Artă")).isEqualTo(summary);
        server.verify();
    }

    @Test
    void ignoresInvalidTagsDisambiguationsAndMissingArticles() {
        server.expect(once(), requestTo("https://en.wikipedia.org/api/rest_v1/page/summary/Mercury"))
                .andRespond(withSuccess("{\"type\":\"disambiguation\",\"extract\":\"May refer to\"}", MediaType.APPLICATION_JSON));
        server.expect(once(), requestTo("https://ro.wikipedia.org/api/rest_v1/page/summary/AC%2FDC"))
                .andRespond(withResourceNotFound());

        assertThat(client.summary(null)).isNull();
        assertThat(client.summary("Muzeu")).isNull();
        assertThat(client.summary("evil.example.com/x:Title")).isNull();
        assertThat(client.summary("en:Mercury")).isNull();
        assertThat(client.summary("ro:AC/DC")).isNull();
        assertThat(client.summary("ro:AC/DC")).isNull();
        server.verify();
    }

    @Test
    void doesNotCacheTransportFailures() {
        server.expect(once(), requestTo("https://ro.wikipedia.org/api/rest_v1/page/summary/Castel"))
                .andRespond(withServerError());
        server.expect(once(), requestTo("https://ro.wikipedia.org/api/rest_v1/page/summary/Castel"))
                .andRespond(withSuccess("{\"type\":\"standard\",\"extract\":\"Un castel.\"}", MediaType.APPLICATION_JSON));

        assertThat(client.summary("ro:Castel")).isNull();
        assertThat(client.summary("ro:Castel")).isEqualTo(new WikipediaSummaryClient.Summary("Un castel.", null));
        server.verify();
    }
}
