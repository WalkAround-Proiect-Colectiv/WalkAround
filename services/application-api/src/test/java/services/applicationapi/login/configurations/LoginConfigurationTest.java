package services.applicationapi.login.configurations;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.JwtEncodingException;
import org.springframework.security.oauth2.jwt.JwtException;

class LoginConfigurationTest {
    private static final String SECRET = Base64.getEncoder().encodeToString("0123456789abcdef0123456789abcdef".getBytes());

    private static LoginProperties props(String secret) {
        return new LoginProperties(
                secret, "walkaround", "walkaround-api",
                Duration.ofMinutes(15), Duration.ofDays(30),
                List.of("http://localhost:8081"), false, "walkaround_refresh"
        );
    }

    private static String encode(JwtEncoder encoder, String issuer, String audience, String tokenUse, Instant expiresAt) {
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer(issuer)
                .subject(UUID.randomUUID().toString())
                .audience(List.of(audience))
                .issuedAt(expiresAt.minusSeconds(120))
                .expiresAt(expiresAt)
                .claim("token_use", tokenUse)
                .build();
        return encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
                .getTokenValue();
    }

    @Test
    void encoderAndDecoderRoundTripValidAccessTokensAndRejectInvalidClaims() {
        LoginConfiguration config = new LoginConfiguration();
        LoginProperties properties = props(SECRET);
        JwtEncoder encoder = config.applicationJwtEncoder(properties);
        JwtDecoder decoder = config.applicationJwtDecoder(properties);

        String valid = encode(encoder, "walkaround", "walkaround-api", "access", Instant.now().plusSeconds(300));
        Jwt decoded = decoder.decode(valid);
        assertThat(decoded.getClaimAsString("token_use")).isEqualTo("access");
        assertThat(decoded.getAudience()).contains("walkaround-api");

        String expired = encode(encoder, "walkaround", "walkaround-api", "access", Instant.now().minusSeconds(60));
        assertThatThrownBy(() -> decoder.decode(expired)).isInstanceOf(JwtException.class);

        String wrongIssuer = encode(encoder, "other-issuer", "walkaround-api", "access", Instant.now().plusSeconds(300));
        assertThatThrownBy(() -> decoder.decode(wrongIssuer)).isInstanceOf(JwtException.class);

        String wrongAudience = encode(encoder, "walkaround", "other-audience", "access", Instant.now().plusSeconds(300));
        assertThatThrownBy(() -> decoder.decode(wrongAudience)).isInstanceOf(JwtException.class);

        String wrongUse = encode(encoder, "walkaround", "walkaround-api", "group_chat", Instant.now().plusSeconds(300));
        assertThatThrownBy(() -> decoder.decode(wrongUse)).isInstanceOf(JwtException.class);
    }

    @Test
    void rejectsBlankInvalidBase64AndShortSecrets() {
        LoginConfiguration config = new LoginConfiguration();
        LoginProperties blank = props("");
        JwtEncoder unconfiguredEncoder = config.applicationJwtEncoder(blank);
        JwtDecoder unconfiguredDecoder = config.applicationJwtDecoder(blank);

        assertThatThrownBy(() -> encode(unconfiguredEncoder, "walkaround", "walkaround-api", "access", Instant.now().plusSeconds(60)))
                .isInstanceOf(JwtEncodingException.class);
        assertThatThrownBy(() -> unconfiguredDecoder.decode("a.b.c"))
                .isInstanceOf(BadJwtException.class);

        assertThatThrownBy(() -> config.applicationJwtDecoder(props("not-valid-base64!")))
                .isInstanceOf(IllegalArgumentException.class);

        String shortSecret = Base64.getEncoder().encodeToString("too-short".getBytes());
        assertThatThrownBy(() -> config.applicationJwtDecoder(props(shortSecret)))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void propertiesValidateTokenTtlOrdering() {
        assertThatThrownBy(() -> new LoginProperties(
                SECRET, "walkaround", "walkaround-api",
                Duration.ZERO, Duration.ofDays(1), List.of(), false, "cookie"))
                .isInstanceOf(IllegalArgumentException.class);

        assertThatThrownBy(() -> new LoginProperties(
                SECRET, "walkaround", "walkaround-api",
                Duration.ofMinutes(15), Duration.ofMinutes(15), List.of(), false, "cookie"))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
