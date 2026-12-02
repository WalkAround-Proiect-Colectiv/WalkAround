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

class WikipediaPlaceMediaProviderTest {

    private final RestClient.Builder builder = RestClient.builder();
    private final MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
    private final WikipediaPlaceMediaProvider client = new WikipediaPlaceMediaProvider(builder.build());

    @Test
    void readsAndCachesTheArticleSummary() {
        server.expect(once(), requestTo("https://ro.wikipedia.org/api/rest_v1/page/summary/Muzeul_de_Art%C4%83"))
                .andRespond(withSuccess("""
                        {"type":"standard","extract":" Un muzeu. ",
                         "thumbnail":{"source":"https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/M.jpg/320px-M.jpg"},
                         "originalimage":{"source":"https://upload.wikimedia.org/wikipedia/commons/a/ab/M.jpg"},
                         "content_urls":{"desktop":{"page":"https://ro.wikipedia.org/wiki/Muzeul_de_Art%C4%83"}}}
                        """, MediaType.APPLICATION_JSON));

        var summary = client.summary("ro:Muzeul de Artă");
        assertThat(summary).isEqualTo(new PlaceMediaProvider.Summary(
                "Un muzeu.", "https://ro.wikipedia.org/wiki/Muzeul_de_Art%C4%83",
                "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/M.jpg/320px-M.jpg",
                "https://upload.wikimedia.org/wikipedia/commons/a/ab/M.jpg"));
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
        assertThat(client.summary("ro:Castel")).isEqualTo(new PlaceMediaProvider.Summary("Un castel.", null, null));
        server.verify();
    }

    @Test
    void keepsImageOnlySummariesAndDropsNonWikimediaImages() {
        server.expect(once(), requestTo("https://ro.wikipedia.org/api/rest_v1/page/summary/Statuie"))
                .andRespond(withSuccess("""
                        {"type":"standard","thumbnail":{"source":"https://upload.wikimedia.org/s.jpg"}}
                        """, MediaType.APPLICATION_JSON));
        server.expect(once(), requestTo("https://ro.wikipedia.org/api/rest_v1/page/summary/Universitate"))
                .andRespond(withSuccess("""
                        {"type":"standard","extract":"O universitate.",
                         "thumbnail":{"source":"https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9d/U.svg/330px-U.svg.png?utm_source=ro.wikipedia.org"},
                         "originalimage":{"source":"https://evil.example/U.png"}}
                        """, MediaType.APPLICATION_JSON));
        server.expect(once(), requestTo("https://ro.wikipedia.org/api/rest_v1/page/summary/Pod"))
                .andRespond(withSuccess("""
                        {"type":"standard","extract":"Un pod.","thumbnail":{"source":"http://upload.wikimedia.org/p.jpg"}}
                        """, MediaType.APPLICATION_JSON));
        server.expect(once(), requestTo("https://ro.wikipedia.org/api/rest_v1/page/summary/Turn"))
                .andRespond(withSuccess("""
                        {"type":"standard","extract":"Un turn.","thumbnail":{"source":"https://upload.wikimedia.org.evil.example/t.jpg"}}
                        """, MediaType.APPLICATION_JSON));
        server.expect(once(), requestTo("https://ro.wikipedia.org/api/rest_v1/page/summary/Lac"))
                .andRespond(withSuccess("""
                        {"type":"standard","extract":"Un lac.","thumbnail":{"source":"https://evil.example/l.jpg"},
                         "originalimage":{"source":"https://upload.wikimedia.org/l.jpg"}}
                        """, MediaType.APPLICATION_JSON));

        assertThat(client.summary("ro:Statuie"))
                .isEqualTo(new PlaceMediaProvider.Summary(null, null, "https://upload.wikimedia.org/s.jpg"));
        assertThat(client.summary("ro:Universitate")).isEqualTo(new PlaceMediaProvider.Summary("O universitate.", null,
                "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9d/U.svg/330px-U.svg.png?utm_source=ro.wikipedia.org"));
        assertThat(client.summary("ro:Pod")).isEqualTo(new PlaceMediaProvider.Summary("Un pod.", null, null));
        assertThat(client.summary("ro:Turn")).isEqualTo(new PlaceMediaProvider.Summary("Un turn.", null, null));
        assertThat(client.summary("ro:Lac")).isEqualTo(new PlaceMediaProvider.Summary("Un lac.", null, null));
        server.verify();
    }

    @Test
    void readsAndCachesArticlePhotosSkippingUnsafeOrHiddenOnes() {
        server.expect(once(), requestTo("https://ro.wikipedia.org/api/rest_v1/page/media-list/Universitatea_Babe%C8%99-Bolyai"))
                .andRespond(withSuccess("""
                        {"items":[
                          {"title":"Fișier:Logo.svg","type":"image","showInGallery":true,
                           "srcset":[{"src":"//thumb.wikimedia.org/w/thumb/Logo.svg/500px-Logo.svg.png","scale":"1x"}]},
                          {"title":"Fișier:Cladire.jpg","type":"image","showInGallery":true,
                           "caption":{"html":"<b>Clădirea</b>","text":" Clădirea centrală "},
                           "srcset":[{"src":"//thumb.wikimedia.org/w/thumb/C.jpg/500px-C.jpg","scale":"1x"},
                                     {"src":"//thumb.wikimedia.org/w/thumb/C.jpg/1280px-C.jpg","scale":"2x"}]},
                          {"title":"Fișier:Cladire.jpg","type":"image","showInGallery":true,
                           "srcset":[{"src":"//thumb.wikimedia.org/w/thumb/C.jpg/500px-C.jpg","scale":"1x"}]},
                          {"title":"Fișier:Ascuns.jpg","type":"image","showInGallery":false,
                           "srcset":[{"src":"//thumb.wikimedia.org/w/thumb/A.jpg/500px-A.jpg","scale":"1x"}]},
                          {"title":"Fișier:Video.webm","type":"video",
                           "srcset":[{"src":"//thumb.wikimedia.org/w/thumb/V.jpg/500px-V.jpg","scale":"1x"}]},
                          {"title":"Fișier:Strain.jpg","type":"image","showInGallery":true,
                           "srcset":[{"src":"https://evil.example/S.jpg","scale":"1x"}]}
                        ]}
                        """, MediaType.APPLICATION_JSON));

        var photos = client.photos("ro:Universitatea Babeș-Bolyai");
        assertThat(photos).containsExactly(
                new PlaceMediaProvider.Photo("https://thumb.wikimedia.org/w/thumb/C.jpg/500px-C.jpg",
                        "https://thumb.wikimedia.org/w/thumb/C.jpg/1280px-C.jpg", "Clădirea centrală",
                        "https://ro.wikipedia.org/wiki/Fi%C8%99ier:Cladire.jpg"));
        assertThat(client.photos("ro:Universitatea Babeș-Bolyai")).isEqualTo(photos);
        assertThat(client.photos(null)).isEmpty();
        assertThat(client.photos("not a tag")).isEmpty();
        server.verify();
    }

    @Test
    void keepsPhotosOfThePlaceAndDropsGraphicsAndScans() {
        // Real file names and captions from Romanian Wikipedia articles.
        for (String[] kept : new String[][]{
                {"Fișier:Universitatea_Babes-Bolyai_2026.jpg", null},
                {"Fișier:Gilau_Castelul_(3).JPG", "Castelul de la Gilău văzut din parc"},
                {"Fișier:Palatul_Culturii_Iasi_-_Aerial.jpg", "Palatul Culturii Iași - imagine aeriană"},
                {"Fișier:B.C.U.CJ.JPG", "Biblioteca Centrală Universitară din Cluj-Napoca"},
                {"Fișier:Cetatea_Șoimoș_din_Arad,_curtea_interioară.jpg", null},
                // A facade photo whose caption mentions the coat of arms carved on it.
                {"Fișier:Muzeul_Judetean_din_Suceava12.jpg",
                        "Modulul arhitectural central al clădirii, cu altorelief reprezentând stema Moldovei."},
                {"/wikipedia/commons/thumb/a/ab/Rupea.jpg/330px-Rupea.jpg", null}}) {
            assertThat(WikipediaPlaceMediaProvider.showsPlace(kept[0], kept[1])).as(kept[0]).isTrue();
        }
        for (String[] dropped : new String[][]{
                {"Fișier:Logo_Universitatea_Babes-Bolyai_UBB_2021.svg", null},
                {"Fișier:Mures_county_coat_of_arms.svg", null},
                {"Fișier:UnivCluj.tif", "Evoluția în timp a universității"},
                {"Fișier:UBB_Academic_tradition.png", null},
                {"Fișier:Universitas_Claudiopolitana_book_cover.jpg", "Coperta cărții din 1742"},
                {"Fișier:Claudiopolitan_Academy_founding_document.jpg", "Diploma semnată de Ștefan Bathory"},
                {"Fișier:ROL_50_1966_reverse.jpg", "Palatul Culturii din Iași pe reversul bancnotei de 50 de lei"},
                {"Fișier:RepsRupeaKőhalomCetateaRupea.jpg", "Cetatea Rupea în Harta Iosefină a Transilvaniei."},
                {"Fișier:Portret_Mihai_Eminescu.jpg", null},
                {"Fișier:Stema_Universitatii.jpg", null},
                {"/wikipedia/commons/thumb/9/9d/Logo.svg/330px-Logo.svg.png", null},
                {"Fișier:NoExtension", null},
                {null, null}}) {
            assertThat(WikipediaPlaceMediaProvider.showsPlace(dropped[0], dropped[1])).as(String.valueOf(dropped[0])).isFalse();
        }
    }

    @Test
    void fallsBackToTheLeadImageOnlyWhenItShowsThePlace() {
        String api = "https://ro.wikipedia.org/api/rest_v1/page/";
        // Missing article: both lookups are cached, so asking again makes no requests.
        server.expect(once(), requestTo(api + "media-list/Lipsa")).andRespond(withResourceNotFound());
        server.expect(once(), requestTo(api + "summary/Lipsa")).andRespond(withResourceNotFound());
        // Photo list unavailable: the summary's photo is used instead.
        server.expect(once(), requestTo(api + "media-list/Castel")).andRespond(withServerError());
        server.expect(once(), requestTo(api + "summary/Castel")).andRespond(withSuccess("""
                {"type":"standard","extract":"Un castel.",
                 "thumbnail":{"source":"https://upload.wikimedia.org/w/thumb/C.jpg/330px-C.jpg"},
                 "originalimage":{"source":"https://upload.wikimedia.org/w/C.jpg"},
                 "content_urls":{"desktop":{"page":"https://ro.wikipedia.org/wiki/Castel"}}}
                """, MediaType.APPLICATION_JSON));
        // Only a logo in the article, and the lead image is that logo: no photos at all.
        server.expect(once(), requestTo(api + "media-list/Firma")).andRespond(withSuccess("""
                {"items":[{"title":"Fișier:Logo.svg","type":"image","showInGallery":true,
                  "srcset":[{"src":"//thumb.wikimedia.org/w/thumb/Logo.svg/500px-Logo.svg.png","scale":"1x"}]}]}
                """, MediaType.APPLICATION_JSON));
        server.expect(once(), requestTo(api + "summary/Firma")).andRespond(withSuccess("""
                {"type":"standard","extract":"O firmă.",
                 "thumbnail":{"source":"https://thumb.wikimedia.org/w/thumb/Logo.svg/330px-Logo.svg.png?utm_source=x"}}
                """, MediaType.APPLICATION_JSON));

        assertThat(client.photos("ro:Lipsa")).isEmpty();
        assertThat(client.photos("ro:Lipsa")).isEmpty();
        assertThat(client.photos("ro:Castel")).containsExactly(new PlaceMediaProvider.Photo(
                "https://upload.wikimedia.org/w/thumb/C.jpg/330px-C.jpg", "https://upload.wikimedia.org/w/C.jpg",
                null, "https://ro.wikipedia.org/wiki/Castel"));
        assertThat(client.photos("ro:Firma")).isEmpty();
        assertThat(client.sourceName()).isEqualTo("Wikipedia");
        server.verify();
    }
}
