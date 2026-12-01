package services.applicationapi.tripplan.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.UUID;

public record GroupChatLocationMessageRequest(
        @NotNull UUID messageId,
        @Size(max = 2000) String body,
        UUID replyToMessageId,
        @NotNull @Valid GroupChatLocationRequest location
) {}