package services.applicationapi.tripplan.dto;

import jakarta.validation.constraints.NotNull;
import java.util.UUID;

public record ForwardGroupChatMessageRequest(
        @NotNull UUID messageId,
        @NotNull UUID sourceGroupId,
        @NotNull UUID sourceMessageId
) {
}
