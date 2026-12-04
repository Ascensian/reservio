-- ============================================================================
-- Login with Supabase Auth. Run after 003, in the Supabase SQL editor. Re-runnable.
-- A login (auth.users) belongs to one profile: a client or a partner.
-- ============================================================================

-- clients.utilisateurs already has this column (001).
ALTER TABLE partenaires.comptes ADD COLUMN IF NOT EXISTS auth_user_id UUID UNIQUE;

-- R7: the login also holds the client's email, so the purge must delete it too.
-- Replaces the version in 002 (run this file again if you re-run 002).
-- SECURITY DEFINER: service_role can't write to auth.users. Only service_role and the cron job may call it.
CREATE OR REPLACE FUNCTION clients.purger_clients_inactifs()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE n integer;
BEGIN
  DELETE FROM auth.users
   WHERE id IN (SELECT auth_user_id FROM clients.utilisateurs
                 WHERE coalesce(dernier_sejour_le, cree_le) < now() - interval '3 years');
  UPDATE clients.utilisateurs
     SET email = 'anonyme+' || id || '@purge.invalid',
         nom = 'Client anonymisé',
         telephone = NULL,
         auth_user_id = NULL
   WHERE coalesce(dernier_sejour_le, cree_le) < now() - interval '3 years'
     AND email NOT LIKE '%@purge.invalid';
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;

REVOKE EXECUTE ON FUNCTION clients.purger_clients_inactifs() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION clients.purger_clients_inactifs() TO service_role;

NOTIFY pgrst, 'reload schema';
