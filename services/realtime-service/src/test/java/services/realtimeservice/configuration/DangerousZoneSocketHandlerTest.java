package services.realtimeservice.configuration;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import org.junit.jupiter.api.Test;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;

class DangerousZoneSocketHandlerTest {

    @Test
    void broadcastsToOpenSessionsOnlyAndStopsAfterClose() throws Exception {
        DangerousZoneSocketHandler handler = new DangerousZoneSocketHandler();
        WebSocketSession openSession = mock(WebSocketSession.class);
        when(openSession.isOpen()).thenReturn(true);
        WebSocketSession closedSession = mock(WebSocketSession.class);
        when(closedSession.isOpen()).thenReturn(false);

        handler.afterConnectionEstablished(openSession);
        handler.afterConnectionEstablished(closedSession);

        handler.consumeDangerousZoneEvent("{\"h3Index\":\"cell-1\"}");

        verify(openSession).sendMessage(new TextMessage("{\"h3Index\":\"cell-1\"}"));
        verify(closedSession, never()).sendMessage(any());

        handler.afterConnectionClosed(openSession, CloseStatus.NORMAL);
        handler.consumeDangerousZoneEvent("{\"h3Index\":\"cell-2\"}");
        verify(openSession, never()).sendMessage(new TextMessage("{\"h3Index\":\"cell-2\"}"));
    }
}
