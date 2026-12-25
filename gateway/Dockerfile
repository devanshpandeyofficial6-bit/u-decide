FROM alpine:latest

RUN apk add --no-cache nginx nginx-mod-http-brotli \
    && mkdir -p /run/nginx /etc/nginx/http.d \
    && rm -f /etc/nginx/http.d/default.conf

COPY nginx.conf /etc/nginx/http.d/default.conf

EXPOSE 80

HEALTHCHECK --interval=15s --timeout=3s --retries=3 \
  CMD wget -qO- http://127.0.0.1/gateway/health || exit 1

CMD ["nginx", "-g", "daemon off;"]
