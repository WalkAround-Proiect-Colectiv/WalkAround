package services.applicationapi.tripplan.dto;

import java.util.List;

public record GroupChatMediaPage(List<GroupChatMessageResponse> items, Long nextBeforeSequence) {}
