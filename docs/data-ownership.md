# RideFix data ownership

Every service owns its tables and is the only service allowed to read or write them. All services
share one PostgreSQL + PostGIS database (`ridefix_db`); each service applies its own migrations from
its `migrations/` folder on start. Data owned by another service is fetched over HTTP.

| Service              | Tables (migrations)                                                       | What it owns                                                    |
| -------------------- | ------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Auth Service         | `users` (001, 002)                                                        | Accounts, roles, password hashes, phone, active / blocked state |
| Request Service      | `requests`, `request_reviews`, `request_photos` (001-003)                 | Requests, status lifecycle, assigned provider, reviews, photos  |
| Matching Service     | `provider_availability`, `request_matches`, `provider_profiles` (001-003) | Provider online state, profiles and approval, request matches   |
| Bidding Service      | `bids` (001)                                                              | Bids, bid status and expiry                                     |
| Tracking Service     | `provider_locations` (000-001, PostGIS)                                   | Last known provider location                                    |
| Payment Service      | none yet                                                                  | Checkout and notification checks; no payment records yet        |
| Notification Service | none yet                                                                  | Planned: device tokens and notification rules                   |

## Decisions on the earlier gaps

| Entity                                    | Owner                                                | Status                       |
| ----------------------------------------- | ---------------------------------------------------- | ---------------------------- |
| Provider profiles, availability, approval | Matching Service                                     | Done                         |
| Reviews and request photos                | Request Service                                      | Done                         |
| Block / unblock users                     | Auth Service (admin-only endpoints)                  | Done                         |
| Identity and role claims                  | Auth Service JWT, verified by `service-kit`          | Done                         |
| Driver vehicles                           | Request Service (vehicle text stored on the request) | Vehicle list planned         |
| Disputes                                  | Request Service (`Disputed` status)                  | Dispute details planned      |
| Payment records and receipts              | Payment Service                                      | Planned with online payments |

A service may keep a read-only copy of another service's data only after a specific sync contract
is agreed. It must not query or write another service's tables directly.
