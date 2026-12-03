-- Apply after 002 to update cancellation penalties on an existing database.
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
  IF r.statut = 'CONFIRMEE' THEN
    IF debut - now() <= interval '24 hours' THEN
      penalite := r.montant_total;
    ELSIF debut - now() <= interval '48 hours' THEN
      penalite := round(r.montant_total * 0.5, 2);
    END IF;
  END IF;

  UPDATE reservation.reservations
     SET statut = 'ANNULEE', annulee_le = now(), penalite_annulation = penalite
   WHERE id = p_id
  RETURNING * INTO r;
  DELETE FROM reservation.nuitees_bloquees WHERE reservation_id = p_id;
  RETURN r;
END $$;

NOTIFY pgrst, 'reload schema';
