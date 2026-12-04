-- New freelancer profiles must be public by default so the freelancer can be
-- found and their profile viewed. The column default drifted to false, which
-- made every new freelancer employer-only — their profile 404'd for everyone
-- but the owner while still showing in Find Crew. Restore the default, and
-- make the currently-affected (never-chosen) profiles public again.
ALTER TABLE freelancer_profiles ALTER COLUMN profile_is_public SET DEFAULT true;
UPDATE freelancer_profiles SET profile_is_public = true WHERE profile_is_public = false;
