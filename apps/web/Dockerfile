# syntax=docker/dockerfile:1
# Etapa 1: compilar la SPA con Vite.
FROM node:24-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f AS build
ENV PNPM_HOME="/pnpm" \
    PATH="/pnpm:$PATH" \
    HUSKY=0
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /repo

COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/web/package.json apps/web/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm fetch

COPY . .
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile --offline
# La SPA usa VITE_API_BASE_URL por defecto "/api/v1" (mismo origen vía Caddy).
RUN pnpm --filter @oasis/shared build && pnpm --filter @oasis/web build

# Etapa 2: Caddy sirve la SPA y hace de reverse proxy del API.
# Corre sin root (`oasis`, UID 10001); en compose requiere `NET_BIND_SERVICE`
# para enlazar los puertos 80 y 443 con filesystem en solo lectura (HT-05).
FROM caddy:2-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0 AS runtime
RUN adduser -D -u 10001 oasis \
 && mkdir -p /data /config /srv \
 && chown -R oasis:oasis /data /config /srv /etc/caddy
COPY --from=build --chown=oasis:oasis /repo/apps/web/dist /srv
COPY --chown=oasis:oasis apps/web/Caddyfile /etc/caddy/Caddyfile
USER oasis
EXPOSE 80 443
