-- Garage / service provider details (SP-28). provider_id is the auth-service user ID, not a foreign key.
-- New profiles wait for an admin to approve them.
CREATE TABLE IF NOT EXISTS provider_profiles (
    provider_id UUID PRIMARY KEY,
    business_name VARCHAR(120) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    address TEXT,
    services TEXT[] NOT NULL,
    approval_status VARCHAR(20) NOT NULL DEFAULT 'pending',
    approved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT provider_profiles_approval_check
        CHECK (approval_status IN ('pending', 'approved', 'rejected')),
    CONSTRAINT provider_profiles_services_check
        CHECK (
            cardinality(services) > 0
            AND services <@ ARRAY[
                'Roadside Assistance',
                'Book a Garage',
                'Towing Service',
                'Battery Service'
            ]::TEXT[]
        )
);

CREATE INDEX IF NOT EXISTS provider_profiles_approval_idx ON provider_profiles (approval_status);
