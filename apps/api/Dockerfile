# syntax=docker/dockerfile:1
# Builds from the repository root:
#   docker build -f apps/api/Dockerfile --target api .       the API (REST and MCP)
#   docker build -f apps/api/Dockerfile --target migrate .   the one-off migration step

ARG NODE_IMAGE=node:26.15.1-alpine3.25@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33

FROM ${NODE_IMAGE} AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH HUSKY=0 TURBO_TELEMETRY_DISABLED=1 CI=1
RUN npm install --global pnpm@12.21.0 && npm cache clean --force
WORKDIR /repo

FROM base AS build
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json .npmrc ./
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store pnpm fetch --frozen-lockfile
COPY . .
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --offline \
 && pnpm turbo run build --filter=@cartizen/api \
 && pnpm --filter @cartizen/api deploy --prod --legacy /out \
 && rm -rf /out/dist && cp -r apps/api/dist /out/dist && find /out/dist -name "*.map" -delete

FROM base AS migrate-build
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json .npmrc ./
COPY packages/config/package.json packages/config/
COPY packages/database/package.json packages/database/
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter @cartizen/database
COPY packages/config packages/config
COPY packages/database packages/database
RUN pnpm --filter @cartizen/database generate

# Shared by both runtime images: no npm, no package manager, an unprivileged user.
FROM ${NODE_IMAGE} AS runtime
# Security fixes released since the base image was built.
RUN apk upgrade --no-cache \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
      /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /opt/yarn* \
      /usr/local/bin/yarn /usr/local/bin/yarnpkg
ENV NODE_ENV=production

# Applies pending migrations and exits. Run it once per release, never from every replica.
FROM runtime AS migrate
WORKDIR /app
COPY --from=migrate-build /repo /app
WORKDIR /app/packages/database
ENV PATH=/app/packages/database/node_modules/.bin:$PATH
USER node
CMD ["node", "node_modules/prisma/build/index.js", "migrate", "deploy"]

FROM runtime AS api
WORKDIR /app
COPY --from=build /out /app
ENV HOST=0.0.0.0 PORT=4000
USER node
EXPOSE 4000
# Ready means the database and Redis answer; the proxy sends traffic only then.
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:4000/health/ready').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
# Node is PID 1 and handles SIGTERM itself (Nest shutdown hooks close connections).
CMD ["node", "dist/main.js"]
