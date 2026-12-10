# RideFix

[![CI](https://github.com/dulsaranimhan/ridefix/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/dulsaranimhan/ridefix/actions/workflows/ci.yml)

RideFix connects drivers who need roadside help or garage services with nearby providers in Sri
Lanka.

- **Drivers** send a request with their location and problem, compare price and ETA offers from
  nearby providers, accept one, follow the provider live on a map, pay in cash and leave a review.
- **Providers** go online, share their GPS location, see nearby requests, send bids, and move an
  accepted job through On the way, In progress and Completed.
- **Admins** see live requests and bids, request and provider statistics, manage user accounts
  (block / unblock) and approve provider profiles.

Architecture reference: **RideFix_Architecture_Design.pdf**. Short summary:
[docs/architecture.md](docs/architecture.md).

## Architecture

```
 Driver app (Expo)   Provider app (Expo)   Admin web (React + Vite)
          \                 |                    /
           \                |                   /
            +------  Kong API Gateway :8000  --+
                            |
   +-------+--------+-------+--------+---------+-------------+
   |       |        |       |        |         |             |
 auth  request  matching bidding  tracking  payment  notification
 4007   4001     4002     4003     4004      4005       4006
   \       \        |       /        /         /             /
    +-------+-------+------+--------+---------+-------------+
                            |
                PostgreSQL 17 + PostGIS (ridefix_db)
```

| Service                | Port | Responsibility                                                                    |
| ---------------------- | ---- | --------------------------------------------------------------------------------- |
| `auth-service`         | 4007 | Accounts, bcrypt passwords, JWT login, profile edit, admin user management        |
| `request-service`      | 4001 | Requests, status lifecycle, reviews, photos, admin request list                   |
| `matching-service`     | 4002 | Provider availability and profiles, PostGIS nearby search, matches, OSRM routes   |
| `bidding-service`      | 4003 | Bids, accept / reject / withdraw, bid expiry                                      |
| `tracking-service`     | 4004 | Live provider location over Socket.IO, last known location (PostGIS)              |
| `payment-service`      | 4005 | Checkout and signed-notification checks (sandbox); the MVP is paid in cash        |
| `notification-service` | 4006 | Service shell for push notifications (planned)                                    |

Main rules:

- Every service owns its own tables and never reads or writes another service's tables. Services
  talk over HTTP (for example Request -> Matching when a request is created).
- Users come from a verified JWT issued by `auth-service`; services check role and ownership.
  A user ID or role in a request body is never trusted.
- Maps use OpenStreetMap tiles, Nominatim for addresses and OSRM for routes. No paid map keys.

## Repository layout

```
apps/        driver-mobile, provider-mobile (Expo + React Native + TS), admin-web (React + Vite + TS)
services/    the seven Node.js + Express + TypeScript services above, each with migrations/ and tests
packages/    service-kit (shared Express setup, JWT checks, errors), ui-tokens (brand colours), tsconfig
contracts/   OpenAPI contracts and event notes
infra/       Kong config, Docker files, PostGIS init, Railway deployment files
docs/        architecture, decisions, data ownership, status transitions, deployment guide
.github/     GitHub Actions CI workflow
```

## Tech stack

| Area      | Choice                                                                 |
| --------- | ---------------------------------------------------------------------- |
| Mobile    | Expo SDK, React Native, TypeScript, Leaflet map in a WebView           |
| Admin web | React, Vite, React Router, lucide-react icons                          |
| Gateway   | Kong 3.9 (DB-less, declarative `infra/kong/kong.yml`)                  |
| Services  | Node.js 22, Express, TypeScript, Socket.IO (tracking)                  |
| Database  | PostgreSQL 17 + PostGIS 3.5                                            |
| Auth      | Own `auth-service`: bcrypt + JWT (HS256), checked by `service-kit`     |
| Testing   | Jest + Supertest (services), Vitest (admin web)                        |
| Tooling   | pnpm workspaces, Turborepo, Prettier, Docker Compose, GitHub Actions   |
| Hosting   | Railway (backend, Kong, admin web, PostGIS), auto-deploy from `main`   |

## Getting started

Prerequisites: Node.js 22 (`nvm use`), pnpm 10 (`corepack enable`), Docker Desktop.

```bash
git clone https://github.com/dulsaranimhan/ridefix.git
cd ridefix
corepack enable
pnpm install
cp .env.example .env      # set JWT_SECRET, POSTGRES_PASSWORD and the seed passwords
```

### Run the backend

```bash
docker compose up --build            # PostGIS + Kong (http://localhost:8000) + all 7 services
curl http://localhost:8000/health/request
docker compose down                  # stop (add -v to wipe the database)
```

Each service applies its own SQL migrations on start.

### Demo accounts

```bash
pnpm --filter auth-service seed:admin   # admin from ADMIN_EMAIL / ADMIN_PASSWORD in .env
pnpm --filter auth-service seed:demo    # one demo driver and one demo provider
```

### Run the apps

```bash
pnpm --filter admin-web dev          # http://localhost:5173
pnpm --filter driver-mobile dev      # scan the QR code with Expo Go
pnpm --filter provider-mobile dev
```

On a phone, set `EXPO_PUBLIC_API_BASE_URL` in `apps/*-mobile/.env` to the backend computer's LAN IP
(for example `http://192.168.1.20:8000`), not `localhost`.

## Quality checks

```bash
pnpm typecheck       # TypeScript in every workspace
pnpm test            # Jest + Supertest service tests, Vitest admin tests
pnpm build           # build every service and the admin web
pnpm format:check    # Prettier
```

Service tests use in-memory fakes, so they need no database.

## CI/CD

- **CI** ([.github/workflows/ci.yml](.github/workflows/ci.yml)): on every push and pull request to
  `main`, GitHub Actions installs with `pnpm install --frozen-lockfile`, then runs format check,
  typecheck, tests and build.
- **CD**: Railway watches `main` and redeploys the backend, Kong and admin web after CI passes. See
  [docs/deploy-railway.md](docs/deploy-railway.md).
- **Workflow**: feature branch -> pull request -> review -> green CI -> merge to `main`.

## Security rules

- Secrets live in `.env` (git-ignored). Only `.env.example` files with placeholders are committed.
- `JWT_SECRET`, database passwords and payment secrets never go into a mobile or web app.
- Passwords are hashed with bcrypt; blocked users cannot sign in.
- Live location is shared only between the driver and provider of an active booking.

## Docs

- [Architecture summary](docs/architecture.md)
- [Decision log](docs/decisions.md)
- [Data ownership](docs/data-ownership.md)
- [Request and bid status transitions](docs/status-transitions.md)
- [Driver app and shared API guide](docs/driver-app-and-shared-api.md)
- [Railway deployment](docs/deploy-railway.md)
- [Milestones](docs/milestones.md)
