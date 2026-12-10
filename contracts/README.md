# RideFix contracts

This directory documents what currently crosses RideFix service boundaries. Contracts describe public
behavior only; they do not expose another service's tables.

## Current contracts

| Contract                        | Coverage                                                 |
| ------------------------------- | -------------------------------------------------------- |
| `request-service.openapi.yaml`  | Create, list, read, accept, progress and cancel requests |
| `bidding-service.openapi.yaml`  | Submit, list, accept, reject and withdraw bids           |
| `matching-service.openapi.yaml` | OSRM route lookup and provider availability              |
| `payment-service.openapi.yaml`  | Sandbox checkout and signed payment notification checks  |

Every route that changes data needs a RideFix JWT from `auth-service` (`POST /auth/login`), sent as
`Authorization: Bearer <token>`. All services also expose `GET /health`.

Routes added after these contracts (see each service's `src/app.ts`):

| Service  | Routes                                                                                                                                                                                                                  |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Auth     | `POST /auth/register`, `POST /auth/login`, `GET/PATCH /auth/me`, `POST /auth/me/password`, `GET /auth/admin/users`, `PATCH /auth/admin/users/{id}/status`                                                               |
| Request  | `GET /requests/open`, `GET /requests/assigned`, `GET /requests/admin`, `GET/POST /requests/{id}/review`, `GET /requests/{id}/photos`, `GET /requests/providers/{id}/rating`                                             |
| Matching | `GET /matching/nearby`, `GET/POST /matching/requests/{id}/matches`, `GET/PUT /matching/providers/{id}/profile`, `GET /matching/admin/providers`, `PATCH /matching/admin/providers/{id}/approval`, `GET /matching/stats` |
| Tracking | `GET /tracking/providers/{id}/location`, Socket.IO live location events                                                                                                                                                 |

## Events

See [events.md](events.md). The architecture accepts direct HTTP for the main flow and optional
RabbitMQ for selected events, but event payloads, delivery guarantees, and versioning are not yet
specified. The catalog records known event intents without pretending they are ready-to-publish
schemas.

## Related architecture decisions

- [Data ownership](../docs/data-ownership.md) records accepted service boundaries and unresolved
  ownership proposals without defining database schemas.
- [Request status transitions](../docs/status-transitions.md) documents the implemented transition
  helper and distinguishes it from unimplemented workflow actions.
