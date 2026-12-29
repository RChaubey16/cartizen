# syntax=docker/dockerfile:1
# pg_dump must match the server's major version, so this starts from the same Postgres image.
FROM postgres:19.0-alpine@sha256:6b82e2d3451fb17269ec8993e3aaad8e02f8d729c8c207a0a3cb83a3e938b6b8
# The upgrade brings security fixes released since the base image was built. gosu is only
# for the database server's entrypoint, which this image doesn't use.
RUN apk upgrade --no-cache && apk add --no-cache age rclone && rm /usr/local/bin/gosu
COPY --chmod=755 backup.sh /usr/local/bin/backup
USER postgres
ENV HOME=/tmp RCLONE_CONFIG=/dev/null
HEALTHCHECK --interval=1m --timeout=10s --start-period=15m --retries=1 CMD ["backup", "check"]
ENTRYPOINT ["backup"]
CMD ["schedule"]
