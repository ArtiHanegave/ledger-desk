package in.tallydesk;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;

@AutoConfigureMockMvc
@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:access;MODE=MySQL")
class AccessTest {
  @Autowired MockMvc api;
  private final String statement =
      "{\"title\":\"Monday\",\"csv\":\"reference,amount\\nTX-8101,1280.00\"}";

  @Test
  void anonymousCannotRead() throws Exception {
    for (String path : new String[] {"/api/history", "/api/ledger"})
      api.perform(get(path)).andExpect(status().isUnauthorized());
  }

  @Test
  @WithMockUser(roles = "AUDITOR")
  void auditorCanOnlyRead() throws Exception {
    api.perform(get("/api/ledger")).andExpect(status().isOk());
    for (String path : new String[] {"/api/reconcile", "/api/transfers"})
      api.perform(post(path).with(csrf()).contentType("application/json").content("{}"))
          .andExpect(status().isForbidden());
  }

  @Test
  @WithMockUser(roles = "OPERATOR")
  void operatorCannotRefund() throws Exception {
    api.perform(
            post("/api/transfers")
                .with(csrf())
                .header("Idempotency-Key", "reverse-test")
                .contentType("application/json")
                .content(
                    "{\"sender\":3,\"recipient\":1,\"paise\":128000,\"reversal\":\"TX-8101\"}"))
        .andExpect(status().isForbidden());
  }

  @Test
  @WithMockUser(roles = "ADMIN")
  void requireCsrf() throws Exception {
    api.perform(post("/api/reconcile").contentType("application/json").content(statement))
        .andExpect(status().isForbidden());
  }

  @Test
  @WithMockUser(username = "operator", roles = "OPERATOR")
  void saveAndReopen() throws Exception {
    var response =
        api.perform(
                post("/api/reconcile")
                    .with(csrf())
                    .contentType("application/json")
                    .content(statement))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.run.author").value("operator"))
            .andExpect(jsonPath("$.run.differences").value(7))
            .andReturn()
            .getResponse()
            .getContentAsString();
    var id =
        new com.fasterxml.jackson.databind.ObjectMapper()
            .readTree(response)
            .path("run")
            .path("id")
            .asText();
    api.perform(get("/api/history/" + id))
        .andExpect(status().isOk())
        .andExpect(content().json(response));
  }
}
