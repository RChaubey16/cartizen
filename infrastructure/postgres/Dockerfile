# syntax=docker/dockerfile:1
# The official image, with Alpine's security fixes, running as the postgres user from the start.
# Its entrypoint then has no root privileges to drop, so gosu (old, and flagged by scanners) goes.
# A new volume takes the data folder's ownership from the image, so no chown is needed.
FROM postgres:18.6-alpine@sha256:9ba53c7d41ea093baf5c1ba635ba5434c4f979880527d49bb7d9237d3193085b
RUN apk upgrade --no-cache && rm /usr/local/bin/gosu
USER postgres
