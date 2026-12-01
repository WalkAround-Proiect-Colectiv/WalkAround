package services.applicationapi.login;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nimbusds.jose.jwk.source.ImmutableSecret;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Consumer;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.TransactionCallback;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;
import services.applicationapi.login.configurations.LoginProperties;
import services.applicationapi.login.service.IssuedSession;
import services.applicationapi.login.service.LoginServiceImpl;
import services.applicationapi.register.dto.RegistrationResponse;
import services.applicationapi.register.service.GoogleIdentity;
import services.applicationapi.register.service.GoogleIdentityVerifier;
import services.applicationapi.session.model.RefreshSession;
import services.applicationapi.session.repository.RefreshSessionRepository;
import services.applicationapi.user.model.User;
import services.applicationapi.user.model.UserIdentity;
import services.applicationapi.user.repository.UserIdentityRepository;
import services.applicationapi.user.repository.UserRepository;

class LoginServiceTest {
    private static final byte[] SECRET = "0123456789abcdef0123456789abcdef".getBytes();
    private static final String BASE64_SECRET = Base64.getEncoder().encodeToString(SECRET);

    private GoogleIdentityVerifier google;
    private UserIdentityRepository identities;
    private UserRepository users;
    private RefreshSessionRepository sessions;
    private JwtEncoder encoder;
    private JwtDecoder decoder;
    private LoginProperties properties;
    private TransactionTemplate transactions;
    private LoginServiceImpl service;

    @BeforeEach
    void setup() {
        google = mock(GoogleIdentityVerifier.class);
        identities = mock(UserIdentityRepository.class);
        users = mock(UserRepository.class);
        sessions = mock(RefreshSessionRepository.class);
        SecretKeySpec key = new SecretKeySpec(SECRET, "HmacSHA256");
        encoder = new NimbusJwtEncoder(new ImmutableSecret<>(key));
        decoder = NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
        properties = new LoginProperties(
                BASE64_SECRET, "walkaround", "walkaround-api",
                Duration.ofMinutes(15), Duration.ofDays(30),
                List.of("http://localhost:8081"), false, "walkaround_refresh"
        );
        transactions = new TransactionTemplate() {
            @Override
            public <T> T execute(TransactionCallback<T> action) {
                return action.doInTransaction(mock(TransactionStatus.class));
            }

            @Override
            public void executeWithoutResult(Consumer<TransactionStatus> action) {
                action.accept(mock(TransactionStatus.class));
            }
        };
        service = new LoginServiceImpl(google, identities, users, sessions, encoder, properties, transactions);
    }

    private static String sha256Hex(String value) throws Exception {
        return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                .digest(value.getBytes(StandardCharsets.UTF_8)));
    }

    @Test
    void loginIssuesJwtAndPersistsHashedRefreshSession() throws Exception {
        User user = new User("Alex", "Pop", "https://example.com/pic.jpg");
        UserIdentity identity = new UserIdentity(user, "google", "sub-1", "alex@example.com");
        when(google.verify("google-id-token"))
                .thenReturn(new GoogleIdentity("sub-1", "alex@example.com", "Alex", "Pop", "https://example.com/pic.jpg"));
        when(identities.findByProviderAndProviderSubject("google", "sub-1")).thenReturn(Optional.of(identity));
        when(sessions.save(any())).thenAnswer(inv -> inv.getArgument(0));

        IssuedSession issued = service.login("google-id-token", "WEB");

        Jwt jwt = decoder.decode(issued.session().accessToken());
        assertThat(jwt.getSubject()).isEqualTo(user.getId().toString());
        assertThat(jwt.getClaimAsString("iss")).isEqualTo("walkaround");
        assertThat(jwt.getAudience()).contains("walkaround-api");
        assertThat(jwt.getClaimAsString("token_use")).isEqualTo("access");

        var captor = org.mockito.ArgumentCaptor.forClass(RefreshSession.class);
        verify(sessions).save(captor.capture());
        RefreshSession saved = captor.getValue();
        assertThat(saved.getClientType()).isEqualTo("WEB");
        assertThat(saved.getTokenHash()).isEqualTo(sha256Hex(issued.refreshToken()));
        assertThat(saved.getTokenHash()).isNotEqualTo(issued.refreshToken());
    }

    @Test
    void loginFailsWith404WhenUserNotRegisteredAnd503WhenUnconfigured() {
        when(google.verify("unknown")).thenReturn(new GoogleIdentity("sub-missing", "x@example.com", "X", "Y", null));
        when(identities.findByProviderAndProviderSubject("google", "sub-missing")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.login("unknown", "MOBILE"))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND));

        LoginServiceImpl unconfigured = new LoginServiceImpl(
                google, identities, users, sessions, encoder,
                new LoginProperties("", "walkaround", "walkaround-api",
                        Duration.ofMinutes(15), Duration.ofDays(30), List.of(), false, "cookie"),
                transactions);
        assertThatThrownBy(() -> unconfigured.login("unknown", "MOBILE"))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE));
    }

    @Test
    void refreshRotatesTokenAndRejectsReuseOrWrongClientType() throws Exception {
        User user = new User("Alex", "Pop", null);
        UUID sessionId = UUID.randomUUID();
        String initialToken = sessionId + "." + Base64.getUrlEncoder().withoutPadding().encodeToString(new byte[32]);
        RefreshSession stored = new RefreshSession(
                sessionId, user, sha256Hex(initialToken), "MOBILE",
                Instant.now().minusSeconds(60), Instant.now().plusSeconds(3600)
        );
        when(sessions.findForUpdate(sessionId)).thenReturn(Optional.of(stored));

        assertThatThrownBy(() -> service.refresh(initialToken, "WEB"))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED));

        IssuedSession rotated = service.refresh(initialToken, "MOBILE");
        assertThat(rotated.refreshToken()).isNotEqualTo(initialToken);
        assertThat(stored.getTokenHash()).isEqualTo(sha256Hex(rotated.refreshToken()));

        assertThatThrownBy(() -> service.refresh(initialToken, "MOBILE"))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED));
    }

    @Test
    void logoutRevokesValidSessionAndIgnoresMalformedOrBlankTokens() throws Exception {
        User user = new User("Alex", "Pop", null);
        UUID sessionId = UUID.randomUUID();
        String token = sessionId + "." + Base64.getUrlEncoder().withoutPadding().encodeToString(new byte[32]);
        RefreshSession stored = new RefreshSession(
                sessionId, user, sha256Hex(token), "WEB",
                Instant.now().minusSeconds(60), Instant.now().plusSeconds(3600)
        );
        when(sessions.findForUpdate(sessionId)).thenReturn(Optional.of(stored));

        service.logout(null, "WEB");
        service.logout("malformed", "WEB");
        assertThat(stored.getRevokedAt()).isNull();

        service.logout(token, "WEB");
        assertThat(stored.getRevokedAt()).isNotNull();
    }

    @Test
    void currentUserReturnsProfileOrThrows401WhenMissing() {
        User user = new User("Alex", "Pop", null);
        when(users.findById(user.getId())).thenReturn(Optional.of(user));
        UUID missingId = UUID.randomUUID();
        when(users.findById(missingId)).thenReturn(Optional.empty());

        RegistrationResponse profile = service.currentUser(user.getId());
        assertThat(profile.id()).isEqualTo(user.getId());
        assertThat(profile.firstName()).isEqualTo("Alex");

        assertThatThrownBy(() -> service.currentUser(missingId))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED));
    }
}
