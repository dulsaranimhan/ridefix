# apps

Client apps:

- `driver-mobile` - Expo + React Native + TypeScript. Sign in, request help, compare bids, live map,
  request history, reviews, profile.
- `provider-mobile` - Expo + React Native + TypeScript. Sign in, go online, share GPS, nearby jobs,
  bids, active job steps, job history, cash earnings, profile.
- `admin-web` - React + Vite + TypeScript. Live requests and bids, dashboard statistics, providers,
  users (block / unblock) and provider approval.

Apps only hold public values such as the Kong URL and OpenStreetMap tile URL. `JWT_SECRET`, payment
credentials and database passwords must stay on the server.
