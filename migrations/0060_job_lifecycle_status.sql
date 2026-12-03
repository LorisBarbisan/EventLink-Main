-- Replace the 4-value job status enum with 7 lifecycle statuses
-- and add is_published to decouple visibility from lifecycle stage.

ALTER TABLE jobs ADD COLUMN IF NOT EXISTS is_published boolean NOT NULL DEFAULT false;

-- Backfill: previously "active" = publicly posted
UPDATE jobs SET is_published = true WHERE status = 'active';

-- Map old status values to new lifecycle values
UPDATE jobs SET status = 'enquiry_quote' WHERE status IN ('active', 'private', 'paused');
UPDATE jobs SET status = 'cancelled'     WHERE status = 'closed';
