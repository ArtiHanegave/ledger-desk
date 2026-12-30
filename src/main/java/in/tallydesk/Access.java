package in.tallydesk;

import java.nio.file.*;
import java.nio.file.attribute.PosixFilePermissions;
import java.util.*;
import org.springframework.context.annotation.*;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.userdetails.*;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.*;

@Profile("!portfolio")
@Configuration
@RestController
public class Access {
  @Bean
  SecurityFilterChain permissions(HttpSecurity http) throws Exception {
    return http.authorizeHttpRequests(
            r ->
                r.requestMatchers(
                        "/",
                        "/index.html",
                        "/app.js",
                        "/app.css",
                        "/inter.woff2",
                        "/api/session",
                        "/error")
                    .permitAll()
                    .requestMatchers("/api/transfers", "/api/reconcile")
                    .hasAnyRole("ADMIN", "OPERATOR")
                    .requestMatchers("/api/ledger", "/api/history", "/api/history/*")
                    .authenticated()
                    .anyRequest()
                    .denyAll())
        .requestCache(r -> r.disable())
        .exceptionHandling(e -> e.authenticationEntryPoint((req, res, err) -> res.setStatus(401)))
        .formLogin(
            login ->
                login
                    .loginPage("/")
                    .loginProcessingUrl("/api/login")
                    .successHandler((req, res, user) -> res.setStatus(204))
                    .failureHandler((req, res, err) -> res.setStatus(401))
                    .permitAll())
        .logout(
            l ->
                l.logoutUrl("/api/logout")
                    .logoutSuccessHandler((req, res, user) -> res.setStatus(204)))
        .build();
  }

  @GetMapping("/api/session")
  Map<String, String> session(Authentication auth, CsrfToken csrf) {
    return Map.of("user", auth == null ? "" : auth.getName(), "csrf", csrf.getToken());
  }

  @Bean
  UserDetailsService users() throws Exception {
    String[] roles = {"admin", "operator", "auditor"};
    var passwords = new Properties();
    for (String role : roles) {
      var value = System.getenv("DESK_" + role.toUpperCase(Locale.ROOT));
      if (value != null) passwords.setProperty(role, value);
    }
    if (passwords.isEmpty()) {
      // Only the single-machine demo uses a local, first-run credential sheet.
      Path file = Path.of("data", "local-access.properties");
      if (!Files.exists(file)) {
        Files.createDirectories(file.getParent());
        if (file.getFileSystem().supportedFileAttributeViews().contains("posix"))
          Files.createFile(
              file,
              PosixFilePermissions.asFileAttribute(PosixFilePermissions.fromString("rw-------")));
        else Files.createFile(file);
        for (String role : roles)
          passwords.setProperty(
              role, UUID.randomUUID().toString().replace("-", "").substring(0, 18));
        try (var os = Files.newOutputStream(file)) {
          passwords.store(os, "Private demo passwords. Keep this file local.");
        }
      } else
        try (var input = Files.newInputStream(file)) {
          passwords.load(input);
        }
    }
    var manager = new InMemoryUserDetailsManager();
    var encoder = new BCryptPasswordEncoder();
    Set<String> distinct = new HashSet<>();
    for (String role : roles) {
      var password = passwords.getProperty(role, "");
      if (password.length() < 12
          || password.getBytes(java.nio.charset.StandardCharsets.UTF_8).length > 72
          || !distinct.add(password))
        throw new IllegalArgumentException(
            "Set three different demo passwords, 12 to 72 ASCII characters each.");
      manager.createUser(
          User.withUsername(role)
              .password("{bcrypt}" + encoder.encode(password))
              .roles(role.toUpperCase(Locale.ROOT))
              .build());
    }
    return manager;
  }
}
