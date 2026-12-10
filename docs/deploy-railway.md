# Temporary deployment on Railway

A short-lived demo deployment of the RideFix backend and admin web on Railway's free trial
(30 days, one-time $5 credit). Local development still uses `docker compose`.

Redis and RabbitMQ are not deployed: no service uses them yet. Routes use the public OSRM server.

## Services to create

Create one Railway project. Every service below is "Deploy from GitHub repo" on branch `main`,
unless it says otherwise. **The service names must match exactly**: Kong reaches each service at
`<name>.railway.internal`.

| Railway service | Source | Public domain |
|---|---|---|
| `postgres` | Railway **PostGIS** template | no |
| `auth-service` | repo, Dockerfile `infra/docker/service.Dockerfile` | no |
| `request-service` | repo, same Dockerfile | no |
| `matching-service` | repo, same Dockerfile | no |
| `bidding-service` | repo, same Dockerfile | no |
| `tracking-service` | repo, same Dockerfile | no |
| `payment-service` | repo, same Dockerfile (optional for the demo) | no |
| `notification-service` | repo, same Dockerfile (optional for the demo) | no |
| `kong` | repo, Dockerfile `infra/railway/kong.Dockerfile` | **yes**, port 8000 |
| `admin-web` | repo, Dockerfile `infra/railway/admin-web.Dockerfile` | **yes**, port 8080 |

## Variables

### Shared (Project → Settings → Shared Variables)

| Variable | Value |
|---|---|
| `JWT_SECRET` | 64 random hex characters (`openssl rand -hex 32`); never commit it |
| `NODE_ENV` | `production` |
| `AUTH_TRANSITION` | `false` |

### Every Node service

| Variable | Value |
|---|---|
| `RAILWAY_DOCKERFILE_PATH` | `infra/docker/service.Dockerfile` |
| `SERVICE` | the service's own name, e.g. `request-service` (used as the Docker build arg) |
| `PORT` | its port: auth 4007, request 4001, matching 4002, bidding 4003, tracking 4004, payment 4005, notification 4006 |
| `JWT_SECRET`, `NODE_ENV`, `AUTH_TRANSITION` | `${{shared.JWT_SECRET}}`, `${{shared.NODE_ENV}}`, `${{shared.AUTH_TRANSITION}}` |
| `<NAME>_DB_URL` | `${{postgres.DATABASE_URL}}` (e.g. `REQUEST_DB_URL`, `AUTH_DB_URL`, `TRACKING_DB_URL`) |
| `REQUEST_SERVICE_URL` … `AUTH_SERVICE_URL` | `http://<name>.railway.internal:<port>`, e.g. `http://request-service.railway.internal:4001` |

Extra: `matching-service` → `OSRM_BASE_URL=https://router.project-osrm.org`;
`bidding-service` → `BID_EXPIRY_MINUTES=15`; `notification-service` → `PUSH_PROVIDER=mock`.

### kong

| Variable | Value |
|---|---|
| `RAILWAY_DOCKERFILE_PATH` | `infra/railway/kong.Dockerfile` |
| `EXTRA_CORS_ORIGINS` | `'https://<admin-web domain>'` (with the single quotes) |

### admin-web

| Variable | Value |
|---|---|
| `RAILWAY_DOCKERFILE_PATH` | `infra/railway/admin-web.Dockerfile` |
| `VITE_API_BASE_URL` | `https://<kong domain>` (no trailing slash) |

After changing `EXTRA_CORS_ORIGINS` or `VITE_API_BASE_URL`, redeploy that service: both are used
at build time.

## First admin account

In Railway, open `auth-service` → the service's shell (or a one-off command) and run:

```sh
ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='12+ characters' node dist/seed-admin.js
```

## Mobile apps

Set `EXPO_PUBLIC_API_BASE_URL=https://<kong domain>` in `apps/driver-mobile/.env` and
`apps/provider-mobile/.env`, then restart Expo.

## Keeping inside the free credit

- Turn on **Serverless** (sleep when idle) for every service; the first request after a pause is slow.
- Set a usage limit under Workspace → Usage.
- Delete the project after the demo.
