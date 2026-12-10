# RideFix architecture (summary)

The full reference is **RideFix_Architecture_Design.pdf** (C4 diagrams, use cases, user flow,
decision log). This page is a short summary for working in the code. If this page and the PDF
disagree, the PDF wins unless a newer decision is recorded in [decisions.md](decisions.md).

## Building blocks

| Part                 | Technology                                | Folder                          |
| -------------------- | ----------------------------------------- | ------------------------------- |
| Driver Mobile App    | Expo + React Native + TypeScript          | `apps/driver-mobile`            |
| Provider Mobile App  | Expo + React Native + TypeScript          | `apps/provider-mobile`          |
| Admin Web Dashboard  | React + Vite + TypeScript                 | `apps/admin-web`                |
| API Gateway          | Kong Gateway (DB-less, declarative)       | `infra/kong`                    |
| Auth Service         | Node.js + Express + TS, bcrypt + JWT      | `services/auth-service`         |
| Request Service      | Node.js + Express + TS                    | `services/request-service`      |
| Matching Service     | Node.js + Express + TS + PostGIS + OSRM   | `services/matching-service`     |
| Bidding Service      | Node.js + Express + TS                    | `services/bidding-service`      |
| Tracking Service     | Node.js + Socket.IO + PostGIS             | `services/tracking-service`     |
| Payment Service      | Node.js + Express + TS (sandbox checkout) | `services/payment-service`      |
| Notification Service | Node.js + Express + TS (shell)            | `services/notification-service` |
| Database             | PostgreSQL 17 + PostGIS 3.5               | `infra/postgres`                |

There are **seven** backend services. The seventh, `auth-service`, replaced Supabase Auth after
mentor feedback (see D21 in [decisions.md](decisions.md)).

## Rules every service follows

1. Layers: route handler -> logic -> data access -> its own tables.
2. Each service owns its tables. All services share one PostgreSQL database (`ridefix_db`) to keep
   hosting simple, but no service reads or writes another service's tables. Data from another
   service is fetched over HTTP.
3. `auth-service` signs JWTs; `packages/service-kit` verifies them in every service. Services read
   the user ID and role from the verified token and check role and record ownership. They never
   trust `userId` or `role` from a request body.
4. The main flow uses direct HTTP (Request -> Matching, Bidding -> Request). Live location uses
   Socket.IO through the Tracking Service.
5. Secrets come from environment variables. Only `.env.example` files with placeholders are
   committed.

## Main flow

1. The driver signs in and creates a request (location, service type, problem).
2. Request Service saves it and asks Matching Service for nearby online providers (PostGIS).
3. Matched providers see the request and send bids (price, ETA).
4. The driver accepts one bid; the other bids are rejected and the request is booked.
5. The provider shares GPS through Tracking Service; the driver follows them on the map.
6. The provider moves the job to On the way, In progress, Completed; the driver pays cash and
   leaves a review.

## Request status (owned by the Request Service)

```
Created ──> Matching ──> Open for bids ──> Awaiting payment ──> Booked ──> On the way ──> In progress ──> Completed ──> Disputed
   │            │              │                  │                │
   └> Cancelled └> Expired     ├> Expired         └> Cancelled     └> Cancelled
                               └> Cancelled
```

Final states: Cancelled, Expired, Disputed (Completed can move only to Disputed).
For the MVP, accepting a bid books the request directly and the driver pays the provider in cash.
Online card payment through the Payment Service is planned for a later sprint.

## Bid status (owned by the Bidding Service)

Submitted -> Accepted | Rejected | Expired | Withdrawn. When one bid is accepted, every other bid on
that request becomes Rejected.

## Payment status (owned by the Payment Service)

Pending -> Paid | Failed; Paid -> Refunded.

API contracts are in [`contracts/`](../contracts) and table ownership is in
[data-ownership.md](data-ownership.md).
