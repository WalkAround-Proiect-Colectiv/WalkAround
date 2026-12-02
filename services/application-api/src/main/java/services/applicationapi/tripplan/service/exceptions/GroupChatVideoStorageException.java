package services.applicationapi.tripplan.service.exceptions;

public class GroupChatVideoStorageException extends RuntimeException
{
    public GroupChatVideoStorageException(String message) {
        super(message);
    }

    public GroupChatVideoStorageException(String message, Throwable cause) {
        super(message, cause);
    }
}
