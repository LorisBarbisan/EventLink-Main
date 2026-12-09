-- Mark conversations created by admin feedback replies, so the admin Messages tab can filter to them only
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS is_support_conversation boolean NOT NULL DEFAULT false;

