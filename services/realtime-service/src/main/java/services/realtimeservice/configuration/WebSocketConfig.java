package services.realtimeservice.configuration;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;
import services.realtimeservice.notifications.NotificationHandshakeInterceptor;

@Configuration
@EnableWebSocket
public class WebSocketConfig implements WebSocketConfigurer
{
    private final DangerousZoneSocketHandler socketHandler;
    private final NotificationHandshakeInterceptor handshakeInterceptor;

    public WebSocketConfig(
            DangerousZoneSocketHandler socketHandler,
            NotificationHandshakeInterceptor handshakeInterceptor)
    {
        this.socketHandler = socketHandler;
        this.handshakeInterceptor = handshakeInterceptor;
    }
    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry)
    {
        registry.addHandler(socketHandler, "/ws/dangerous-zones")
                .addInterceptors(handshakeInterceptor)
                .setAllowedOrigins("*");
    }
}