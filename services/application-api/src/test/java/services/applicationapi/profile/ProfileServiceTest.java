package services.applicationapi.profile;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.awt.Color;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.util.Optional;
import java.util.UUID;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.TransactionCallback;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;
import services.applicationapi.profile.configurations.ProfileProperties;
import services.applicationapi.profile.dto.UpdateProfileRequest;
import services.applicationapi.profile.service.ProfileServiceImpl;
import services.applicationapi.register.dto.RegistrationResponse;
import services.applicationapi.user.model.User;
import services.applicationapi.user.model.UserProfilePicture;
import services.applicationapi.user.repository.UserProfilePictureRepository;
import services.applicationapi.user.repository.UserRepository;

class ProfileServiceTest {
    private UserRepository users;
    private UserProfilePictureRepository pictures;
    private TransactionTemplate transactions;
    private ProfileServiceImpl service;

    @BeforeEach
    void setup() {
        users = mock(UserRepository.class);
        pictures = mock(UserProfilePictureRepository.class);
        transactions = new TransactionTemplate() {
            @Override
            public <T> T execute(TransactionCallback<T> action) {
                return action.doInTransaction(mock(TransactionStatus.class));
            }
        };
        service = new ProfileServiceImpl(users, pictures, transactions, new ProfileProperties(5_242_880L, 16_000_000L, 512));
    }

    private static byte[] pngBytes(int width, int height) throws Exception {
        BufferedImage image = new BufferedImage(width, height, BufferedImage.TYPE_INT_ARGB);
        var graphics = image.createGraphics();
        graphics.setColor(Color.BLUE);
        graphics.fillRect(0, 0, width, height);
        graphics.dispose();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(image, "png", out);
        return out.toByteArray();
    }

    @Test
    void updateUpdatesFieldsAndRejectsTakenUsername() {
        User user = new User("Alex", "Pop", null);
        when(users.findForUpdate(user.getId())).thenReturn(Optional.of(user));
        when(users.existsByUsernameIgnoreCaseAndIdNot("alex_p", user.getId())).thenReturn(false);

        RegistrationResponse updated = service.update(
                user.getId(), new UpdateProfileRequest(" alex_p ", "Alex", "Pop", "Hiker"));
        assertThat(updated.username()).isEqualTo("alex_p");
        assertThat(updated.description()).isEqualTo("Hiker");

        when(users.existsByUsernameIgnoreCaseAndIdNot("taken", user.getId())).thenReturn(true);
        assertThatThrownBy(() -> service.update(user.getId(), new UpdateProfileRequest("taken", "Alex", "Pop", null)))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.CONFLICT));

        when(users.existsByUsernameIgnoreCaseAndIdNot("race", user.getId())).thenReturn(false);
        org.mockito.Mockito.doThrow(new DataIntegrityViolationException("duplicate")).when(users).flush();
        assertThatThrownBy(() -> service.update(user.getId(), new UpdateProfileRequest("race", "Alex", "Pop", null)))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.CONFLICT));
    }

    @Test
    void uploadPictureNormalizesValidPngToJpegAndUpdatesUserUrl() throws Exception {
        User user = new User("Alex", "Pop", null);
        when(users.findForUpdate(user.getId())).thenReturn(Optional.of(user));
        when(pictures.save(any())).thenAnswer(inv -> inv.getArgument(0));

        MockMultipartFile file = new MockMultipartFile("file", "avatar.png", "image/png", pngBytes(800, 400));
        RegistrationResponse result = service.uploadPicture(user.getId(), file);

        assertThat(result.profilePictureUrl()).startsWith("/api/users/me/picture?v=");
        var captor = org.mockito.ArgumentCaptor.forClass(UserProfilePicture.class);
        verify(pictures).save(captor.capture());
        BufferedImage stored = ImageIO.read(new ByteArrayInputStream(captor.getValue().getImageData()));
        assertThat(stored.getWidth()).isEqualTo(512);
        assertThat(stored.getHeight()).isEqualTo(256);
    }

    @Test
    void uploadPictureRejectsEmptyOversizedAndNonImageFiles() {
        UUID userId = UUID.randomUUID();
        MockMultipartFile empty = new MockMultipartFile("file", "empty.png", "image/png", new byte[0]);
        assertThatThrownBy(() -> service.uploadPicture(userId, empty))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST));

        MockMultipartFile oversized = new MockMultipartFile("file", "big.png", "image/png", new byte[5_242_881]);
        assertThatThrownBy(() -> service.uploadPicture(userId, oversized))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.PAYLOAD_TOO_LARGE));

        MockMultipartFile text = new MockMultipartFile("file", "notes.txt", "text/plain", "not-an-image".getBytes());
        assertThatThrownBy(() -> service.uploadPicture(userId, text))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST));
    }

    @Test
    void removePictureDeletesAndClearsUrlAndPictureThrows404WhenMissing() {
        User user = new User("Alex", "Pop", "/api/users/me/picture?v=1");
        when(users.findForUpdate(user.getId())).thenReturn(Optional.of(user));
        when(pictures.findById(user.getId())).thenReturn(Optional.empty());

        RegistrationResponse removed = service.removePicture(user.getId());
        assertThat(removed.profilePictureUrl()).isNull();
        verify(pictures).deleteById(user.getId());

        assertThatThrownBy(() -> service.picture(user.getId()))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND));
    }
}
