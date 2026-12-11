package services.applicationapi.journal.service;

import java.awt.Color;
import java.awt.RenderingHints;
import java.awt.geom.AffineTransform;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Iterator;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import services.applicationapi.journal.configuration.JournalCoverImageProperties;

@Component
public class JournalCoverImageProcessor {

    private static final int ORIENTATION_TAG = 0x0112;
    private final JournalCoverImageProperties properties;

    public JournalCoverImageProcessor(JournalCoverImageProperties properties) {
        this.properties = properties;
    }

    public byte[] process(byte[] upload) {
        if (upload == null || upload.length == 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a JPEG or PNG cover image.");
        }
        if (upload.length > properties.maxBytes()) {
            throw new ResponseStatusException(HttpStatus.CONTENT_TOO_LARGE, "The selected cover image is too large.");
        }
        try (ImageInputStream input = ImageIO.createImageInputStream(new ByteArrayInputStream(upload))) {
            Iterator<ImageReader> readers = ImageIO.getImageReaders(input);
            if (!readers.hasNext()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cover image must be a valid JPEG or PNG file.");
            }
            ImageReader reader = readers.next();
            try {
                String format = reader.getFormatName();
                if (!format.equalsIgnoreCase("jpeg") && !format.equalsIgnoreCase("png")) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cover image must be a valid JPEG or PNG file.");
                }
                reader.setInput(input, true, true);
                int width = reader.getWidth(0);
                int height = reader.getHeight(0);
                if (width <= 0 || height <= 0 || (long) width * height > properties.maxPixels()) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The selected image has too many pixels.");
                }
                BufferedImage source = reader.read(0);
                int orientation = format.equalsIgnoreCase("jpeg") ? readExifOrientation(upload) : 1;
                BufferedImage resized = resizeUpright(source, properties.outputSize(), orientation);
                return encodeJpeg(resized);
            } finally {
                reader.dispose();
            }
        } catch (ResponseStatusException exception) {
            throw exception;
        } catch (IOException | RuntimeException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cover image could not be processed.");
        }
    }

    private static BufferedImage resizeUpright(BufferedImage source, int maxSide, int orientation) {
        double scale = Math.min(1.0, (double) maxSide / Math.max(source.getWidth(), source.getHeight()));
        int width = Math.max(1, (int) Math.round(source.getWidth() * scale));
        int height = Math.max(1, (int) Math.round(source.getHeight() * scale));
        boolean swapsSides = orientation >= 5 && orientation <= 8;
        BufferedImage output = new BufferedImage(
                swapsSides ? height : width,
                swapsSides ? width : height,
                BufferedImage.TYPE_INT_RGB
        );
        var graphics = output.createGraphics();
        try {
            graphics.setColor(Color.WHITE);
            graphics.fillRect(0, 0, output.getWidth(), output.getHeight());
            graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
            graphics.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
            graphics.setTransform(orientationTransform(orientation, width, height));
            graphics.drawImage(source, 0, 0, width, height, null);
        } finally {
            graphics.dispose();
        }
        return output;
    }

    private static AffineTransform orientationTransform(int orientation, int width, int height) {
        return switch (orientation) {
            case 2 -> new AffineTransform(-1, 0, 0, 1, width, 0);
            case 3 -> new AffineTransform(-1, 0, 0, -1, width, height);
            case 4 -> new AffineTransform(1, 0, 0, -1, 0, height);
            case 5 -> new AffineTransform(0, 1, 1, 0, 0, 0);
            case 6 -> new AffineTransform(0, 1, -1, 0, height, 0);
            case 7 -> new AffineTransform(0, -1, -1, 0, height, width);
            case 8 -> new AffineTransform(0, -1, 1, 0, 0, width);
            default -> new AffineTransform();
        };
    }

    private static byte[] encodeJpeg(BufferedImage image) throws IOException {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        if (!ImageIO.write(image, "jpeg", bytes)) {
            throw new IOException("No JPEG writer available");
        }
        return bytes.toByteArray();
    }

    private static int readExifOrientation(byte[] data) {
        try {
            if (data.length < 4 || (data[0] & 0xFF) != 0xFF || (data[1] & 0xFF) != 0xD8) return 1;
            int offset = 2;
            while (offset + 4 <= data.length && (data[offset] & 0xFF) == 0xFF) {
                int marker = data[offset + 1] & 0xFF;
                if (marker == 0xDA || marker == 0xD9) break;
                int length = ((data[offset + 2] & 0xFF) << 8) | (data[offset + 3] & 0xFF);
                if (length < 2 || offset + 2 + length > data.length) break;
                int segment = offset + 4;
                if (marker == 0xE1 && length >= 8
                        && data[segment] == 'E' && data[segment + 1] == 'x' && data[segment + 2] == 'i'
                        && data[segment + 3] == 'f' && data[segment + 4] == 0 && data[segment + 5] == 0) {
                    return orientationFromTiff(data, segment + 6, offset + 2 + length);
                }
                offset += 2 + length;
            }
            return 1;
        } catch (RuntimeException malformed) {
            return 1;
        }
    }

    private static int orientationFromTiff(byte[] data, int tiff, int end) {
        boolean littleEndian;
        if (data[tiff] == 'I' && data[tiff + 1] == 'I') littleEndian = true;
        else if (data[tiff] == 'M' && data[tiff + 1] == 'M') littleEndian = false;
        else return 1;

        long ifdOffset = 0;
        for (int i = 0; i < 4; i++) {
            int idx = littleEndian ? tiff + 7 - i : tiff + 4 + i;
            ifdOffset = (ifdOffset << 8) | (data[idx] & 0xFF);
        }
        int ifd = (int) (tiff + ifdOffset);
        if (ifdOffset < 8 || ifd + 2 > end) return 1;
        int entries = u16(data, ifd, littleEndian);
        for (int i = 0; i < entries; i++) {
            int entry = ifd + 2 + i * 12;
            if (entry + 12 > end) return 1;
            if (u16(data, entry, littleEndian) == ORIENTATION_TAG) {
                int value = u16(data, entry + 8, littleEndian);
                return value >= 1 && value <= 8 ? value : 1;
            }
        }
        return 1;
    }

    private static int u16(byte[] data, int at, boolean littleEndian) {
        int a = data[at] & 0xFF;
        int b = data[at + 1] & 0xFF;
        return littleEndian ? (b << 8) | a : (a << 8) | b;
    }
}