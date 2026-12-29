# Apache JMeter without installing Java on the computer.
FROM eclipse-temurin:21-jre
ARG JMETER_VERSION=5.6.3
WORKDIR /opt
RUN apt-get update && apt-get install -y --no-install-recommends curl fontconfig \
 && rm -rf /var/lib/apt/lists/* \
 && F=apache-jmeter-${JMETER_VERSION}.tgz \
 && curl -fsSLO https://archive.apache.org/dist/jmeter/binaries/$F \
 && curl -fsSL https://archive.apache.org/dist/jmeter/binaries/$F.sha512 | sha512sum -c - \
 && tar xzf $F && rm $F && ln -s /opt/apache-jmeter-${JMETER_VERSION} /opt/jmeter
WORKDIR /work
ENTRYPOINT ["/opt/jmeter/bin/jmeter"]
