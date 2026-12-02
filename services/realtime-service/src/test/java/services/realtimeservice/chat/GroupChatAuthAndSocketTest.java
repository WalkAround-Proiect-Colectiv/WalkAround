package services.realtimeservice.chat;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nimbusds.jose.jwk.source.ImmutableSecret;
import java.net.URI;
import java.time.Instant;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistration;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;
import services.realtimeservice.notifications.NotificationProperties;
import tools.jackson.databind.json.JsonMapper;

class GroupChatAuthAndSocketTest {
    private static final byte[] SECRET = "0123456789abcdef0123456789abcdef".getBytes();
    private static final NotificationProperties PROPERTIES = new NotificationProperties(
            Base64.getEncoder().encodeToString(SECRET), "walkaround", "walkaround-api",
            "event-reminders-topic", "notification-inbox-topic");

    private final GroupChatHandshakeInterceptor interceptor =
            new GroupChatHandshakeInterceptor(new GroupChatTokenConfiguration().groupChatJwtDecoder(PROPERTIES));

    private static String token(UUID userId, UUID conversationId, String audience, String tokenUse) {
        NimbusJwtEncoder encoder = new NimbusJwtEncoder(new ImmutableSecret<>(new SecretKeySpec(SECRET, "HmacSHA256")));
        var builder = JwtClaimsSet.builder()
                .issuer("walkaround")
                .subject(userId.toString())
                .audience(List.of(audience))
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(600))
                .claim("token_use", tokenUse);
        if (conversationId != null) {
            builder.claim("conversation_id", conversationId.toString());
        }
        return encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), builder.build()))
                .getTokenValue();
    }

    private boolean handshake(String query, Map<String, Object> attributes, ServerHttpResponse response) {
        ServerHttpRequest request = mock(ServerHttpRequest.class);
        when(request.getURI()).thenReturn(URI.create("ws://localhost:8083/ws/group-chats" + query));
        return interceptor.beforeHandshake(request, response, null, attributes);
    }

    @Test
    void handshakeValidatesGroupChatTokenClaimsAndRejectsInvalidTokens() {
        UUID userId = UUID.randomUUID();
        UUID conversationId = UUID.randomUUID();
        Map<String, Object> attributes = new HashMap<>();

        boolean accepted = handshake(
                "?token=" + token(userId, conversationId, "walkaround-api", "group_chat"),
                attributes, mock(ServerHttpResponse.class));
        assertThat(accepted).isTrue();
        assertThat(attributes).containsEntry(GroupChatHandshakeInterceptor.CONVERSATION_ID, conversationId);
        assertThat(attributes).containsEntry(GroupChatHandshakeInterceptor.USER_ID, userId);
        assertThat(attributes.get(GroupChatHandshakeInterceptor.EXPIRES_AT)).isInstanceOf(Instant.class);

        ServerHttpResponse response = mock(ServerHttpResponse.class);
        assertThat(handshake("", new HashMap<>(), response)).isFalse();
        assertThat(handshake("?token=bad", new HashMap<>(), response)).isFalse();
        assertThat(handshake("?token=" + token(userId, conversationId, "walkaround-api", "access"), new HashMap<>(), response)).isFalse();
        assertThat(handshake("?token=" + token(userId, null, "walkaround-api", "group_chat"), new HashMap<>(), response)).isFalse();
        assertThat(handshake("?token=" + token(userId, conversationId, "other-api", "group_chat"), new HashMap<>(), response)).isFalse();
        verify(response, times(5)).setStatusCode(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void registersGroupChatWebSocketWithInterceptor() {
        GroupChatSocketHandler handler = mock(GroupChatSocketHandler.class);
        WebSocketHandlerRegistry registry = mock(WebSocketHandlerRegistry.class);
        WebSocketHandlerRegistration registration = mock(WebSocketHandlerRegistration.class);
        when(registry.addHandler(handler, "/ws/group-chats")).thenReturn(registration);
        when(registration.addInterceptors(interceptor)).thenReturn(registration);

        new GroupChatWebSocketConfig(handler, interceptor).registerWebSocketHandlers(registry);

        verify(registry).addHandler(handler, "/ws/group-chats");
        verify(registration).addInterceptors(interceptor);
        verify(registration).setAllowedOrigins("*");
    }

    private static WebSocketSession chatSession(String id, UUID conversationId, Instant expiresAt) {
        WebSocketSession session = mock(WebSocketSession.class);
        Map<String, Object> attributes = new HashMap<>();
        if (conversationId != null) {
            attributes.put(GroupChatHandshakeInterceptor.CONVERSATION_ID, conversationId);
        }
        if (expiresAt != null) {
            attributes.put(GroupChatHandshakeInterceptor.EXPIRES_AT, expiresAt);
        }
        when(session.getId()).thenReturn(id);
        when(session.getAttributes()).thenReturn(attributes);
        when(session.isOpen()).thenReturn(true);
        return session;
    }

    @Test
    void socketHandlerAcksSubscriptionFansOutByConversationDeduplicatesAndClosesInvalid() throws Exception {
        GroupChatSocketHandler handler = new GroupChatSocketHandler(JsonMapper.builder().build());
        UUID convA = UUID.randomUUID();
        UUID convB = UUID.randomUUID();

        WebSocketSession sessionA = chatSession("s-a", convA, Instant.now().plusSeconds(300));
        WebSocketSession sessionB = chatSession("s-b", convB, Instant.now().plusSeconds(300));
        WebSocketSession expired = chatSession("s-exp", convA, Instant.now().minusSeconds(10));

        handler.afterConnectionEstablished(sessionA);
        handler.afterConnectionEstablished(sessionB);
        handler.afterConnectionEstablished(expired);

        verify(sessionA).sendMessage(argThat((TextMessage m) -> m.getPayload().contains("SUBSCRIBED")));
        verify(expired).close(CloseStatus.POLICY_VIOLATION);

        handler.handleTextMessage(sessionA, new TextMessage("hello"));
        verify(sessionA).close(CloseStatus.POLICY_VIOLATION);

        String event1 = String.format(
                "{\"type\":\"GROUP_CHAT_MESSAGE\",\"conversationId\":\"%s\",\"messageId\":\"%s\",\"eventSequence\":1,\"body\":\"Hi\"}",
                convA, UUID.randomUUID());
        handler.consume(event1);
        handler.consume(event1); // duplicate sequence should be skipped
        handler.consume("not-json");

        verify(sessionA, times(1)).sendMessage(argThat((TextMessage m) -> m.getPayload().equals(event1)));
        verify(sessionB, never()).sendMessage(argThat((TextMessage m) -> m.getPayload().equals(event1)));

        handler.afterConnectionClosed(sessionA, CloseStatus.NORMAL);
        String event2 = String.format(
                "{\"type\":\"GROUP_CHAT_MESSAGE\",\"conversationId\":\"%s\",\"messageId\":\"%s\",\"eventSequence\":2,\"body\":\"Next\"}",
                convA, UUID.randomUUID());
        handler.consume(event2);
        verify(sessionA, never()).sendMessage(argThat((TextMessage m) -> m.getPayload().equals(event2)));
    }
}
