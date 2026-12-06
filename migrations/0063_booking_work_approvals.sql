-- Epic 1 PR 2: booking_work_approvals
-- Absence = pending. Stored enum is approved | queried only.
-- Unique constraint (not just index) on (booking_id, block) so upserts are safe.

CREATE TABLE IF NOT EXISTS booking_work_approvals (
  id serial PRIMARY KEY,
  booking_id integer NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  block text NOT NULL,
  status text NOT NULL,
  approved_value integer,
  queried_at timestamptz,
  queried_note text,
  approved_at timestamptz,
  approved_by_user_id integer REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT booking_work_approvals_booking_block_uniq UNIQUE (booking_id, block),
  CONSTRAINT booking_work_approvals_block_check CHECK (block IN ('hours', 'expenses', 'mileage')),
  CONSTRAINT booking_work_approvals_status_check CHECK (status IN ('approved', 'queried'))
);

CREATE INDEX IF NOT EXISTS booking_work_approvals_booking_idx
  ON booking_work_approvals (booking_id);
