package services.applicationapi.configuration;

import static org.mockito.Mockito.mock;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.mock.web.MockServletContext;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.support.AnnotationConfigWebApplicationContext;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;

class SecurityConfigurationTest {
    private AnnotationConfigWebApplicationContext context;
    private MockMvc mvc;

    @Configuration
    @EnableWebMvc
    @EnableWebSecurity
    @Import(SecurityConfiguration.class)
    static class TestConfiguration {
        @Bean("applicationJwtDecoder")
        JwtDecoder decoder() {
            return mock(JwtDecoder.class);
        }
    }

    @BeforeEach
    void setup() {
        context = new AnnotationConfigWebApplicationContext();
        context.setServletContext(new MockServletContext());
        context.register(TestConfiguration.class);
        context.refresh();
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    @AfterEach
    void close() {
        context.close();
    }

    @Test
    void featureEndpointsRequireAuthentication() throws Exception {
        mvc.perform(get("/api/v1/dangerous-zones")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/places/search").param("q", "cluj")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/places/reverse").param("lat", "46.77").param("lon", "23.59")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/places/nearby").param("type", "police").param("lat", "46.77").param("lon", "23.59")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/poi-comments").param("poiId", "osm:n/123")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/routes/pedestrian")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/recommendations/activities").param("latitude", "46.77").param("longitude", "23.59")).andExpect(status().isUnauthorized());
    }

    @Test
    void authAndActuatorEndpointsRemainPublic() throws Exception {
        mvc.perform(post("/api/registrations/google")).andExpect(status().isNotFound());
        mvc.perform(post("/api/sessions/google")).andExpect(status().isNotFound());
        mvc.perform(post("/api/sessions/refresh")).andExpect(status().isNotFound());
        mvc.perform(post("/api/sessions/logout")).andExpect(status().isNotFound());
        mvc.perform(post("/api/mobile/sessions/google")).andExpect(status().isNotFound());
        mvc.perform(post("/api/mobile/sessions/refresh")).andExpect(status().isNotFound());
        mvc.perform(post("/api/mobile/sessions/logout")).andExpect(status().isNotFound());
        mvc.perform(get("/actuator/health")).andExpect(status().isNotFound());
    }
}
