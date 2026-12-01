package services.applicationapi.login;

import static org.hamcrest.Matchers.containsString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import jakarta.servlet.http.Cookie;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockServletContext;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.support.AnnotationConfigWebApplicationContext;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;
import services.applicationapi.configuration.SecurityConfiguration;
import services.applicationapi.login.configurations.LoginProperties;
import services.applicationapi.login.controllers.CurrentUserController;
import services.applicationapi.login.controllers.LoginExceptionHandler;
import services.applicationapi.login.controllers.MobileSessionController;
import services.applicationapi.login.controllers.WebSessionController;
import services.applicationapi.login.dto.SessionResponse;
import services.applicationapi.login.service.IssuedSession;
import services.applicationapi.login.service.LoginService;
import services.applicationapi.register.dto.RegistrationResponse;

class SessionControllersTest {
    private AnnotationConfigWebApplicationContext context;
    private MockMvc mvc;
    private LoginService login;

    @Configuration
    @EnableWebMvc
    @EnableWebSecurity
    @Import({SecurityConfiguration.class, LoginExceptionHandler.class})
    static class TestConfiguration {
        @Bean("applicationJwtDecoder")
        JwtDecoder decoder() {
            return mock(JwtDecoder.class);
        }

        @Bean
        LoginService loginService() {
            return mock(LoginService.class);
        }

        @Bean
        LoginProperties loginProperties() {
            return new LoginProperties(
                    "unused", "walkaround", "walkaround-api",
                    Duration.ofMinutes(15), Duration.ofDays(30),
                    List.of("http://localhost:8081"), false, "walkaround_refresh"
            );
        }

        @Bean
        WebSessionController webSessionController(LoginService login, LoginProperties props) {
            return new WebSessionController(login, props);
        }

        @Bean
        MobileSessionController mobileSessionController(LoginService login) {
            return new MobileSessionController(login);
        }

        @Bean
        CurrentUserController currentUserController(LoginService login) {
            return new CurrentUserController(login);
        }
    }

    @BeforeEach
    void setup() {
        context = new AnnotationConfigWebApplicationContext();
        context.setServletContext(new MockServletContext());
        context.register(TestConfiguration.class);
        context.refresh();
        login = context.getBean(LoginService.class);
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    @AfterEach
    void close() {
        context.close();
    }

    private static IssuedSession sampleSession(UUID userId) {
        RegistrationResponse user = new RegistrationResponse(userId, "alex", "Alex", "Pop", null, null);
        SessionResponse session = new SessionResponse("access.jwt", "Bearer", Instant.now().plusSeconds(900), user);
        return new IssuedSession(session, "refresh-token-value", Instant.now().plusSeconds(86400));
    }

    @Test
    void webSessionEnforcesOriginAndManagesHttpOnlyRefreshCookie() throws Exception {
        UUID userId = UUID.randomUUID();
        when(login.login("google-token", "WEB")).thenReturn(sampleSession(userId));
        when(login.refresh("refresh-token-value", "WEB")).thenReturn(sampleSession(userId));

        mvc.perform(post("/api/sessions/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"idToken\":\"google-token\"}"))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/sessions/google")
                        .header(HttpHeaders.ORIGIN, "https://evil.example")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"idToken\":\"google-token\"}"))
                .andExpect(status().isForbidden());
        verifyNoInteractions(login);

        mvc.perform(post("/api/sessions/google")
                        .header(HttpHeaders.ORIGIN, "http://localhost:8081")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"idToken\":\"google-token\"}"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, containsString("no-store")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("walkaround_refresh=refresh-token-value")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("HttpOnly")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("SameSite=Strict")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("Path=/api/sessions")))
                .andExpect(jsonPath("$.accessToken").value("access.jwt"));

        mvc.perform(post("/api/sessions/refresh")
                        .header(HttpHeaders.ORIGIN, "http://localhost:8081")
                        .cookie(new Cookie("walkaround_refresh", "refresh-token-value")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").value("access.jwt"));

        mvc.perform(post("/api/sessions/logout")
                        .header(HttpHeaders.ORIGIN, "http://localhost:8081")
                        .cookie(new Cookie("walkaround_refresh", "refresh-token-value")))
                .andExpect(status().isNoContent())
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("Max-Age=0")));
        verify(login).logout("refresh-token-value", "WEB");
    }

    @Test
    void mobileSessionReturnsJsonTokensAndValidatesBodies() throws Exception {
        UUID userId = UUID.randomUUID();
        when(login.login("google-token", "MOBILE")).thenReturn(sampleSession(userId));
        when(login.refresh("mobile-refresh", "MOBILE")).thenReturn(sampleSession(userId));

        mvc.perform(post("/api/mobile/sessions/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"idToken\":\"\"}"))
                .andExpect(status().isBadRequest());

        mvc.perform(post("/api/mobile/sessions/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"idToken\":\"google-token\"}"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, containsString("no-store")))
                .andExpect(jsonPath("$.session.accessToken").value("access.jwt"))
                .andExpect(jsonPath("$.refreshToken").value("refresh-token-value"));

        mvc.perform(post("/api/mobile/sessions/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\":\"mobile-refresh\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.refreshToken").value("refresh-token-value"));

        mvc.perform(post("/api/mobile/sessions/logout")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\":\"mobile-refresh\"}"))
                .andExpect(status().isNoContent());
        verify(login).logout("mobile-refresh", "MOBILE");
    }

    @Test
    void currentUserEndpointRequiresJwtAndReturnsProfile() throws Exception {
        UUID userId = UUID.randomUUID();
        when(login.currentUser(userId)).thenReturn(new RegistrationResponse(userId, "alex", "Alex", "Pop", null, null));

        mvc.perform(get("/api/users/me")).andExpect(status().isUnauthorized());

        mvc.perform(get("/api/users/me").with(jwt().jwt(token -> token.subject(userId.toString()))))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, containsString("no-store")))
                .andExpect(jsonPath("$.id").value(userId.toString()))
                .andExpect(jsonPath("$.username").value("alex"));
    }
}
