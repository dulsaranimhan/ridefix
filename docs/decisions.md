# Decision log

D1 to D16 come from the architecture PDF (section 6) and are **accepted**. New decisions are added
below with a status. A proposed decision is not used in code until it is accepted.

| #   | Decision                 | Choice                                                             | Status                   |
| --- | ------------------------ | ------------------------------------------------------------------ | ------------------------ |
| D1  | Architecture style       | Microservices, one per business area                               | Accepted                 |
| D2  | Login and accounts       | Supabase Auth for Sprint 1 MVP                                     | Superseded by D21        |
| D3  | Who checks the token     | auth-service issues JWTs; every service verifies them              | Done (see D21)           |
| D4  | API gateway              | Kong Gateway with a configuration file                             | Accepted                 |
| D5  | Backend language         | Node.js + Express + TypeScript                                     | Accepted                 |
| D6  | Databases                | PostgreSQL per service, PostGIS for Matching                       | Changed by D22           |
| D7  | Maps and routes          | OpenStreetMap data/tiles, OSRM routing                             | User selected; dev setup |
| D8  | Live tracking            | Socket.IO                                                          | Accepted                 |
| D9  | Online payments          | ePay hosted checkout and signed notifications                      | Changed by D23           |
| D10 | Push notifications       | Firebase Cloud Messaging                                           | Accepted                 |
| D11 | Service-to-service calls | Direct HTTP for main flow; events for accept bid, payment, push    | Accepted                 |
| D12 | Cache and broker         | Redis and RabbitMQ optional                                        | Accepted                 |
| D13 | Mobile apps              | React Native + TypeScript                                          | Accepted                 |
| D14 | Admin dashboard          | React + TypeScript                                                 | Accepted                 |
| D15 | Packaging                | Docker Compose (no Kubernetes)                                     | Accepted                 |
| D16 | Testing                  | Jest + Supertest, mocks for ePay, FCM and OSRM                     | Accepted (update)        |
| D17 | Monorepo tooling         | pnpm workspaces + Turborepo                                        | Accepted (master prompt) |
| D18 | Role claim location      | Role stored in Supabase `app_metadata`, not `user_metadata`        | Superseded by D2         |
| D19 | Kong JWT verification    | Services verify RideFix JWTs; Kong jwt plugin later                | Partly done              |
| D20 | Data owners for gaps     | See [data-ownership.md](data-ownership.md)                         | Accepted                 |
| D21 | Auth                     | Own `auth-service` (bcrypt + JWT) replaces Supabase Auth           | Accepted (mentor)        |
| D22 | Database hosting         | One shared PostgreSQL + PostGIS database, tables owned per service | Accepted (mentor)        |
| D23 | Payments in the MVP      | Cash on completion; online card payment in a later sprint          | Accepted (mentor)        |
| D24 | CI/CD                    | GitHub Actions CI on every PR; Railway auto-deploys `main`         | Accepted                 |

## Notes

**D21.** After mentor feedback (October 2026) Supabase was removed. `auth-service` stores users with
bcrypt password hashes and signs HS256 JWTs (issuer `ridefix`). `packages/service-kit` verifies the
token in every service and gives handlers the user ID and role. `AUTH_TRANSITION=true` lets old app
builds call Request and Bidding without a token during the move; set it to `false` once every app
signs in.

**D22.** One database keeps local setup and hosting simple. The D6 rule still holds for code: a
service reads and writes only its own tables and gets other data over HTTP.

**D23.** PayHere and then ePay were planned for online payment. For the MVP the driver pays the
provider in cash; the Payment Service keeps the sandbox checkout and signed-notification checks for
the later online payment work.

**D7.** Google Maps was replaced by OpenStreetMap tiles, Nominatim (addresses) and OSRM (routes).
The public OSM and OSRM servers are for development and demos only.
