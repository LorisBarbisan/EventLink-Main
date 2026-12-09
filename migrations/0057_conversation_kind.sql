-- Support threads. Additive only: safe to run before the code deploys, and
-- repeated in server/api/utils/ensure-additive-schema.ts.
--
-- null = an ordinary conversation; 'support' = an admin's replies to a user's
-- feedback or contact message, kept apart from broadcasts so the admin
-- dashboard's Messages tab shows only support conversations.

ALTER TABLE conversations ADD COLUMN IF NOT EXISTS kind text;
