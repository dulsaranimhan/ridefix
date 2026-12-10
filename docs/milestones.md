# Milestones

| #   | Milestone                                                                      | Status |
| --- | ------------------------------------------------------------------------------ | ------ |
| 1   | Inspect folder and architecture PDF; list conflicts and gaps                   | Done   |
| 2   | pnpm/Turborepo monorepo, shared TypeScript config, env examples, docs          | Done   |
| 3   | Three client apps and service shells with health endpoints                     | Done   |
| 4   | Docker Compose: Kong + PostgreSQL/PostGIS; Redis and RabbitMQ optional profile | Done   |
| 5   | API contracts, event formats, database ownership, status transitions           | Done   |
| 6   | Driver request -> provider bids -> driver accepts -> work complete; cash only  | Done   |
| 7   | Own auth-service and sign-in in all three apps (replaces Supabase)             | Done   |
| 8   | Live tracking (Socket.IO + PostGIS) and nearby provider matching               | Done   |
| 9   | Admin dashboard, user management and provider approval                         | Done   |
| 10  | CI (GitHub Actions) and CD (Railway)                                           | Done   |
| 11  | Online payment, push notifications, Kong JWT plugin                            | Next   |

## Milestone 2 notes

- `node-linker=hoisted` in `.npmrc`: React Native's Metro bundler works more reliably with a flat
  `node_modules` in a pnpm monorepo.
- TypeScript 5.9 is pinned (not 7.x) because React Native and Vite tooling still expect the 5.x
  compiler API.
- Shared tsconfig presets live in `packages/tsconfig`.

## Milestone 3 notes

- Mobile apps use **Expo (SDK 58)** so you can run them on your phone with Expo Go, no Xcode or
  Android Studio needed at first. They extend `expo/tsconfig.base` and use TypeScript 6 as Expo expects.
- Shared colours live in `packages/ui-tokens`; services share `packages/service-kit`.

## Milestone 4 notes

- `compose.yaml` is at the repo root so `docker compose up --build` works from the top folder.
- One PostgreSQL 17 + PostGIS database (`ridefix_db`); each service creates and migrates only its
  own tables (decision D22).
- Kong (DB-less) routes `/auth`, `/requests`, `/matching`, `/bids`, `/tracking`, `/payments`,
  `/notifications`, plus `GET /health/<service>`. Plugins: rate limiting, correlation ID
  (`X-Request-ID`), JSON access log, CORS for Admin Web.
- Redis and RabbitMQ start only with `--profile optional`; no service needs them yet.

## Milestones 5-6 notes

- OpenAPI contracts are in `contracts/`. Main flow: the driver creates a request, nearby providers
  bid, the driver accepts one, and the provider moves the job through On the way, In progress and
  Completed. Payment is cash.

## Milestone 7 notes

- `auth-service` replaced Supabase Auth (decision D21). Driver, Provider and Admin apps sign in with
  email and password; services read the user from the verified JWT.
- Kong's own `jwt` plugin and `AUTH_TRANSITION=false` are the last auth steps (milestone 11).

## Milestone 8 notes

- Providers share GPS through the Tracking Service (Socket.IO); the last location is stored with
  PostGIS. Drivers follow the provider on a Leaflet map with OpenStreetMap tiles.
- Matching finds online providers near a request with PostGIS and routes with OSRM. The public OSM
  and OSRM servers are for development and demos only.

## Milestones 9-10 notes

- Admin web: live requests and bids, status breakdown, CSV export, provider summary, users
  (block / unblock) and provider approval.
- CI runs format check, typecheck, tests and build on every pull request; Railway redeploys `main`
  after CI passes (see `docs/deploy-railway.md`).
