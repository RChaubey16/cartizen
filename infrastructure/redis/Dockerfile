# syntax=docker/dockerfile:1
# The official image, with Alpine's security fixes, running as the redis user.
FROM redis:7.4.12-alpine@sha256:7f7d30b7fdd09467bac58198a1f166dd69789d348d4fe859cccb20e0cf287fbe
RUN apk upgrade --no-cache
USER redis
