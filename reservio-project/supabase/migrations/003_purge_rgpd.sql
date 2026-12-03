-- ============================================================================
-- R7: runs the GDPR purge automatically, every night at 03:00 UTC.
-- Run after 002, in the Supabase SQL editor. Re-runnable: a job with the same name is replaced.
-- WARNING: anonymisation is permanent. To see who would be purged first:
--   SELECT id, email FROM clients.utilisateurs
--    WHERE coalesce(dernier_sejour_le, cree_le) < now() - interval '3 years';
-- ============================================================================
CREATE EXTENSION IF NOT EXISTS pg_cron;

SELECT cron.schedule(
  'reservio-purge-rgpd',
  '0 3 * * *',
  $$SELECT clients.purger_clients_inactifs()$$
);

-- Check:  SELECT jobname, schedule, active FROM cron.job;
-- Stop:   SELECT cron.unschedule('reservio-purge-rgpd');
