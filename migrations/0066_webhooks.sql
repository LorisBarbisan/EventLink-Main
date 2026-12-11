-- Migration 0066: Webhooks — outbound event delivery for API integrations
-- Run on Neon BEFORE deploying the code that depends on this table.

CREATE TABLE IF NOT EXISTS webhooks (
  id            serial PRIMARY KEY,
  company_id    integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  url           text NOT NULL,
  events        text[] NOT NULL DEFAULT '{}',
  secret        text NOT NULL,          -- HMAC signing key; stored server-side, shown once at creation
  is_active     boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_fired_at timestamptz,
  last_error    text
);

CREATE INDEX IF NOT EXISTS webhooks_company_idx
  ON webhooks (company_id);

CREATE INDEX IF NOT EXISTS webhooks_active_idx
  ON webhooks (company_id, is_active)
  WHERE is_active = true;
