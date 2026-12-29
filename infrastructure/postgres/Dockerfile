# syntax=docker/dockerfile:1
# The official image, with Alpine's security fixes, running as the postgres user from the start.
# Its entrypoint then has no root privileges to drop, so gosu (old, and flagged by scanners) goes.
# A new volume takes the data folder's ownership from the image, so no chown is needed.
FROM postgres:19.0-alpine@sha256:6b82e2d3451fb17269ec8993e3aaad8e02f8d729c8c207a0a3cb83a3e938b6b8
RUN apk upgrade --no-cache && rm /usr/local/bin/gosu
USER postgres
