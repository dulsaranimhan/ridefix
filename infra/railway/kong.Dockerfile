# Kong gateway for Railway. Railway cannot mount files like Docker Compose, so the
# declarative config is copied into the image, with service hosts switched to
# Railway's private network names (request-service -> request-service.railway.internal).
FROM kong:3.9

# Extra browser origins allowed by CORS, comma-separated and quoted, e.g.
# 'https://ridefix-admin.up.railway.app'. Railway passes service variables as build args.
ARG EXTRA_CORS_ORIGINS=""
# Where the services run. Empty: one Railway service per RideFix service
# (request-service.railway.internal …). Set to e.g. backend.railway.internal when all
# seven run in the single "backend" container (infra/railway/backend.Dockerfile).
ARG UPSTREAM_HOST=""

USER root
COPY infra/kong/kong.yml /kong/kong.yml
RUN if [ -n "$UPSTREAM_HOST" ]; then \
      sed -i -E "s#http://[a-z]+-service:#http://${UPSTREAM_HOST}:#g" /kong/kong.yml; \
    else \
      sed -i -E 's#http://([a-z]+-service):#http://\1.railway.internal:#g' /kong/kong.yml; \
    fi \
 && if [ -n "$EXTRA_CORS_ORIGINS" ]; then \
      sed -i -E "s#origins: \[#origins: [${EXTRA_CORS_ORIGINS}, #" /kong/kong.yml; \
    fi \
 && chown kong /kong/kong.yml
USER kong

ENV KONG_DATABASE=off \
    KONG_DECLARATIVE_CONFIG=/kong/kong.yml \
    KONG_PROXY_LISTEN=0.0.0.0:8000 \
    KONG_ADMIN_LISTEN=off \
    KONG_PROXY_ACCESS_LOG=/dev/stdout \
    KONG_PROXY_ERROR_LOG=/dev/stderr \
    # Railway private addresses can be IPv6 only, so let Kong look up AAAA records too.
    KONG_DNS_ORDER=LAST,SRV,AAAA,A,CNAME

EXPOSE 8000
