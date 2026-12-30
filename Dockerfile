FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /build
COPY pom.xml .
COPY src src
RUN mvn -B -DskipTests package
FROM eclipse-temurin:21-jre
COPY --from=build /build/target/ledger-desk-2.0.0.jar /desk.jar
USER 10001
EXPOSE 8080
ENTRYPOINT ["java","-Xmx230m","-jar","/desk.jar","--spring.profiles.active=portfolio","--server.address=0.0.0.0"]
