package services.applicationapi.placesearch.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.util.List;
import org.junit.jupiter.api.Test;
import services.applicationapi.placesearch.dto.PlaceSearchResult;

class FallbackPlaceSearchProviderTest {

    private static final PlaceSearchResult MAIN = new PlaceSearchResult("Main", "Romania", 46.77, 23.59);
    private static final PlaceSearchResult BACKUP = new PlaceSearchResult("Backup", "Romania", 46.77, 23.59);

    private final PlaceSearchProvider primary = mock(PlaceSearchProvider.class);
    private final PlaceSearchProvider fallback = mock(PlaceSearchProvider.class);
    private final FallbackPlaceSearchProvider provider = new FallbackPlaceSearchProvider(primary, fallback);

    @Test
    void usesOnlyTheMainProviderWhileItWorks() {
        when(primary.search("Cluj", 46.77, 23.59, 14, 5)).thenReturn(List.of(MAIN));
        when(primary.reverse(46.77, 23.59)).thenReturn(MAIN);

        assertThat(provider.search("Cluj", 46.77, 23.59, 14, 5)).containsExactly(MAIN);
        assertThat(provider.reverse(46.77, 23.59)).isEqualTo(MAIN);
        verifyNoInteractions(fallback);
    }

    @Test
    void searchUsesTheFallbackWhenTheMainProviderIsUnavailable() {
        when(primary.search("Cluj", 46.77, 23.59, 14, 5))
                .thenThrow(new PlaceSearchUnavailableException("Place search is temporarily unavailable"));
        when(fallback.search("Cluj", 46.77, 23.59, 14, 5)).thenReturn(List.of(BACKUP));

        assertThat(provider.search("Cluj", 46.77, 23.59, 14, 5)).containsExactly(BACKUP);
    }

    @Test
    void reverseUsesTheFallbackWhenTheMainProviderFails() {
        when(primary.reverse(46.77, 23.59)).thenThrow(new PlaceSearchUnavailableException("down"));
        when(fallback.reverse(46.77, 23.59)).thenReturn(BACKUP);

        assertThat(provider.reverse(46.77, 23.59)).isEqualTo(BACKUP);
    }

    @Test
    void anyKindOfErrorFromTheMainProviderTriggersTheFallback() {
        when(primary.search(anyString(), anyDouble(), anyDouble(), anyInt(), anyInt()))
                .thenThrow(new IllegalStateException("unexpected"));
        when(fallback.search(anyString(), anyDouble(), anyDouble(), anyInt(), anyInt())).thenReturn(List.of(BACKUP));

        assertThat(provider.search("Cluj", 46.77, 23.59, 14, 5)).containsExactly(BACKUP);
    }

    @Test
    void anEmptyResultIsNotAnErrorAndDoesNotTriggerTheFallback() {
        when(primary.search("zzzzzz", 46.77, 23.59, 14, 5)).thenReturn(List.of());

        assertThat(provider.search("zzzzzz", 46.77, 23.59, 14, 5)).isEmpty();
        verifyNoInteractions(fallback);
    }

    @Test
    void invalidInputIsNeverRetriedOnTheFallback() {
        when(primary.reverse(48.85, 2.35)).thenThrow(new InvalidPlaceSearchException("outside coverage"));

        assertThatThrownBy(() -> provider.reverse(48.85, 2.35)).isInstanceOf(InvalidPlaceSearchException.class);
        verify(fallback, never()).reverse(anyDouble(), anyDouble());
    }

    @Test
    void throwsTheFallbackFailureWithTheMainFailureAttachedWhenBothFail() {
        PlaceSearchUnavailableException mainFailure = new PlaceSearchUnavailableException("main down");
        PlaceSearchUnavailableException backupFailure = new PlaceSearchUnavailableException("backup down");
        when(primary.reverse(46.77, 23.59)).thenThrow(mainFailure);
        when(fallback.reverse(46.77, 23.59)).thenThrow(backupFailure);

        assertThatThrownBy(() -> provider.reverse(46.77, 23.59))
                .isSameAs(backupFailure)
                .hasSuppressedException(mainFailure);
    }

    @Test
    void rethrowsTheMainFailureWhenNoFallbackIsConfigured() {
        PlaceSearchUnavailableException mainFailure = new PlaceSearchUnavailableException("main down");
        when(primary.reverse(46.77, 23.59)).thenThrow(mainFailure);

        assertThatThrownBy(() -> new FallbackPlaceSearchProvider(primary, null).reverse(46.77, 23.59))
                .isSameAs(mainFailure);
    }
}
