-- Add acceptance token to quotes for secure public acceptance endpoint
ALTER TABLE quotes ADD COLUMN IF NOT EXISTS acceptance_token text;
