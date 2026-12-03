package services.applicationapi.tts;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.net.URI;
import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.client.RestClient;
import services.applicationapi.tts.configurations.TextToSpeechProperties;
import services.applicationapi.tts.controllers.TextToSpeechController;
import services.applicationapi.tts.controllers.exceptionhandlers.TextToSpeechExceptionHandler;
import services.applicationapi.tts.service.PiperTextToSpeechProvider;
import services.applicationapi.tts.service.TextToSpeechProvider;
import services.applicationapi.tts.service.TextToSpeechService;
import services.applicationapi.tts.service.TextToSpeechServiceImpl;
import services.applicationapi.tts.service.exceptions.InvalidTextToSpeechRequestException;
import services.applicationapi.tts.service.exceptions.TextToSpeechUnavailableException;

class TextToSpeechServiceTest {

    private static TextToSpeechProperties props(int maxTextLength, int cacheMaxEntries) {
        return new TextToSpeechProperties("piper", URI.create("http://localhost:5000"), Duration.ofSeconds(5),
                maxTextLength, cacheMaxEntries);
    }

    private static byte[] validWav() {
        byte[] wav = new byte[48];
        wav[0] = 'R'; wav[1] = 'I'; wav[2] = 'F'; wav[3] = 'F';
        wav[8] = 'W'; wav[9] = 'A'; wav[10] = 'V'; wav[11] = 'E';
        return wav;
    }

    @Test
    void serviceValidatesNormalizesCachesAndEvictsOldEntries() {
        TextToSpeechProvider provider = mock(TextToSpeechProvider.class);
        when(provider.synthesize("Turn left")).thenReturn(new byte[]{1, 2});
        when(provider.synthesize("Turn right")).thenReturn(new byte[]{3, 4});

        TextToSpeechServiceImpl service = new TextToSpeechServiceImpl(provider, props(50, 1));

        assertThat(service.synthesize("  Turn   left ")).containsExactly(1, 2);
        assertThat(service.synthesize("Turn left")).containsExactly(1, 2);
        verify(provider, times(1)).synthesize("Turn left");

        assertThat(service.synthesize("Turn right")).containsExactly(3, 4);
        assertThat(service.synthesize("Turn left")).containsExactly(1, 2);
        verify(provider, times(2)).synthesize("Turn left");

        assertThatThrownBy(() -> service.synthesize(null)).isInstanceOf(InvalidTextToSpeechRequestException.class);
        assertThatThrownBy(() -> service.synthesize("   ")).isInstanceOf(InvalidTextToSpeechRequestException.class);
        assertThatThrownBy(() -> service.synthesize("x".repeat(51))).isInstanceOf(InvalidTextToSpeechRequestException.class);
    }

    @Test
    void serviceBypassesCacheWhenMaxEntriesIsZero() {
        TextToSpeechProvider provider = mock(TextToSpeechProvider.class);
        when(provider.synthesize("Go straight")).thenReturn(new byte[]{9});
        TextToSpeechServiceImpl service = new TextToSpeechServiceImpl(provider, props(100, 0));

        service.synthesize("Go straight");
        service.synthesize("Go straight");
        verify(provider, times(2)).synthesize("Go straight");
    }

    @Test
    void piperProviderValidatesWavHeaderAndMapsUpstreamErrors() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://piper.test");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        PiperTextToSpeechProvider piper = new PiperTextToSpeechProvider(builder.build());

        byte[] wav = validWav();
        server.expect(requestTo("http://piper.test/synthesize"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess(wav, MediaType.parseMediaType("audio/wav")));
        assertThat(piper.synthesize("Turn left")).isEqualTo(wav);

        server.reset();
        server.expect(requestTo("http://piper.test/synthesize"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("not-wav".getBytes(), MediaType.APPLICATION_OCTET_STREAM));
        assertThatThrownBy(() -> piper.synthesize("Turn left"))
                .isInstanceOf(TextToSpeechUnavailableException.class);

        server.reset();
        server.expect(requestTo("http://piper.test/synthesize"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withServerError());
        assertThatThrownBy(() -> piper.synthesize("Turn left"))
                .isInstanceOf(TextToSpeechUnavailableException.class);
    }

    @Test
    void controllerReturnsAudioWavAndMapsExceptions() throws Exception {
        TextToSpeechService service = mock(TextToSpeechService.class);
        MockMvc mvc = MockMvcBuilders.standaloneSetup(new TextToSpeechController(service))
                .setControllerAdvice(new TextToSpeechExceptionHandler())
                .build();

        byte[] wav = validWav();
        when(service.synthesize("Turn left")).thenReturn(wav);
        mvc.perform(get("/api/v1/tts").param("text", "Turn left"))
                .andExpect(status().isOk())
                .andExpect(content().contentType("audio/wav"))
                .andExpect(header().exists(HttpHeaders.CACHE_CONTROL))
                .andExpect(content().bytes(wav));

        when(service.synthesize("")).thenThrow(new InvalidTextToSpeechRequestException("Speech text must not be blank"));
        mvc.perform(get("/api/v1/tts").param("text", ""))
                .andExpect(status().isBadRequest());

        when(service.synthesize("Unavailable")).thenThrow(new TextToSpeechUnavailableException("Down"));
        mvc.perform(get("/api/v1/tts").param("text", "Unavailable"))
                .andExpect(status().isBadGateway());
        verifyNoInteractions(mock(TextToSpeechProvider.class));
    }
}
