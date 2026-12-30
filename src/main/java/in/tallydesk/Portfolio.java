package in.tallydesk;

import java.util.Map;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.*;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.bind.annotation.*;

@Configuration
@Profile("portfolio")
@RestController
public class Portfolio {
  @Bean
  UserDetailsService noAccounts() {
    return new InMemoryUserDetailsManager();
  }

  @Bean
  SecurityFilterChain preview(HttpSecurity http) throws Exception {
    String[] publicPaths = {
      "/",
      "/index.html",
      "/app.js",
      "/app.css",
      "/inter.woff2",
      "/api/session",
      "/api/ledger",
      "/api/history",
      "/api/history/*"
    };
    return http.authorizeHttpRequests(
            r ->
                r.requestMatchers(HttpMethod.GET, publicPaths)
                    .permitAll()
                    .requestMatchers(HttpMethod.HEAD, publicPaths)
                    .permitAll()
                    .anyRequest()
                    .denyAll())
        .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .logout(l -> l.disable())
        .build();
  }

  @GetMapping("/api/session")
  Map<String, String> session() {
    return Map.of("user", "auditor", "mode", "portfolio");
  }

  @Bean
  CommandLineRunner sample(Ledger ledger, Api api, javax.sql.DataSource db) {
    return args -> {
      try (var connection = db.getConnection()) {
        if (!connection.getMetaData().getURL().equals("jdbc:h2:mem:portfolio"))
          throw new IllegalStateException("Portfolio requires the isolated sample database.");
      }
      ledger.seed();
      var author = new UsernamePasswordAuthenticationToken("demo", null);
      var csv = new StringBuilder("reference,amount\n");
      for (var item : ledger.transfers())
        csv.append(item.ref())
            .append(",")
            .append(java.math.BigDecimal.valueOf(item.paise(), 2))
            .append("\n");
      String exact = csv.toString();
      String mismatch =
          exact
              .replace("TX-8106,480.00", "TX-8106,490.00")
              .replace("TX-8107,725.00", "EXT-9901,99.00");
      api.reconcile(new Api.Statement(mismatch, "Provider statement"), author);
      api.reconcile(new Api.Statement(exact, "Corrected statement"), author);
    };
  }
}
