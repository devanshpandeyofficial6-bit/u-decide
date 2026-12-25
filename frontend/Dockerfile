# ── Build stage ───────────────────────────────────────────────────────────
FROM node:20-alpine AS build
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .

# Public API URLs only — defaults use same-origin gateway paths (/api/*).
# NEVER put private secrets or API keys in VITE_* variables!
ARG VITE_USERS_API=/api/users
ARG VITE_LISTINGS_API=/api/listings
ARG VITE_CHAT_API=/api/chat
ENV VITE_USERS_API=$VITE_USERS_API
ENV VITE_LISTINGS_API=$VITE_LISTINGS_API
ENV VITE_CHAT_API=$VITE_CHAT_API

RUN npm run build && node scripts/precompress.mjs

# ── Serve stage (Official Alpine Nginx + Brotli static/dynamic + SPA) ────
FROM alpine:latest

RUN apk add --no-cache nginx nginx-mod-http-brotli \
    && mkdir -p /run/nginx /usr/share/nginx/html /etc/nginx/http.d \
    && rm -f /etc/nginx/http.d/default.conf

COPY nginx.conf /etc/nginx/http.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

RUN nginx -t

EXPOSE 80

HEALTHCHECK --interval=15s --timeout=3s --retries=3 \
  CMD wget -qO- http://127.0.0.1/healthz || exit 1

CMD ["nginx", "-g", "daemon off;"]
