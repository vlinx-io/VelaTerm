# Reproducible Linux packaging and repository-metadata builder for VelaTerm APT and YUM/DNF repos.
# Runs natively on the host Docker engine (arm64 on Apple Silicon or amd64 on Linux/Intel) without
# QEMU emulation by building cross-architecture .deb and .rpm packages from prebuilt binaries.

FROM debian:bookworm-slim

ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update && apt-get install -y --no-install-recommends \
      apt-utils \
      ca-certificates \
      createrepo-c \
      dpkg-dev \
      gnupg \
      gzip \
      rpm \
      tar \
      xz-utils \
    && rm -rf /var/lib/apt/lists/*

COPY build-repos.sh /usr/local/bin/build-repos.sh
RUN chmod 0755 /usr/local/bin/build-repos.sh

ENTRYPOINT ["/usr/local/bin/build-repos.sh"]
