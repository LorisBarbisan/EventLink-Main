-- Billing interval on an FMS subscription. Additive only: safe to run before the
-- code deploys, and repeated in server/api/utils/ensure-additive-schema.ts.
--
-- The FMS now sells each tier monthly or yearly, so a subscription records how
-- it is billed as well as which tier it is. Existing rows are monthly, which is
-- what every subscription taken before this change actually is.
--
-- Numbered 0056 to leave 0055 for main's show_calendar migration, which this
-- branch has not merged yet.

ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS interval text NOT NULL DEFAULT 'month';
