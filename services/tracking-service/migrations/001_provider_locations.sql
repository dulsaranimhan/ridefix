-- Last known location of each provider. One row per provider, overwritten on every update.
-- geography(Point, 4326) = longitude/latitude on the real Earth, so distances come out in metres.
CREATE TABLE IF NOT EXISTS provider_locations (
    provider_id UUID PRIMARY KEY,
    request_id UUID,
    location GEOGRAPHY(POINT, 4326) NOT NULL,
    heading REAL,
    speed REAL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Lets "providers within X km" searches (Matching, Step 3) skip far-away rows.
CREATE INDEX IF NOT EXISTS provider_locations_location_idx
    ON provider_locations USING GIST (location);
