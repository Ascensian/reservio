-- Run only against an isolated test database after applying schemas 001, 002 and 004.
\set ON_ERROR_STOP on
BEGIN;

DO $test$
DECLARE
  definition text := pg_get_functiondef('reservation.annuler_reservation(uuid)'::regprocedure);
  cas record;
  resultat reservation.reservations;
  resa_id uuid;
  debut date := '2030-01-03';
BEGIN
  FOR cas IN SELECT * FROM (VALUES
    ('2029-12-31 22:59:59+00', 'CONFIRMEE', 0::numeric),
    ('2029-12-31 23:00:00+00', 'CONFIRMEE', 50.51::numeric),
    ('2030-01-01 22:59:59+00', 'CONFIRMEE', 50.51::numeric),
    ('2030-01-01 23:00:00+00', 'CONFIRMEE', 101.01::numeric),
    ('2030-01-02 22:59:59+00', 'CONFIRMEE', 101.01::numeric),
    ('2030-01-02 22:59:59+00', 'EN_ATTENTE', 0::numeric)
  ) AS t(instant, statut, attendu)
  LOOP
    -- Freeze the clock in the actual migration function, without duplicating its policy.
    EXECUTE replace(definition, 'now()', format('%L::timestamptz', cas.instant));
    INSERT INTO reservation.reservations
      (client_id, offre_id, date_debut, date_fin, prix_unitaire_fige, montant_total, statut)
    VALUES (gen_random_uuid(), gen_random_uuid(), debut, debut + 1, 101.01, 101.01, cas.statut)
    RETURNING id INTO resa_id;
    INSERT INTO reservation.nuitees_bloquees (offre_id, date_nuit, reservation_id)
    VALUES (gen_random_uuid(), debut, resa_id);
    SELECT * INTO resultat FROM reservation.annuler_reservation(resa_id);
    IF resultat.penalite_annulation <> cas.attendu OR resultat.statut <> 'ANNULEE' THEN
      RAISE EXCEPTION 'Invalid result at %, status %: penalty % (expected %)',
        cas.instant, cas.statut, resultat.penalite_annulation, cas.attendu;
    END IF;
    IF EXISTS (SELECT 1 FROM reservation.nuitees_bloquees WHERE reservation_id = resa_id) THEN
      RAISE EXCEPTION 'Night remains locked at %', cas.instant;
    END IF;
  END LOOP;

  EXECUTE replace(definition, 'now()', '''2030-01-02 23:00:00+00''::timestamptz');
  INSERT INTO reservation.reservations
    (client_id, offre_id, date_debut, date_fin, prix_unitaire_fige, montant_total, statut)
  VALUES (gen_random_uuid(), gen_random_uuid(), debut, debut + 1, 101.01, 101.01, 'CONFIRMEE')
  RETURNING id INTO resa_id;
  BEGIN
    PERFORM reservation.annuler_reservation(resa_id);
    RAISE EXCEPTION 'Cancellation accepted at the start';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'SEJOUR_COMMENCE' THEN RAISE; END IF;
  END;
END
$test$;

ROLLBACK;
