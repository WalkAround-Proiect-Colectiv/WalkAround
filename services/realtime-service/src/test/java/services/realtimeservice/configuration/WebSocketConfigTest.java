package services.realtimeservice.configuration;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import org.junit.jupiter.api.Test;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistration;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;
import services.realtimeservice.notifications.NotificationHandshakeInterceptor;

class WebSocketConfigTest {

    @Test
    void registersDangerousZonesSocketWithHandshakeInterceptor() {
        DangerousZoneSocketHandler handler = mock(DangerousZoneSocketHandler.class);
        NotificationHandshakeInterceptor interceptor = mock(NotificationHandshakeInterceptor.class);
        WebSocketHandlerRegistry registry = mock(WebSocketHandlerRegistry.class);
        WebSocketHandlerRegistration registration = mock(WebSocketHandlerRegistration.class);

        when(registry.addHandler(handler, "/ws/dangerous-zones")).thenReturn(registration);
        when(registration.addInterceptors(interceptor)).thenReturn(registration);

        new WebSocketConfig(handler, interceptor).registerWebSocketHandlers(registry);

        verify(registry).addHandler(handler, "/ws/dangerous-zones");
        verify(registration).addInterceptors(interceptor);
        verify(registration).setAllowedOrigins("*");
    }
}
