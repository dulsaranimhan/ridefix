# App setup and shared API guide

The Driver app, Provider app and Admin web all call the same services through Kong. This guide
covers running the apps against a local backend and the calls each app makes.

## Run the backend on the host computer

```bash
cp .env.example .env   # first time only; set JWT_SECRET, passwords and seed accounts
docker compose up --build
curl http://localhost:8000/health/request
pnpm --filter auth-service seed:admin
pnpm --filter auth-service seed:demo
```

Each service applies its own migrations when it starts.

## Choose the API base URL

Kong (port 8000) is the only public entry point. Do not call service ports (4001-4007) from another
device; Docker Compose does not publish them.

| Where the app runs                | `EXPO_PUBLIC_API_BASE_URL` / `VITE_API_BASE_URL` |
| --------------------------------- | ------------------------------------------------ |
| Browser on the host computer      | `http://localhost:8000`                          |
| Phone or another computer         | `http://<host LAN IP>:8000`                      |
| Android emulator on the host      | `http://10.0.2.2:8000`                           |
| Any device, with a hosted backend | The hosted Kong HTTPS URL                        |

On a Mac, find the LAN IP with `ipconfig getifaddr en0`. It can change when the network changes.
All devices must be on the same network, and the host firewall must allow port 8000.

## Run a mobile app with Expo Go

1. Set `EXPO_PUBLIC_API_BASE_URL` in `apps/driver-mobile/.env` (or `apps/provider-mobile/.env`).
2. Start Expo with a clean cache so the new value is bundled:

   ```bash
   pnpm --filter driver-mobile dev -- --clear
   ```

3. Scan the QR code with Expo Go. If iOS asks for Local Network access, allow it.
4. Sign in with a seeded account, or register a new one.

If a call fails, the app shows the API URL it tried. `localhost` on a phone means the phone itself.

## Sign-in

All three apps sign in through `POST /auth/login` (email + password) and send the returned token as
`Authorization: Bearer <token>`. Services read the user ID and role from the token, so apps never
send their own `driverId` or `providerId` as proof of identity. Admin web accepts only `admin` users.

## Driver app flow

| Step                    | Call                                                                 |
| ----------------------- | -------------------------------------------------------------------- |
| Send a request          | `POST /requests` (Request Service matches nearby providers)          |
| See offers              | `GET /bids?requestId=<uuid>`                                         |
| Accept an offer         | `POST /bids/{id}/accept`                                             |
| Follow the provider     | Socket.IO on `/tracking` and `GET /tracking/providers/{id}/location` |
| Cancel                  | `POST /requests/{id}/cancel`                                         |
| Review after completion | `POST /requests/{id}/review`                                         |
| History                 | `GET /requests`                                                      |

## Provider app flow

| Step                   | Call                                                               |
| ---------------------- | ------------------------------------------------------------------ |
| Go online              | `PUT /matching/providers/{id}/availability`                        |
| Share location         | Socket.IO location events on `/tracking`                           |
| See nearby jobs        | `GET /matching/nearby`, `GET /requests/open`                       |
| Send or withdraw a bid | `POST /bids`, `POST /bids/{id}/withdraw`                           |
| See won jobs           | `GET /requests/assigned`                                           |
| Update the job status  | `PATCH /requests/{id}/status` (On the way, In progress, Completed) |
| Edit profile           | `GET/PUT /matching/providers/{id}/profile`, `PATCH /auth/me`       |

## Admin web

| Page                | Call                                                                             |
| ------------------- | -------------------------------------------------------------------------------- |
| Dashboard, requests | `GET /requests/admin`, `GET /bids`, `GET /matching/stats`                        |
| Users               | `GET /auth/admin/users`, `PATCH /auth/admin/users/{id}/status`                   |
| Provider approvals  | `GET /matching/admin/providers`, `PATCH /matching/admin/providers/{id}/approval` |

A browser app must be served from an origin in the Kong `cors` list in `infra/kong/kong.yml`
(`http://localhost:5173`, `:8081`, `:8082`, plus `EXTRA_CORS_ORIGINS` on Railway). Native apps are
not affected by CORS.

## Errors

Errors have the shape `{ "error": { "code": "...", "message": "..." } }`. `401` means a missing or
expired token, `403` the wrong role or not the owner, and `409` that the request or bid is no longer
open.

## Known limits

- Payment is cash. Accepting a bid books the request straight away.
- Bids expire after `BID_EXPIRY_MINUTES` (15 by default).
- My Vehicles are saved on the device only.
- There are no push notifications yet; the apps refresh every few seconds.
- If `pnpm` reports "no native binary", use `corepack pnpm`, which runs the version this repo pins.
