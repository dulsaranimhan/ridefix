# RideFix

RideFix connects drivers who need roadside help or garage services with nearby providers.
Drivers create requests, compare bids, accept one, and track providers live. The intended payment
flow uses ePay checkout, though payment and booking persistence are not yet complete.
Providers receive requests, send bids, manage jobs and share their location. Admins manage users,
providers, bookings, payments and disputes.

Architecture reference: **RideFix_Architecture_Design.pdf**. Short summary:
[docs/architecture.md](docs/architecture.md).

## Status

| Milestone | What                                                  | Status      |
| --------- | ----------------------------------------------------- | ----------- |
| 1         | Inspect architecture PDF, list gaps                   | Done        |
| 2         | Monorepo, shared TypeScript config, env example, docs | Done        |
| 3         | App shells + six service shells with health endpoints | Done        |
| 4         | Docker Compose, Kong, and service databases           | Done        |
| 5         | API contracts, event formats, ownership, transitions  | In progress |
| 6-10      | See [docs/milestones.md](docs/milestones.md)          | See roadmap |

## Repository layout

```
apps/        Driver Mobile, Provider Mobile (React Native + TS), Admin Web (React + TS)
services/    request, matching, bidding, tracking, payment, notification (Node.js + TS)
packages/    shared code; packages/tsconfig holds the shared TypeScript presets
contracts/   API contracts (OpenAPI) and event formats
infra/       Docker Compose, Kong config, PostgreSQL/PostGIS init scripts
docs/        architecture summary, decision log, open questions, milestones
```

## Tech stack

- **Clients:** React Native + TypeScript (driver, provider), React + TypeScript (admin)
- **Auth:** RideFix `auth-service` (email + password, bcrypt, HS256 JWT); Supabase was removed in Sprint 2
- **Gateway:** Kong Gateway (configuration only)
- **Services:** seven Node.js + TypeScript services sharing one PostgreSQL database (`ridefix_db`,
  with PostGIS); each service owns its own tables and never queries another service's tables
- **Integrations:** OpenStreetMap tiles, OSRM routing, ePay (sandbox), Firebase Cloud Messaging
- **Optional:** Redis, RabbitMQ (only when needed)
- **Tooling:** pnpm workspaces, Turborepo, TypeScript 5.9, Prettier, Jest + Supertest

## Getting started

Prerequisites: Node.js 22 (`nvm use`), pnpm 10 (`corepack enable`), Docker Desktop (from milestone 4).

```bash
git clone https://github.com/dulsaranimhan/ridefix.git
cd ridefix
corepack enable
pnpm install
cp .env.example .env      # then fill in your own test/sandbox keys
pnpm typecheck            # runs in every workspace through Turborepo
```

### Run the backend with Docker

```bash
cp .env.example .env                 # set POSTGRES_PASSWORD and SERVICE_DB_PASSWORD
docker compose up --build            # Kong on http://localhost:8000
curl http://localhost:8000/health/request
docker compose --profile optional up --build   # also Redis + RabbitMQ
docker compose down                  # stop (add -v to wipe the databases)
```

### Run the apps

```bash
pnpm --filter admin-web dev          # http://localhost:5173
pnpm --filter driver-mobile dev      # scan the QR code with Expo Go
pnpm --filter provider-mobile dev
```

### Accounts and sign-in

All three apps sign in through `auth-service` via Kong (`POST /auth/register`, `POST /auth/login`,
`GET /auth/me`) and send `Authorization: Bearer <token>` on every API call. Every service checks the
token with `JWT_SECRET` and takes the user's ID and role from it, never from the request body.

- Set `JWT_SECRET` in the root `.env` (at least 32 characters: `openssl rand -hex 32`).
- Drivers register in the Driver app and providers in the Provider app.
- Create the first admin once the stack is running:
  `docker compose exec -e ADMIN_EMAIL=you@example.com -e ADMIN_PASSWORD='a-long-password' auth-service node dist/seed-admin.js`
- Admin Web (`/requests/admin`, `/bids/admin`, `/auth/users`) needs an admin token. The
  **Drivers & Providers** page lists accounts and can block or unblock them; blocked users cannot sign
  in. A token already issued stays valid until it expires (24 h), so a block fully applies after that.

The dashboard refreshes every five seconds and shows driver names from `auth-service`.

Useful root scripts: `pnpm build`, `pnpm dev`, `pnpm test`, `pnpm lint`, `pnpm format`.
Run one workspace with a filter, for example `pnpm --filter request-service dev` (from milestone 3).

## Security rules (short version)

- Every service route checks the login token's role (`requireRole`) and ownership.
- Never trust a user ID or role sent in a request body.
- Secrets live in `.env` (git-ignored). Only `.env.example` with placeholders is committed.
- No payment-provider secrets or FCM credentials in mobile/web apps.
- An ePay redirect alone does not confirm a payment; only a verified server notification can.
- Live location is shared only between the driver and provider of an active booking.

## Docs

- [Architecture summary](docs/architecture.md)
- [Driver app and shared API guide](docs/driver-app-and-shared-api.md)
- [Decision log](docs/decisions.md)
- [Open questions and data-ownership gaps](docs/open-questions.md)
- [Milestones](docs/milestones.md)
