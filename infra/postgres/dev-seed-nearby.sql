-- Demo data for the nearby search (Sprint 2, Step 3). Local development only.
-- Run after tracking-service and matching-service have started once (so their tables exist):
--   docker compose exec -T postgres psql -U ridefix -d ridefix_db < infra/postgres/dev-seed-nearby.sql
-- Then search around Colombo 03 (6.9010, 79.8545):
--   curl "http://localhost:8000/matching/nearby?lat=6.9010&lng=79.8545&radiusKm=5"
-- Expected: Borella (online, ~3 km) and Fort (online, ~3.9 km); not Kollupitiya (offline),
-- not Kandy (too far). With radiusKm=10, Dehiwala (~5.7 km) appears too.

INSERT INTO provider_availability (provider_id, is_available) VALUES
  ('aaaaaaaa-0000-4000-8000-000000000001', TRUE),   -- Borella
  ('aaaaaaaa-0000-4000-8000-000000000002', TRUE),   -- Fort
  ('aaaaaaaa-0000-4000-8000-000000000003', FALSE),  -- Kollupitiya, offline
  ('aaaaaaaa-0000-4000-8000-000000000004', TRUE),   -- Dehiwala
  ('aaaaaaaa-0000-4000-8000-000000000005', TRUE)    -- Kandy, far away
ON CONFLICT (provider_id) DO UPDATE SET is_available = EXCLUDED.is_available, updated_at = NOW();

-- ST_MakePoint takes (longitude, latitude).
INSERT INTO provider_locations (provider_id, location, updated_at) VALUES
  ('aaaaaaaa-0000-4000-8000-000000000001', ST_SetSRID(ST_MakePoint(79.8775, 6.9147), 4326)::geography, NOW()),
  ('aaaaaaaa-0000-4000-8000-000000000002', ST_SetSRID(ST_MakePoint(79.8428, 6.9344), 4326)::geography, NOW()),
  ('aaaaaaaa-0000-4000-8000-000000000003', ST_SetSRID(ST_MakePoint(79.8500, 6.9100), 4326)::geography, NOW()),
  ('aaaaaaaa-0000-4000-8000-000000000004', ST_SetSRID(ST_MakePoint(79.8659, 6.8511), 4326)::geography, NOW()),
  ('aaaaaaaa-0000-4000-8000-000000000005', ST_SetSRID(ST_MakePoint(80.6337, 7.2906), 4326)::geography, NOW())
ON CONFLICT (provider_id) DO UPDATE SET location = EXCLUDED.location, updated_at = NOW();
