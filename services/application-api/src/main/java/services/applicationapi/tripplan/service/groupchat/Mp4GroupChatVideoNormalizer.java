package services.applicationapi.tripplan.service.groupchat;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.channels.Channels;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;

import org.mp4parser.IsoFile;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import services.applicationapi.tripplan.configurations.GroupChatProperties;
import services.applicationapi.tripplan.service.exceptions.GroupChatInvalidMessageException;

@Service
public class Mp4GroupChatVideoNormalizer implements GroupChatVideoNormalizer
{
    private final GroupChatProperties properties;

    public Mp4GroupChatVideoNormalizer(GroupChatProperties properties)
    {
        this.properties = properties;
    }

    @Override
    public NormalizedVideo normalize(MultipartFile video)
    {
        if (video == null || video.isEmpty())
        {
            throw new GroupChatInvalidMessageException("Choose a valid MP4 video");
        }
        if (video.getSize() > properties.videoMaxBytes())
        {
            throw new GroupChatInvalidMessageException("The video file is too large");
        }
        String contentType = video.getContentType();
        if (contentType == null || !contentType.equalsIgnoreCase("video/mp4"))
        {
            throw new GroupChatInvalidMessageException("Only MP4 videos are supported");
        }
        try
        {
            byte[] bytes = video.getBytes();
            int durationSeconds = extractMp4Duration(bytes);
            if (durationSeconds > properties.videoMaxDurationSeconds())
            {
                throw new GroupChatInvalidMessageException("Video duration is too long");
            }

            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            String sha256 = HexFormat.of().formatHex(digest.digest(bytes));
            return new NormalizedVideo(bytes, sha256, durationSeconds);
        }
        catch (IOException | NoSuchAlgorithmException exception)
        {
            throw new GroupChatInvalidMessageException("Could not read video file");
        }
    }

    private int extractMp4Duration(byte[] bytes) throws IOException
    {
        try (IsoFile isoFile = new IsoFile(Channels.newChannel(new ByteArrayInputStream(bytes))))
        {
            long duration = isoFile.getMovieBox().getMovieHeaderBox().getDuration();
            long timescale = isoFile.getMovieBox().getMovieHeaderBox().getTimescale();
            if (timescale == 0) return 0;
            return (int) (duration / timescale);
        }
        catch (Exception e)
        {
            throw new IOException("Failed to parse MP4 metadata", e);
        }
    }
}