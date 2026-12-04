-- Fonctions métier de la V1, reprises dans reservation_db. Rejouable (CREATE OR REPLACE).

-- R2 : une réservation EN_ATTENTE non payée en 15 min devient EXPIREE et libère ses nuits.
CREATE OR REPLACE FUNCTION reservation.expirer_reservations()
RETURNS integer LANGUAGE plpgsql AS $$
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

-- R1 + R3 : crée la réservation au prix figé ET verrouille chaque nuit, en UNE transaction.
DROP FUNCTION IF EXISTS reservation.creer_reservation(uuid, uuid, date, date, numeric);
CREATE OR REPLACE FUNCTION reservation.creer_reservation(
  p_client_id uuid, p_offre_id uuid, p_partenaire_id uuid, p_titre text, p_ville text, p_type text,
  p_date_debut date, p_date_fin date, p_prix_unitaire numeric
) RETURNS reservation.reservations LANGUAGE plpgsql AS $$
DECLARE r reservation.reservations;
BEGIN
  PERFORM reservation.expirer_reservations();
  IF p_date_fin <= p_date_debut THEN RAISE EXCEPTION 'DATES_INVALIDES'; END IF;

  INSERT INTO reservation.reservations (client_id, offre_id, partenaire_id, offre_titre, offre_ville, type_offre,
                                        date_debut, date_fin, prix_unitaire_fige, montant_total)
  VALUES (p_client_id, p_offre_id, p_partenaire_id, p_titre, p_ville, p_type, p_date_debut, p_date_fin, p_prix_unitaire,
          round(p_prix_unitaire * (p_date_fin - p_date_debut), 2))
  RETURNING * INTO r;

  BEGIN
    INSERT INTO reservation.nuitees_bloquees (offre_id, date_nuit, reservation_id)
    SELECT p_offre_id, d::date, r.id
      FROM generate_series(p_date_debut::timestamp, (p_date_fin - 1)::timestamp, interval '1 day') AS d;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'DATES_INDISPONIBLES';
  END;
  RETURN r;
END $$;

-- EN_ATTENTE -> CONFIRMEE, seulement si elle n'a pas expiré.
CREATE OR REPLACE FUNCTION reservation.confirmer_reservation(p_id uuid)
RETURNS reservation.reservations LANGUAGE plpgsql AS $$
DECLARE r reservation.reservations;
BEGIN
  UPDATE reservation.reservations
     SET statut = 'CONFIRMEE'
   WHERE id = p_id AND statut = 'EN_ATTENTE' AND expire_le > now()
  RETURNING * INTO r;
  IF NOT FOUND THEN RAISE EXCEPTION 'RESERVATION_NON_CONFIRMABLE'; END IF;
  RETURN r;
END $$;

-- R4 : 0 % à plus de 48 h, 50 % de 48 h à plus de 24 h, 100 % à 24 h ou moins (début = minuit, heure de Paris).
CREATE OR REPLACE FUNCTION reservation.annuler_reservation(p_id uuid)
RETURNS reservation.reservations LANGUAGE plpgsql AS $$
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
