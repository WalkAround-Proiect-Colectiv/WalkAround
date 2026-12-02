package services.applicationapi.tripplan.service.exceptions;

public class GroupChatVideoNotFoundException extends RuntimeException
{
    public GroupChatVideoNotFoundException() {
        super("Video message was not found");
    }
}
