package services.applicationapi.calendar.service;

import java.nio.charset.StandardCharsets;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.client.RestClientException;
import services.applicationapi.calendar.configurations.CalendarMailProperties;
import services.applicationapi.calendar.model.PendingCalendarEmail;
import tools.jackson.databind.JsonNode;

@Service
public class MailjetCalendarMailSender implements CalendarMailSender {

    private static final Logger log = LoggerFactory.getLogger(MailjetCalendarMailSender.class);

    private final RestClient restClient;
    private final CalendarMailProperties properties;

    public MailjetCalendarMailSender(@Qualifier("calendarMailjetRestClient") RestClient restClient,
            CalendarMailProperties properties) {
        this.restClient = restClient;
        this.properties = properties;
    }

    @Override
    public MailOutcome send(PendingCalendarEmail email) {
        if (!properties.configured()) {
            log.warn("Calendar email delivery is waiting for Mailjet credentials and a verified sender");
            return MailOutcome.RETRY;
        }
        if (email.recipientEmail() == null || email.recipientEmail().isBlank()) {
            log.warn("Calendar email {} has no verified recipient for user {}", email.id(), email.userId());
            return MailOutcome.REJECTED;
        }

        String when = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm 'UTC'")
                .withZone(ZoneOffset.UTC).format(email.startsAt());
        String body = "Your calendar activity \"" + email.title() + "\" starts " + when
                + ". This is your calendar reminder.";
        String credentials = properties.apiKey() + ":" + properties.apiSecretKey();
        String authorization = "Basic " + Base64.getEncoder()
                .encodeToString(credentials.getBytes(StandardCharsets.UTF_8));

        try {
            JsonNode response = restClient.post()
                    .uri("/v3.1/send")
                    .header(HttpHeaders.AUTHORIZATION, authorization)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("Messages", List.of(Map.of(
                            "From", Map.of("Email", properties.fromEmail(), "Name", properties.fromName()),
                            "To", List.of(Map.of("Email", email.recipientEmail())),
                            "Subject", "Calendar reminder: " + email.title(),
                            "TextPart", body,
                            "CustomID", email.id().toString()))))
                    .retrieve()
                    .body(JsonNode.class);
            if (response != null && response.path("Messages").isArray()
                    && response.path("Messages").size() == 1
                    && "success".equalsIgnoreCase(response.path("Messages").get(0).path("Status").asText())) {
                return MailOutcome.SENT;
            }
            log.warn("Mailjet rejected calendar email {} in its response", email.id());
            return MailOutcome.REJECTED;
        } catch (RestClientResponseException exception) {
            int status = exception.getStatusCode().value();
            log.warn("Mailjet returned HTTP {} for calendar email {}", status, email.id());
            return status == 401 || status == 403 || status == 429 || status >= 500
                    ? MailOutcome.RETRY : MailOutcome.REJECTED;
        } catch (RestClientException exception) {
            log.warn("Mailjet transport failed for calendar email {}: {}", email.id(), exception.getClass().getSimpleName());
            return MailOutcome.RETRY;
        }
    }
}
