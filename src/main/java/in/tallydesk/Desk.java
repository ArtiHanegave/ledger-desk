package in.tallydesk;

import org.springframework.boot.*;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;

@SpringBootApplication
public class Desk {
  public static void main(String[] args) {
    SpringApplication.run(Desk.class, args);
  }

  @org.springframework.context.annotation.Profile("!portfolio")
  @Bean
  CommandLineRunner demo(Ledger ledger) {
    return args -> ledger.seed();
  }
}
