-- Which providers were near a request when it was created (Sprint 2, Step 4).
-- The Provider app's job list shows a provider only the requests matched to them.
CREATE TABLE IF NOT EXISTS request_matches (
    request_id UUID NOT NULL,
    provider_id UUID NOT NULL,
    distance_km DOUBLE PRECISION NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (request_id, provider_id)
);

-- "Which requests were matched to me?" (the provider job list) reads by provider.
CREATE INDEX IF NOT EXISTS request_matches_provider_idx ON request_matches (provider_id);
