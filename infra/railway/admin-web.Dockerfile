# Admin web for Railway: build the static site, then serve it with nginx.
FROM node:22-alpine AS build
# Public Kong address, e.g. https://ridefix-kong.up.railway.app (baked into the site at build time).
ARG VITE_API_BASE_URL
WORKDIR /repo
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile --filter "admin-web..." \
 && VITE_API_BASE_URL="$VITE_API_BASE_URL" pnpm --filter admin-web build

FROM nginx:1.27-alpine
# nginx fills ${PORT} in the template at start-up; Railway sets PORT.
ENV PORT=8080
COPY infra/railway/admin-web.nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /repo/apps/admin-web/dist /usr/share/nginx/html
EXPOSE 8080
