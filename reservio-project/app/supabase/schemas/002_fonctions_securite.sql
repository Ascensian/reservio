-- ============================================================================
-- Réservio V1: functions, indexes and security added on top of 001 (message.txt).
-- Each function only touches ITS OWN module's schema (day-5 rule).
-- Run after 001, in the Supabase SQL editor.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- RÉSERVATION
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_reservations_client ON reservation.reservations (client_id);
CREATE INDEX IF NOT EXISTS idx_reservations_attente ON reservation.reservations (expire_le) WHERE statut = 'EN_ATTENTE';

-- R2: an EN_ATTENTE booking not paid within 15 min becomes EXPIREE and frees its nights.
CREATE OR REPLACE FUNCTION reservation.expirer_reservations()
RETURNS integer LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE n integer;
BEGIN
  WITH expirees AS (
    UPDATE reservation.reservations
       SET statut = 'EXPIREE'
     WHERE statut = 'EN_ATTENTE' AND expire_le <= now()
    RETURNING id
  ), liberees AS (
    DELETE FROM reservation.nuitees_bloquees nb USING expirees e
     WHERE nb.reservation_id = e.id
    RETURNING 1
  )
  SELECT count(*) INTO n FROM expirees;
  RETURN n;
END $$;

-- R1 + R3: creates the booking with a frozen price AND locks every night, in ONE transaction.
-- If any night is already taken, the UNIQUE (offre_id, date_nuit) constraint fails and nothing is saved.
CREATE OR REPLACE FUNCTION reservation.creer_reservation(
  p_client_id uuid, p_offre_id uuid, p_date_debut date, p_date_fin date, p_prix_unitaire numeric
) RETURNS reservation.reservations LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE r reservation.reservations;
BEGIN
  PERFORM reservation.expirer_reservations();  -- free expired nights first

  IF p_date_fin <= p_date_debut THEN RAISE EXCEPTION 'DATES_INVALIDES'; END IF;

  INSERT INTO reservation.reservations (client_id, offre_id, date_debut, date_fin, prix_unitaire_fige, montant_total)
  VALUES (p_client_id, p_offre_id, p_date_debut, p_date_fin, p_prix_unitaire,
          round(p_prix_unitaire * (p_date_fin - p_date_debut), 2))
  RETURNING * INTO r;

  BEGIN
    INSERT INTO reservation.nuitees_bloquees (offre_id, date_nuit, reservation_id)
    SELECT p_offre_id, d::date, r.id
      FROM generate_series(p_date_debut::timestamp, (p_date_fin - 1)::timestamp, interval '1 day') AS d;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'DATES_INDISPONIBLES';  -- aborts the whole function: the booking is rolled back too
  END;

  RETURN r;
END $$;

-- EN_ATTENTE -> CONFIRMEE, only if not expired.
CREATE OR REPLACE FUNCTION reservation.confirmer_reservation(p_id uuid)
RETURNS reservation.reservations LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE r reservation.reservations;
BEGIN
  UPDATE reservation.reservations
     SET statut = 'CONFIRMEE'
   WHERE id = p_id AND statut = 'EN_ATTENTE' AND expire_le > now()
  RETURNING * INTO r;
  IF NOT FOUND THEN RAISE EXCEPTION 'RESERVATION_NON_CONFIRMABLE'; END IF;
  RETURN r;
END $$;

-- R4: cancellation. Penalty 0 % more than 48h before the start, 50 % within 48h (paid bookings only).
-- The start of a stay is date_debut at 00:00, Paris time.
CREATE OR REPLACE FUNCTION reservation.annuler_reservation(p_id uuid)
RETURNS reservation.reservations LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  r reservation.reservations;
  debut timestamptz;
  penalite numeric(10, 2) := 0;
BEGIN
  SELECT * INTO r FROM reservation.reservations WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'RESERVATION_INTROUVABLE'; END IF;
  IF r.statut NOT IN ('EN_ATTENTE', 'CONFIRMEE') THEN RAISE EXCEPTION 'RESERVATION_NON_ANNULABLE'; END IF;

  debut := r.date_debut::timestamp AT TIME ZONE 'Europe/Paris';
  IF now() >= debut THEN RAISE EXCEPTION 'SEJOUR_COMMENCE'; END IF;
  IF r.statut = 'CONFIRMEE' AND debut - now() < interval '48 hours' THEN
    penalite := round(r.montant_total * 0.5, 2);
  END IF;

  UPDATE reservation.reservations
     SET statut = 'ANNULEE', annulee_le = now(), penalite_annulation = penalite
   WHERE id = p_id
  RETURNING * INTO r;
  DELETE FROM reservation.nuitees_bloquees WHERE reservation_id = p_id;
  RETURN r;
END $$;

-- ---------------------------------------------------------------------------
-- CLIENTS (R7)
-- ---------------------------------------------------------------------------
-- Called when Clients receives the ReservationConfirmee event.
CREATE OR REPLACE FUNCTION clients.enregistrer_sejour(p_client_id uuid, p_date_fin date)
RETURNS void LANGUAGE sql SET search_path = '' AS $$
  UPDATE clients.utilisateurs
     SET dernier_sejour_le = greatest(coalesce(dernier_sejour_le, '-infinity'::timestamptz), p_date_fin::timestamptz)
   WHERE id = p_client_id;
$$;

-- R7: anonymises clients whose last stay (or signup, if they never stayed) is over 3 years old.
-- The id is kept, so reservations and accounting stay consistent.
-- Replaced in 004, which also deletes the login: run 004 again if you re-run this file.
CREATE OR REPLACE FUNCTION clients.purger_clients_inactifs()
RETURNS integer LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE n integer;
BEGIN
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

-- ---------------------------------------------------------------------------
-- PAIEMENT
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_reversements_partenaire ON paiement.reversements_partenaires (partenaire_id);

-- ---------------------------------------------------------------------------
-- NOTIFICATIONS
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_historique_destinataire ON notifications.historique_envois (destinataire_id);

-- ---------------------------------------------------------------------------
-- SECURITY
-- Only the Next.js backend (secret key = service_role) may read or write.
-- RLS on, with no policy: the publishable (anon) key can't read anything.
-- ---------------------------------------------------------------------------
ALTER TABLE clients.utilisateurs                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE partenaires.comptes                  ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalogue.offres                     ENABLE ROW LEVEL SECURITY;
ALTER TABLE reservation.reservations             ENABLE ROW LEVEL SECURITY;
ALTER TABLE reservation.nuitees_bloquees         ENABLE ROW LEVEL SECURITY;
ALTER TABLE paiement.transactions                ENABLE ROW LEVEL SECURITY;
ALTER TABLE paiement.reversements_partenaires    ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications.historique_envois      ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE s text;
BEGIN
  FOREACH s IN ARRAY ARRAY['clients', 'partenaires', 'catalogue', 'reservation', 'paiement', 'notifications'] LOOP
    EXECUTE format('GRANT USAGE ON SCHEMA %I TO service_role', s);
    EXECUTE format('GRANT ALL ON ALL TABLES IN SCHEMA %I TO service_role', s);
    EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA %I FROM anon, authenticated', s);
    EXECUTE format('REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA %I FROM PUBLIC, anon, authenticated', s);
    EXECUTE format('GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA %I TO service_role', s);
  END LOOP;
END $$;

-- ---------------------------------------------------------------------------
-- OPTIONAL scheduled job (the R7 purge is scheduled in 003). Enable the pg_cron extension first.
-- The API already runs the expiry before every booking and payment, so this is only a safety net.
-- ---------------------------------------------------------------------------
-- SELECT cron.schedule('reservio-expirations', '* * * * *', $$SELECT reservation.expirer_reservations()$$);

-- Tells the Supabase API (PostgREST) to reload, so it sees the new functions right away.
NOTIFY pgrst, 'reload schema';
