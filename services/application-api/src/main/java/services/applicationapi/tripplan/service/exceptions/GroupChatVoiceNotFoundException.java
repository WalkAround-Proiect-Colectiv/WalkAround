package services.applicationapi.tripplan.service.exceptions;

public class GroupChatVoiceNotFoundException extends RuntimeException {
    public GroupChatVoiceNotFoundException() {
        super("Voice message not found in this group");
    }
}
