-- Backfill users.subscription_tier from the subscriptions table.
-- Sets 'pro' for any employer with an active or trialing subscription,
-- and 'free' for anyone still showing NULL or a stale value.
UPDATE users
SET subscription_tier = 'pro'
WHERE id IN (
  SELECT employer_id
  FROM subscriptions
  WHERE status IN ('active', 'trialing')
);

UPDATE users
SET subscription_tier = 'free'
WHERE id IN (
  SELECT employer_id
  FROM subscriptions
  WHERE status IN ('canceled', 'incomplete')
)
AND (subscription_tier IS NULL OR subscription_tier NOT IN ('pro'));
