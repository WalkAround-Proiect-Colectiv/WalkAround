package services.applicationapi.tripplan;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.awt.Color;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import services.applicationapi.tripplan.configurations.GroupChatDocumentProperties;
import services.applicationapi.tripplan.configurations.GroupChatProperties;
import services.applicationapi.tripplan.service.exceptions.GroupChatInvalidMessageException;
import services.applicationapi.tripplan.service.groupchat.GroupChatDocumentValidator;
import services.applicationapi.tripplan.service.groupchat.JpegGroupChatImageNormalizer;

class GroupChatMediaValidationTest {

    private final GroupChatDocumentValidator documentValidator =
            new GroupChatDocumentValidator(new GroupChatDocumentProperties(5_242_880L, Duration.ofMinutes(5)));

    private final JpegGroupChatImageNormalizer imageNormalizer =
            new JpegGroupChatImageNormalizer(new GroupChatProperties(
                    "trip-group-chat-topic", 6, 100, 2000, 10, 100,
                    5_242_880L, 16_000_000L, 1600,
                    20_971_520L, 180, Duration.ofMinutes(5), 1000L, 50,
                    Duration.ofSeconds(5), Duration.ofMinutes(1)));

    @Test
    void documentValidatorAcceptsValidPdfDocxTxtCsvAndStripsDirectoryPath() {
        byte[] pdfBytes = "%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF".getBytes(StandardCharsets.US_ASCII);
        var pdf = documentValidator.validate(new MockMultipartFile("file", "C:\\docs\\itinerary.pdf", "application/pdf", pdfBytes));
        assertThat(pdf.extension()).isEqualTo("pdf");
        assertThat(pdf.metadata().fileName()).isEqualTo("itinerary.pdf");
        assertThat(pdf.metadata().contentType()).isEqualTo("application/pdf");
        assertThat(pdf.sha256()).hasSize(64);

        byte[] docxBytes = new byte[]{0x50, 0x4B, 0x03, 0x04, 0x14, 0x00};
        var docx = documentValidator.validate(new MockMultipartFile("file", "plan.docx", "application/octet-stream", docxBytes));
        assertThat(docx.extension()).isEqualTo("docx");

        var txt = documentValidator.validate(new MockMultipartFile("file", "notes.txt", "text/plain", "Day 1\nArrive".getBytes(StandardCharsets.UTF_8)));
        assertThat(txt.metadata().contentType()).isEqualTo("text/plain");

        var csv = documentValidator.validate(new MockMultipartFile("file", "budget.csv", "text/csv", "item,cost\ntrain,20".getBytes(StandardCharsets.UTF_8)));
        assertThat(csv.metadata().contentType()).isEqualTo("text/csv");
    }

    @Test
    void documentValidatorRejectsEmptyUnsupportedFakeHeadersAndInvalidText() {
        assertThatThrownBy(() -> documentValidator.validate(new MockMultipartFile("file", "a.txt", "text/plain", new byte[0])))
                .isInstanceOf(GroupChatInvalidMessageException.class);
        assertThatThrownBy(() -> documentValidator.validate(new MockMultipartFile("file", "run.exe", "application/octet-stream", new byte[]{1, 2})))
                .isInstanceOf(GroupChatInvalidMessageException.class);
        assertThatThrownBy(() -> documentValidator.validate(new MockMultipartFile("file", "bad.pdf", "application/pdf", "not-a-pdf".getBytes())))
                .isInstanceOf(GroupChatInvalidMessageException.class);
        assertThatThrownBy(() -> documentValidator.validate(new MockMultipartFile("file", "bad.docx", "application/octet-stream", "not-zip".getBytes())))
                .isInstanceOf(GroupChatInvalidMessageException.class);
        assertThatThrownBy(() -> documentValidator.validate(new MockMultipartFile("file", "bad.txt", "text/plain", "hi\u0000there".getBytes(StandardCharsets.UTF_8))))
                .isInstanceOf(GroupChatInvalidMessageException.class);
        assertThatThrownBy(() -> documentValidator.validate(new MockMultipartFile("file", "bad.csv", "text/csv", new byte[]{(byte) 0xFF, (byte) 0xFE})))
                .isInstanceOf(GroupChatInvalidMessageException.class);
    }

    @Test
    void imageNormalizerScalesAndReencodesPngAndRejectsInvalidInputs() throws Exception {
        BufferedImage src = new BufferedImage(2000, 1000, BufferedImage.TYPE_INT_ARGB);
        var g = src.createGraphics();
        g.setColor(Color.RED);
        g.fillRect(0, 0, 2000, 1000);
        g.dispose();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(src, "png", out);

        var normalized = imageNormalizer.normalize(new MockMultipartFile("file", "photo.png", "image/png", out.toByteArray()));
        assertThat(normalized.width()).isEqualTo(1600);
        assertThat(normalized.height()).isEqualTo(800);
        assertThat(normalized.sha256()).hasSize(64);
        assertThat(normalized.jpeg()).isNotEmpty();

        assertThatThrownBy(() -> imageNormalizer.normalize(new MockMultipartFile("file", "empty.png", "image/png", new byte[0])))
                .isInstanceOf(GroupChatInvalidMessageException.class);
        assertThatThrownBy(() -> imageNormalizer.normalize(new MockMultipartFile("file", "fake.png", "image/png", "not-image".getBytes())))
                .isInstanceOf(GroupChatInvalidMessageException.class);
    }
}
