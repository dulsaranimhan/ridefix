# All seven RideFix services in one container, for hosts with a low service limit
# (Railway's trial allows 5 services per project). Each service keeps its own port
# (4001-4007), exactly as in docker compose; Kong routes to them by port.
FROM node:22-alpine AS build
WORKDIR /repo
RUN corepack enable
COPY . .
ENV SERVICES="auth-service request-service matching-service bidding-service tracking-service payment-service notification-service"
RUN set -e; \
    filters=""; for s in $SERVICES; do filters="$filters --filter $s..."; done; \
    pnpm install --frozen-lockfile $filters; \
    pnpm $filters build; \
    for s in $SERVICES; do pnpm --filter "$s" deploy --prod --legacy "/out/$s"; done

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /out /app
COPY infra/railway/start-backend.sh /app/start-backend.sh
USER node
CMD ["sh", "/app/start-backend.sh"]
