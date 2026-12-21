# syntax=docker/dockerfile:1
# pg_dump must match the server's major version, so this starts from the same Postgres image.
FROM postgres:16.16-alpine@sha256:e7642ac3e515e24afb33f63eb6a21f3326e4c0ae6110129f5ef206ee48502c93
# The upgrade brings security fixes released since the base image was built. gosu is only
# for the database server's entrypoint, which this image doesn't use.
RUN apk upgrade --no-cache && apk add --no-cache age rclone && rm /usr/local/bin/gosu
COPY --chmod=755 backup.sh /usr/local/bin/backup
USER postgres
ENV HOME=/tmp RCLONE_CONFIG=/dev/null
HEALTHCHECK --interval=1m --timeout=10s --start-period=15m --retries=1 CMD ["backup", "check"]
ENTRYPOINT ["backup"]
CMD ["schedule"]
