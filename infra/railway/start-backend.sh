#!/bin/sh
# Starts the seven RideFix services side by side in one container.
# Every service reads its own port variable (REQUEST_SERVICE_PORT …) and defaults to
# 4001-4007, so they do not clash. They share one database (DATABASE_URL).
set -eu

: "${DATABASE_URL:?Set DATABASE_URL to the PostGIS connection string}"
: "${JWT_SECRET:?Set JWT_SECRET (the same value the auth service signs tokens with)}"

# Services call each other inside this container.
export REQUEST_SERVICE_URL=http://localhost:4001
export MATCHING_SERVICE_URL=http://localhost:4002
export BIDDING_SERVICE_URL=http://localhost:4003
export TRACKING_SERVICE_URL=http://localhost:4004
export PAYMENT_SERVICE_URL=http://localhost:4005
export NOTIFICATION_SERVICE_URL=http://localhost:4006
export AUTH_SERVICE_URL=http://localhost:4007

# Each service has its own database URL variable; here they all point at the one database.
for name in AUTH REQUEST MATCHING BIDDING TRACKING PAYMENT NOTIFICATION; do
  export "${name}_DB_URL=$DATABASE_URL"
done
export OSRM_BASE_URL="${OSRM_BASE_URL:-https://router.project-osrm.org}"
export BID_EXPIRY_MINUTES="${BID_EXPIRY_MINUTES:-15}"
export PUSH_PROVIDER="${PUSH_PROVIDER:-mock}"

pids=""
for service in auth-service request-service matching-service bidding-service \
               tracking-service payment-service notification-service; do
  echo "starting $service"
  (cd "/app/$service" && exec node dist/index.js) &
  pids="$pids $!"
done

stop_all() { kill $pids 2>/dev/null || true; }
trap 'stop_all; exit 0' TERM INT

# If any one service stops, stop them all so the platform restarts the container.
while :; do
  for pid in $pids; do
    if ! kill -0 "$pid" 2>/dev/null; then
      echo "a service stopped unexpectedly; restarting the container" >&2
      stop_all
      exit 1
    fi
  done
  sleep 5
done
