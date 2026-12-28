package services.applicationapi.events.recommendation;

import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.method.annotation.AuthenticationPrincipalArgumentResolver;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.validation.beanvalidation.LocalValidatorFactoryBean;
import services.applicationapi.ai.core.Strategy;
import services.applicationapi.events.controllers.EventsController;
import services.applicationapi.events.controllers.exceptionhandlers.EventsExceptionHandler;
import services.applicationapi.events.dto.EventDetailsMapper;
import services.applicationapi.events.model.CachedEvent;
import services.applicationapi.events.model.Locality;
import services.applicationapi.events.recommendation.EventRecommendationService.EventRecommendations;
import services.applicationapi.events.recommendation.EventRecommendationService.RecommendedEventItem;
import services.applicationapi.events.service.EventDetailsService;
import services.applicationapi.events.service.EventInterestService;
import services.applicationapi.events.service.EventsService;

class EventRecommendationsControllerTest {

    private static final UUID USER_ID = UUID.fromString("11111111-1111-1111-1111-111111111111");
    private static final Locality CLUJ = new Locality("RO/cluj/cluj-napoca", "Cluj-Napoca", "Cluj", "RO");
    private static final Instant NOW = Instant.parse("2026-12-28T10:00:00Z");

    private EventRecommendationService recommendationService;
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        recommendationService = mock(EventRecommendationService.class);
        EventsController controller = new EventsController(
                mock(EventsService.class),
                mock(EventInterestService.class),
                mock(EventDetailsService.class),
                new EventDetailsMapper(),
                recommendationService
        );
        LocalValidatorFactoryBean validator = new LocalValidatorFactoryBean();
        validator.afterPropertiesSet();
        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setControllerAdvice(new EventsExceptionHandler())
                .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver())
                .setValidator(validator)
                .build();
    }

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void returnsRecommendationsWithNoStoreCacheHeader() throws Exception {
        CachedEvent event = new CachedEvent(
                "evt-1",
                "Evening Jazz Concert",
                NOW.plusSeconds(3600),
                false,
                "Dec 28, 8:00 PM",
                "Casa de Cultura",
                "Str. Clinicilor",
                "https://img.example.com/jazz.jpg",
                List.of(),
                null,
                "Live jazz",
                null,
                null,
                null,
                46.77,
                23.59
        );
        when(recommendationService.recommend(
                eq(USER_ID),
                eq(46.77),
                eq(23.59),
                eq(LocalDate.of(2026, 12, 28)),
                eq(LocalDate.of(2026, 12, 30)),
                eq(5)
        )).thenReturn(new EventRecommendations(
                Optional.of(CLUJ),
                List.of(new RecommendedEventItem(event, CLUJ.key(), true, "You saved this event")),
                Strategy.AI,
                NOW,
                false
        ));

        SecurityContextHolder.getContext().setAuthentication(jwtToken());
        mockMvc.perform(get("/api/events/recommendations")
                        .param("lat", "46.77")
                        .param("lng", "23.59")
                        .param("from", "2026-12-28")
                        .param("until", "2026-12-30")
                        .param("limit", "5"))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.locality.key").value("RO/cluj/cluj-napoca"))
                .andExpect(jsonPath("$.strategy").value("AI"))
                .andExpect(jsonPath("$.items[0].key").value("evt-1"))
                .andExpect(jsonPath("$.items[0].interested").value(true))
                .andExpect(jsonPath("$.items[0].eventType").value("CULTURAL"))
                .andExpect(jsonPath("$.items[0].reason").value("You saved this event"))
                .andExpect(jsonPath("$.attribution").isNotEmpty());
    }

    @Test
    void returnsBadRequestWhenFromIsAfterUntilOrParamsInvalid() throws Exception {
        SecurityContextHolder.getContext().setAuthentication(jwtToken());
        mockMvc.perform(get("/api/events/recommendations")
                        .param("lat", "46.77")
                        .param("lng", "23.59")
                        .param("from", "2026-12-30")
                        .param("until", "2026-12-28"))
                .andExpect(status().isBadRequest());

        mockMvc.perform(get("/api/events/recommendations")
                        .param("lat", "95.0")
                        .param("lng", "23.59"))
                .andExpect(status().isBadRequest());

        mockMvc.perform(get("/api/events/recommendations")
                        .param("lat", "46.77")
                        .param("lng", "23.59")
                        .param("limit", "25"))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(recommendationService);
    }

    @Test
    void returnsUnauthorizedWhenJwtMissing() throws Exception {
        mockMvc.perform(get("/api/events/recommendations")
                        .param("lat", "46.77")
                        .param("lng", "23.59"))
                .andExpect(status().isUnauthorized());

        verifyNoInteractions(recommendationService);
    }

    private static org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken jwtToken() {
        return new org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken(
                org.springframework.security.oauth2.jwt.Jwt.withTokenValue("token")
                        .header("alg", "none")
                        .subject(USER_ID.toString())
                        .build()
        );
    }
}
