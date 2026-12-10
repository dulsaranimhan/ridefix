-- Location columns use PostGIS (geography). Locally the Postgres init script already enables it;
-- hosted databases such as Railway's start without it, so enable it here too (safe to run twice).
CREATE EXTENSION IF NOT EXISTS postgis;
