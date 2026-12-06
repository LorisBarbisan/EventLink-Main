-- Migration 0061: API foundation — machine auth, freelancer grants, external refs
-- Run on Neon BEFORE deploying the code that depends on these tables.

-- ── API keys ─────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS api_keys (
  id            serial PRIMARY KEY,
  company_id    integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name          text NOT NULL,
  secret_hash   text NOT NULL,
  scopes        text[] NOT NULL DEFAULT '{}',
  key_version   integer NOT NULL DEFAULT 0,
  created_by    integer REFERENCES users(id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_used_at  timestamptz,
  revoked_at    timestamptz
);

CREATE INDEX IF NOT EXISTS api_keys_company_idx
  ON api_keys (company_id);

CREATE INDEX IF NOT EXISTS api_keys_active_idx
  ON api_keys (company_id, revoked_at)
  WHERE revoked_at IS NULL;

-- ── API tokens (short-lived, 30 min) ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS api_tokens (
  id          serial PRIMARY KEY,
  api_key_id  integer NOT NULL REFERENCES api_keys(id) ON DELETE CASCADE,
  token_hash  text NOT NULL UNIQUE,
  key_version integer NOT NULL,
  expires_at  timestamptz NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS api_tokens_hash_idx
  ON api_tokens (token_hash);

CREATE INDEX IF NOT EXISTS api_tokens_expiry_idx
  ON api_tokens (expires_at);

-- ── Freelancer grants ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS freelancer_grants (
  id            serial PRIMARY KEY,
  freelancer_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company_id    integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scopes        text[] NOT NULL DEFAULT '{}',
  granted_at    timestamptz NOT NULL DEFAULT now(),
  revoked_at    timestamptz,
  UNIQUE (freelancer_id, company_id)
);

CREATE INDEX IF NOT EXISTS freelancer_grants_freelancer_idx
  ON freelancer_grants (freelancer_id);

CREATE INDEX IF NOT EXISTS freelancer_grants_company_idx
  ON freelancer_grants (company_id);

CREATE INDEX IF NOT EXISTS freelancer_grants_active_idx
  ON freelancer_grants (freelancer_id, company_id)
  WHERE revoked_at IS NULL;

-- ── External references ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS external_refs (
  id            serial PRIMARY KEY,
  company_id    integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  system        text NOT NULL,
  entity_type   text NOT NULL,
  remote_id     text NOT NULL,
  eventlink_id  integer NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, system, entity_type, remote_id)
);

CREATE INDEX IF NOT EXISTS external_refs_company_idx
  ON external_refs (company_id, system, entity_type);

-- ── saved_freelancers: soft delete + updated_at (PR 5 of this epic) ──────────
-- Adding updated_at and removed_at so a connector can detect crew changes.
-- Making the unique constraint real (it was previously just a named index).
ALTER TABLE saved_freelancers
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS removed_at timestamptz;

-- Drop the old non-unique "unique" index if it exists, then create a real constraint.
-- We use IF NOT EXISTS on the constraint to be safe on re-runs.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE indexname = 'saved_freelancers_unique_pair_idx'
  ) THEN
    DROP INDEX saved_freelancers_unique_pair_idx;
  END IF;
END $$;

ALTER TABLE saved_freelancers
  DROP CONSTRAINT IF EXISTS saved_freelancers_pair_unique;

ALTER TABLE saved_freelancers
  ADD CONSTRAINT saved_freelancers_pair_unique
    UNIQUE (recruiter_id, freelancer_id);

-- ── freelancer_documents: add timestamps ─────────────────────────────────────
ALTER TABLE freelancer_documents
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
