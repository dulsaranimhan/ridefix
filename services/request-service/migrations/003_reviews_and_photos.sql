-- A driver's rating of the provider who did their request. One review per request.
CREATE TABLE IF NOT EXISTS request_reviews (
    request_id UUID PRIMARY KEY REFERENCES requests(id) ON DELETE CASCADE,
    driver_id UUID NOT NULL,
    provider_id UUID NOT NULL,
    rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment VARCHAR(500),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_request_reviews_provider ON request_reviews (provider_id);

-- Photos the driver adds to a request (the problem, the vehicle). Kept in the database for the MVP;
-- move to object storage before real traffic.
CREATE TABLE IF NOT EXISTS request_photos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id UUID NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
    content_type VARCHAR(50) NOT NULL,
    data BYTEA NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_request_photos_request ON request_photos (request_id, created_at);
