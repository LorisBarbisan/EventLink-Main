-- Migration 0062 — billable_to_client on mileage_trips
-- Idempotent: safe to run more than once.
-- Run on Neon BEFORE deploying the code that reads this column.

ALTER TABLE mileage_trips ADD COLUMN IF NOT EXISTS billable_to_client boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS mileage_trips_billable_idx ON mileage_trips (freelancer_id, billable_to_client);
