# Temporary deployment on Railway

A short-lived demo deployment of the RideFix backend and admin web on Railway's free trial
(30 days, one-time $5 credit). Local development still uses `docker compose`.

Redis and RabbitMQ are not deployed: no service uses them yet. Routes use the public OSRM server.

## Services to create

Railway's trial allows **5 services per project**, so the seven Node services run together in one
`backend` container (each on its own port, 4001-4007, exactly as in docker compose).

| Railway service | Source                                                | Public domain      |
| --------------- | ----------------------------------------------------- | ------------------ |
| `PostGIS`       | template "PostGIS" (`postgis/postgis:17-3.5`)         | no                 |
| `backend`       | repo, Dockerfile `infra/railway/backend.Dockerfile`   | no                 |
| `kong`          | repo, Dockerfile `infra/railway/kong.Dockerfile`      | **yes**, port 8000 |
| `admin-web`     | repo, Dockerfile `infra/railway/admin-web.Dockerfile` | **yes**, port 8080 |

The service name `backend` matters: Kong reaches it at `backend.railway.internal`.

## Variables

### backend

| Variable                  | Value                                                                         |
| ------------------------- | ----------------------------------------------------------------------------- |
| `RAILWAY_DOCKERFILE_PATH` | `infra/railway/backend.Dockerfile`                                            |
| `DATABASE_URL`            | `${{PostGIS.DATABASE_URL}}` (the start script gives it to all seven services) |
| `JWT_SECRET`              | 64 random hex characters (`openssl rand -hex 32`); never commit it            |
| `NODE_ENV`                | `production`                                                                  |

Optional: `OSRM_BASE_URL`, `BID_EXPIRY_MINUTES`, `PUSH_PROVIDER` (defaults: public OSRM, 15, mock).

### kong

| Variable                  | Value                                                   |
| ------------------------- | ------------------------------------------------------- |
| `RAILWAY_DOCKERFILE_PATH` | `infra/railway/kong.Dockerfile`                         |
| `UPSTREAM_HOST`           | `backend.railway.internal`                              |
| `EXTRA_CORS_ORIGINS`      | `'https://<admin-web domain>'` (with the single quotes) |

### admin-web

| Variable                  | Value                                       |
| ------------------------- | ------------------------------------------- |
| `RAILWAY_DOCKERFILE_PATH` | `infra/railway/admin-web.Dockerfile`        |
| `VITE_API_BASE_URL`       | `https://<kong domain>` (no trailing slash) |

After changing `UPSTREAM_HOST`, `EXTRA_CORS_ORIGINS` or `VITE_API_BASE_URL`, redeploy that service:
they are used at build time.

## CI and CD

- **CI:** GitHub Actions (`.github/workflows/ci.yml`) runs typecheck, test and build on every push.
- **CD:** each Railway service auto-deploys from `main`. Turn on **Wait for CI** in each service's
  settings so Railway deploys a commit only after the GitHub Actions workflow on it passes.

## First admin account

In Railway, open the `backend` service's shell and run:

```sh
cd /app/auth-service && AUTH_DB_URL="$DATABASE_URL" ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='12+ characters' node dist/seed-admin.js
```

## Mobile apps

Set `EXPO_PUBLIC_API_BASE_URL=https://<kong domain>` in `apps/driver-mobile/.env` and
`apps/provider-mobile/.env`, then restart Expo.

## Keeping inside the free credit

- Turn on **Serverless** (sleep when idle) for every service; the first request after a pause is slow.
- Set a usage limit under Workspace → Usage.
- Delete the project after the demo.
