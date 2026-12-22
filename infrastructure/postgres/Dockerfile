# syntax=docker/dockerfile:1
# The official image, with Alpine's security fixes, running as the postgres user from the start.
# Its entrypoint then has no root privileges to drop, so gosu (old, and flagged by scanners) goes.
# A new volume takes the data folder's ownership from the image, so no chown is needed.
FROM postgres:16.16-alpine@sha256:e7642ac3e515e24afb33f63eb6a21f3326e4c0ae6110129f5ef206ee48502c93
RUN apk upgrade --no-cache && rm /usr/local/bin/gosu
USER postgres
