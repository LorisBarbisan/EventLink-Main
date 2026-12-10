-- Job numbers: per-employer sequential reference on jobs table
-- and a counter on recruiter_profiles

ALTER TABLE recruiter_profiles
  ADD COLUMN IF NOT EXISTS next_job_number integer NOT NULL DEFAULT 1;

ALTER TABLE jobs
  ADD COLUMN IF NOT EXISTS job_number text,
  ADD COLUMN IF NOT EXISTS external_job_ref text;
