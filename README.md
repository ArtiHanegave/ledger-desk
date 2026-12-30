# Ledger Desk

Java 21, Spring Boot, Spring Security, JDBC and React. This payment simulator uses invented INR transactions to demonstrate duplicate prevention, transactional rollback and reconciliation. It does not contact a bank.

## Hosted preview

The root Dockerfile builds a read-only portfolio demo. It starts with four sample wallets, eight payments and two reconciliation reports in an isolated in-memory H2 database. No visitor password or database setup is needed. A restart recreates the sample data. GET and HEAD routes are allowlisted. The demo denies writes at the API level.

Open Analytics and inspect a receipt. In History, compare Provider statement (three discrepancies) with Corrected statement (all matched). The full account and payment workflows are available locally.

### Deploy on Render from GitHub

1. Extract the archive. Create a new GitHub repository. Upload the contents of the extracted directory. Check that Dockerfile, pom.xml, src and ui are at the top level. Commit to main.
2. In the Render Dashboard create a Web Service, authorize the repository and select it.
3. Use the Docker runtime and the main branch. Leave Root Directory blank. Use ./Dockerfile and the default Docker command. Choose the free instance if available. No secrets, database, custom start command or additional environment variables are required. Optionally set the health check path to /api/session.
4. Deploy. When live, open the generated onrender.com address in a private browser window. Confirm that Analytics opens without sign-in and both reports load. The preview must not display New transfer.
5. If the page asks for credentials, check the Dockerfile path and runtime. Do not expose a local installation or share private access files.

### Build locally from source

Use a Java 21 JDK and Maven 3.9. The compiled React bundle is included. For frontend edits, run npm ci then npm run build in ui before rebuilding the JAR.

- Run mvn clean package in the repository root to run the test suite and build the jar.
- Preview locally with java -jar target/ledger-desk-2.0.0.jar --spring.profiles.active=portfolio
- Open http://127.0.0.1:8080. Use Ctrl+C to stop.
- For the private writable simulator only, run java -jar target/ledger-desk-2.0.0.jar without the profile. Use the generated credentials in data/local-access.properties. Keep this mode on your own computer. Administrator, operator and auditor usernames are admin, operator and auditor.

## Code map

Ledger.java handles row locks, retries, refunds and balanced entries. Api.java validates CSV rows and saves comparison snapshots. Access.java controls the private simulator. Portfolio.java sets up the read-only demonstration. The React components are in ui. See WALKTHROUGH.md for example scenarios.
