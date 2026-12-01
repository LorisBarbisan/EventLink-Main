-- Show the availability calendar by default for new freelancers.
-- Public and accept-direct-offers already default true; this brings the
-- calendar toggle in line. Only affects rows inserted from now on — existing
-- freelancers keep whatever they chose.
ALTER TABLE freelancer_profiles ALTER COLUMN show_calendar_publicly SET DEFAULT true;
