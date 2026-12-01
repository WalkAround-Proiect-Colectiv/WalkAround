package services.applicationapi.placesearch;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.util.List;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import services.applicationapi.placesearch.controllers.PlaceSearchController;
import services.applicationapi.placesearch.controllers.PlaceSearchExceptionHandler;
import services.applicationapi.placesearch.dto.NearbyPlaceResult;
import services.applicationapi.placesearch.dto.PlaceDetails;
import services.applicationapi.placesearch.repository.NearbyPlaceRepository;
import services.applicationapi.placesearch.repository.NearbyPlaceRepository.PoiTags;
import services.applicationapi.placesearch.service.WikipediaSummaryClient;
import services.applicationapi.placesearch.service.InvalidPlaceSearchException;
import services.applicationapi.placesearch.service.NearbyPlaceService;
import services.applicationapi.placesearch.service.PlaceSearchService;
import services.applicationapi.placesearch.service.PlaceSearchUnavailableException;

class NearbyPlaceServiceTest {

    private final NearbyPlaceRepository repository = mock(NearbyPlaceRepository.class);
    private final WikipediaSummaryClient wikipedia = mock(WikipediaSummaryClient.class);
    private final NearbyPlaceService service = new NearbyPlaceService(repository, wikipedia);

    @Test
    void returnsOsmDetailsAndRejectsOtherIds() {
        when(repository.findPoiTags("N", 123)).thenReturn(new PoiTags("Mo-Fr 08:00-18:00", "Old mill", null));

        assertThat(service.details("osm:n/123")).isEqualTo(new PlaceDetails("osm:n/123", "Mo-Fr 08:00-18:00",
                "Old mill", "OpenStreetMap", null, List.of()));
        assertThat(service.details("osm:w/5")).isEqualTo(PlaceDetails.empty("osm:w/5"));
        for (String id : new String[]{"", "n:123", "osm:x/1", "osm:n/0", "osm:n/99999999999999999999",
                "0a1b2c3d-0000-0000-0000-000000000000"}) {
            assertThatThrownBy(() -> service.details(id)).isInstanceOf(InvalidPlaceSearchException.class);
        }
        when(repository.findPoiTags("R", 1)).thenThrow(new DataAccessResourceFailureException("down"));
        assertThatThrownBy(() -> service.details("osm:r/1")).isInstanceOf(PlaceSearchUnavailableException.class);
    }

    @Test
    void fallsBackToWikipediaForWhatOsmDoesNotProvide() {
        String article = "https://ro.wikipedia.org/wiki/Muzeu";
        String thumbnail = "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Muzeu.jpg/320px-Muzeu.jpg";
        String original = "https://upload.wikimedia.org/wikipedia/commons/a/ab/Muzeu.jpg";
        when(wikipedia.summary("ro:Muzeu")).thenReturn(new WikipediaSummaryClient.Summary("A museum.", article, thumbnail, original));
        when(wikipedia.summary("ro:Statuie")).thenReturn(new WikipediaSummaryClient.Summary(null, article, thumbnail));
        String filePage = "https://ro.wikipedia.org/wiki/Fi%C8%99ier:Sala.jpg";
        when(wikipedia.photos("ro:Muzeu")).thenReturn(List.of(
                new WikipediaSummaryClient.Photo(thumbnail, original, null, null),
                new WikipediaSummaryClient.Photo("https://upload.wikimedia.org/s.jpg", "https://upload.wikimedia.org/s2.jpg",
                        "Main hall", filePage)));
        when(repository.findPoiTags("N", 1)).thenReturn(new PoiTags(null, null, "ro:Muzeu"));
        when(repository.findPoiTags("N", 2)).thenReturn(new PoiTags("24/7", null, "ro:Missing"));
        // OSM description kept; only the photos come from Wikipedia.
        when(repository.findPoiTags("N", 3)).thenReturn(new PoiTags(null, "Local text", "ro:Muzeu"));
        // No photo list available: the summary's lead image is used instead, with the thumbnail as its full size.
        when(repository.findPoiTags("N", 4)).thenReturn(new PoiTags(null, null, "ro:Statuie"));

        List<PlaceDetails.Photo> museumPhotos = List.of(
                new PlaceDetails.Photo(thumbnail, original, null, "Wikipedia", article),
                new PlaceDetails.Photo("https://upload.wikimedia.org/s.jpg", "https://upload.wikimedia.org/s2.jpg",
                        "Main hall", "Wikipedia", filePage));
        assertThat(service.details("osm:n/1")).isEqualTo(new PlaceDetails("osm:n/1", null, "A museum.",
                "Wikipedia", article, museumPhotos));
        assertThat(service.details("osm:n/2")).isEqualTo(new PlaceDetails("osm:n/2", "24/7", null, null, null, List.of()));
        assertThat(service.details("osm:n/3")).isEqualTo(new PlaceDetails("osm:n/3", null, "Local text",
                "OpenStreetMap", null, museumPhotos));
        assertThat(service.details("osm:n/4")).isEqualTo(new PlaceDetails("osm:n/4", null, null, null, null,
                List.of(new PlaceDetails.Photo(thumbnail, thumbnail, null, "Wikipedia", article))));
    }

    @Test
    void pagesWithoutSilentlyDroppingStations() {
        var records = IntStream.range(0, 51)
                .mapToObj(i -> new NearbyPlaceResult("n:" + i, "Station " + i, 46.77, 23.59, i))
                .toList();
        when(repository.findPolice(46.77, 23.59, 3000, 0, 51)).thenReturn(records);
        when(repository.findPolice(46.77, 23.59, 3000, 50, 51)).thenReturn(List.of(records.get(50)));

        var first = service.search("police", 46.77, 23.59, 3000, 0);
        var last = service.search("police", 46.77, 23.59, 3000, first.nextPage());

        assertThat(first.items()).hasSize(50);
        assertThat(first.nextPage()).isEqualTo(1);
        assertThat(last.items()).containsExactly(records.get(50));
        assertThat(last.nextPage()).isNull();
    }

    @Test
    void rejectsUnsupportedTypesInvalidPositionsRadiiAndPagesBeforeQuerying() {
        assertThatThrownBy(() -> service.search("hospital", 46.77, 23.59, 3000, 0))
                .isInstanceOf(InvalidPlaceSearchException.class);
        for (double lat : new double[]{Double.NaN, Double.POSITIVE_INFINITY, 90, 0}) {
            assertThatThrownBy(() -> service.search("police", lat, 23.59, 3000, 0))
                    .isInstanceOf(InvalidPlaceSearchException.class);
        }
        assertThatThrownBy(() -> service.search("police", 46.77, Double.NaN, 3000, 0))
                .isInstanceOf(InvalidPlaceSearchException.class);
        for (int radius : new int[]{0, -1, 10001}) {
            assertThatThrownBy(() -> service.search("police", 46.77, 23.59, radius, 0))
                    .isInstanceOf(InvalidPlaceSearchException.class);
        }
        assertThatThrownBy(() -> service.search("police", 46.77, 23.59, 3000, -1))
                .isInstanceOf(InvalidPlaceSearchException.class);
        verifyNoInteractions(repository);
    }

    @Test
    void databaseFailureIsNotAnEmptySuccessfulSearch() throws Exception {
        when(repository.findPolice(anyDouble(), anyDouble(), anyInt(), anyLong(), anyInt()))
                .thenThrow(new DataAccessResourceFailureException("private database details"));
        assertThatThrownBy(() -> service.search("police", 46.77, 23.59, 3000, 0))
                .isInstanceOf(PlaceSearchUnavailableException.class)
                .hasMessageNotContaining("private database details");
        mvc().perform(get("/api/places/nearby")
                        .param("type", "police").param("lat", "46.77").param("lon", "23.59"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.detail").value("Place search is temporarily unavailable"));
    }

    @Test
    void httpContractUsesDefaultsAndDistinguishesEmptyAndInvalidRequests() throws Exception {
        when(repository.findPolice(46.77, 23.59, 3000, 0, 51)).thenReturn(List.of());
        var mvc = mvc();
        mvc.perform(get("/api/places/nearby")
                        .param("type", "police").param("lat", "46.77").param("lon", "23.59"))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.items").isEmpty())
                .andExpect(jsonPath("$.nextPage").isEmpty());
        mvc.perform(get("/api/places/nearby")
                        .param("type", "police").param("lat", "bad").param("lon", "23.59"))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/places/nearby")
                        .param("type", "police").param("lat", "46.77").param("lon", "23.59")
                        .param("radiusMeters", "10001"))
                .andExpect(status().isBadRequest());
    }

    private org.springframework.test.web.servlet.MockMvc mvc() {
        return MockMvcBuilders.standaloneSetup(new PlaceSearchController(mock(PlaceSearchService.class), service))
                .setControllerAdvice(new PlaceSearchExceptionHandler()).build();
    }
}
