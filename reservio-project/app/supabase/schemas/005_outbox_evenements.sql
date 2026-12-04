-- ============================================================================
-- Outbox, offers owned by Partenaires, and search by dates (ADR-003).
-- Run after 004, in the Supabase SQL editor, then restart the app. Re-runnable.
--
--  partenaires.offres ──event──▶ catalogue.offres       (search)
--                     └─event──▶ reservation.offres     (price and status when booking)
--  reservation.nuitees_bloquees ──event──▶ catalogue.nuitees_prises (search by dates)
--
-- Triggers write each event in the SAME transaction as the change, so neither can exist without the other.
-- The app (modules/shared/outbox.ts) then delivers the events, at least once.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. OUTBOX: one per publishing module, so it can leave with its module.
-- ---------------------------------------------------------------------------
DO $bloc$
DECLARE s text;
BEGIN
  FOREACH s IN ARRAY ARRAY['partenaires', 'reservation'] LOOP
    EXECUTE format($sql$
      CREATE TABLE IF NOT EXISTS %1$I.outbox (
        seq BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        id UUID UNIQUE NOT NULL DEFAULT gen_random_uuid(),
        type TEXT NOT NULL,
        cle TEXT NOT NULL,              -- events with the same key are delivered in order
        donnees JSONB NOT NULL,
        cree_le TIMESTAMPTZ NOT NULL DEFAULT now(),
        publie_le TIMESTAMPTZ,          -- NULL = still to deliver
        reserve_jusqu_a TIMESTAMPTZ,    -- being delivered by one instance of the app
        tentatives INT NOT NULL DEFAULT 0,
        prochain_essai_le TIMESTAMPTZ,
        derniere_erreur TEXT
      )$sql$, s);
    EXECUTE format('CREATE INDEX IF NOT EXISTS idx_outbox_a_publier ON %I.outbox (seq) WHERE publie_le IS NULL', s);

    -- Takes the next events to deliver. One batch at a time across all instances, which keeps the order.
    -- If the app stops during a delivery, the batch is available again after 2 minutes.
    EXECUTE format($sql$
      CREATE OR REPLACE FUNCTION %1$I.outbox_reserver(p_limite int)
      RETURNS SETOF %1$I.outbox LANGUAGE plpgsql SET search_path = '' AS $f$
      BEGIN
        PERFORM pg_advisory_xact_lock(hashtext('%1$s.outbox'));
        IF EXISTS (SELECT 1 FROM %1$I.outbox WHERE publie_le IS NULL AND reserve_jusqu_a > now()) THEN
          RETURN;
        END IF;
        RETURN QUERY
          UPDATE %1$I.outbox SET reserve_jusqu_a = now() + interval '2 minutes'
           WHERE seq IN (
             SELECT o.seq FROM %1$I.outbox o
              WHERE o.publie_le IS NULL
                -- An event waiting for its next try holds back the later ones with the same key.
                AND NOT EXISTS (SELECT 1 FROM %1$I.outbox p
                                 WHERE p.cle = o.cle AND p.publie_le IS NULL AND p.prochain_essai_le > now())
              ORDER BY o.seq LIMIT p_limite)
          RETURNING *;
      END $f$ $sql$, s);

    -- Ends a batch: p_publies were delivered, p_echecs ({"<seq>": "<error>"}) will be retried later,
    -- after 10 s, 20 s, 40 s... then every 5 minutes. Nothing is ever given up.
    EXECUTE format($sql$
      CREATE OR REPLACE FUNCTION %1$I.outbox_terminer(p_reserves bigint[], p_publies bigint[], p_echecs jsonb)
      RETURNS void LANGUAGE sql SET search_path = '' AS $f$
        UPDATE %1$I.outbox
           SET reserve_jusqu_a = NULL,
               publie_le = CASE WHEN seq = ANY (p_publies) THEN now() END,
               tentatives = tentatives + (p_echecs ? seq::text)::int,
               derniere_erreur = coalesce(p_echecs ->> seq::text, derniere_erreur),
               prochain_essai_le = CASE WHEN p_echecs ? seq::text
                 THEN now() + least(interval '10 seconds' * power(2, least(tentatives, 10)), interval '5 minutes') END
         WHERE seq = ANY (p_reserves) AND publie_le IS NULL;
      $f$ $sql$, s);
  END LOOP;
END $bloc$;

-- ---------------------------------------------------------------------------
-- 2. PARTENAIRES owns the offers. Catalogue only keeps a copy to search in.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS partenaires.offres (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    partenaire_id UUID NOT NULL REFERENCES partenaires.comptes(id),
    type_offre TEXT NOT NULL CHECK (type_offre IN ('HEBERGEMENT', 'ACTIVITE')),
    titre TEXT NOT NULL,
    ville TEXT NOT NULL,
    prix_nuit_ou_unite NUMERIC(10, 2) NOT NULL CHECK (prix_nuit_ou_unite >= 0),
    actif BOOLEAN NOT NULL DEFAULT TRUE,
    mis_a_jour_le TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_offres_partenaire ON partenaires.offres (partenaire_id);

CREATE OR REPLACE FUNCTION partenaires.ecrire_evenement_offre(o partenaires.offres)
RETURNS void LANGUAGE sql SET search_path = '' AS $$
  INSERT INTO partenaires.outbox (type, cle, donnees)
  VALUES (CASE WHEN o.actif THEN 'OffrePubliee' ELSE 'OffreRetiree' END, o.id, jsonb_build_object(
    'offreId', o.id, 'partenaireId', o.partenaire_id, 'typeOffre', o.type_offre, 'titre', o.titre, 'ville', o.ville,
    'prix', o.prix_nuit_ou_unite, 'actif', o.actif, 'misAJourLe', o.mis_a_jour_le));
$$;

CREATE OR REPLACE FUNCTION partenaires.trg_offre() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  PERFORM partenaires.ecrire_evenement_offre(NEW);
  RETURN NULL;
END $$;

-- ---------------------------------------------------------------------------
-- 3. RÉSERVATION: its own copy of the offers, so booking works when Catalogue is down.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reservation.offres (
    id UUID PRIMARY KEY,
    partenaire_id UUID NOT NULL,
    type_offre TEXT NOT NULL,
    titre TEXT NOT NULL,
    ville TEXT NOT NULL,
    prix_nuit_ou_unite NUMERIC(10, 2) NOT NULL,
    actif BOOLEAN NOT NULL,
    mis_a_jour_le TIMESTAMPTZ NOT NULL
);

-- ReservationConfirmee, ReservationAnnulee, ReservationExpiree. The key is the client: their events stay in order.
CREATE OR REPLACE FUNCTION reservation.trg_statut() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  o reservation.offres;
  dernier date;
BEGIN
  SELECT * INTO o FROM reservation.offres WHERE id = NEW.offre_id;
  SELECT max(date_fin) INTO dernier FROM reservation.reservations
   WHERE client_id = NEW.client_id AND statut = 'CONFIRMEE';

  INSERT INTO reservation.outbox (type, cle, donnees)
  VALUES (
    CASE NEW.statut WHEN 'CONFIRMEE' THEN 'ReservationConfirmee' WHEN 'ANNULEE' THEN 'ReservationAnnulee' ELSE 'ReservationExpiree' END,
    NEW.client_id,
    jsonb_build_object(
      'reservationId', NEW.id, 'clientId', NEW.client_id, 'offreId', NEW.offre_id,
      'partenaireId', o.partenaire_id, 'offreTitre', coalesce(o.titre, 'Offre'), 'ville', coalesce(o.ville, ''),
      'dateDebut', NEW.date_debut, 'dateFin', NEW.date_fin, 'montantTotal', NEW.montant_total,
      'etaitConfirmee', OLD.statut = 'CONFIRMEE', 'penalite', coalesce(NEW.penalite_annulation, 0),
      'dernierSejourClient', dernier));
  RETURN NULL;
END $$;

-- NuiteesBloquees / NuiteesLiberees, whatever blocks or frees the nights (booking, cancellation, expiry).
CREATE OR REPLACE FUNCTION reservation.trg_nuitees() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  INSERT INTO reservation.outbox (type, cle, donnees)
  SELECT TG_ARGV[0], n.offre_id, jsonb_build_object('offreId', n.offre_id, 'nuits', jsonb_agg(n.date_nuit ORDER BY n.date_nuit))
    FROM nuits n GROUP BY n.offre_id;
  RETURN NULL;
END $$;

-- ---------------------------------------------------------------------------
-- 4. CATALOGUE: a read model, only written by the events above.
-- ---------------------------------------------------------------------------
-- Lower case without accents: "Évian" matches "evian".
CREATE OR REPLACE FUNCTION catalogue.normaliser(t text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT lower(regexp_replace(normalize(t, NFD), '[̀-ͯ]', '', 'g'));
$$;

-- True if every word of p_mots is in the text: "kayak saint malo" matches "Sortie kayak Saint-Malo".
CREATE OR REPLACE FUNCTION catalogue.contient(texte text, p_mots text)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT coalesce(bool_and(strpos(catalogue.normaliser(texte), mot) > 0), true)
    FROM regexp_split_to_table(catalogue.normaliser(p_mots), '[-\s''’.,/]+') AS mot;
$$;

CREATE TABLE IF NOT EXISTS catalogue.nuitees_prises (
    offre_id UUID NOT NULL,
    date_nuit DATE NOT NULL,
    PRIMARY KEY (offre_id, date_nuit)
);

-- p_debut / p_fin: the stay, p_fin being the day of departure. A stay needs every night free, an activity one free day.
CREATE OR REPLACE FUNCTION catalogue.rechercher_offres(
  p_q text DEFAULT NULL, p_ville text DEFAULT NULL, p_type text DEFAULT NULL,
  p_prix_min numeric DEFAULT NULL, p_prix_max numeric DEFAULT NULL,
  p_debut date DEFAULT NULL, p_fin date DEFAULT NULL
) RETURNS SETOF catalogue.offres LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT o.* FROM catalogue.offres o
   WHERE o.actif
     AND (p_q IS NULL OR catalogue.contient(o.titre || ' ' || o.ville, p_q))
     AND (p_ville IS NULL OR catalogue.contient(o.ville, p_ville))
     AND (p_type IS NULL OR o.type_offre = p_type)
     AND (p_prix_min IS NULL OR o.prix_nuit_ou_unite >= p_prix_min)
     AND (p_prix_max IS NULL OR o.prix_nuit_ou_unite <= p_prix_max)
     AND (p_debut IS NULL OR
          (SELECT count(*) FROM catalogue.nuitees_prises n
            WHERE n.offre_id = o.id AND n.date_nuit >= p_debut AND n.date_nuit < p_fin)
          < CASE o.type_offre WHEN 'ACTIVITE' THEN p_fin - p_debut ELSE 1 END)
   ORDER BY o.ville, o.titre;
$$;

-- ---------------------------------------------------------------------------
-- 5. EXISTING DATA. One-off copies between schemas, before the triggers exist. Never overwrites.
-- ---------------------------------------------------------------------------
INSERT INTO partenaires.offres (id, partenaire_id, type_offre, titre, ville, prix_nuit_ou_unite, actif, mis_a_jour_le)
SELECT o.id, o.partenaire_id, o.type_offre, o.titre, o.ville, o.prix_nuit_ou_unite, o.actif, o.mis_a_jour_le
  FROM catalogue.offres o JOIN partenaires.comptes c ON c.id = o.partenaire_id
ON CONFLICT (id) DO NOTHING;

INSERT INTO reservation.offres (id, partenaire_id, type_offre, titre, ville, prix_nuit_ou_unite, actif, mis_a_jour_le)
SELECT id, partenaire_id, type_offre, titre, ville, prix_nuit_ou_unite, actif, mis_a_jour_le FROM catalogue.offres
ON CONFLICT (id) DO NOTHING;

INSERT INTO catalogue.nuitees_prises (offre_id, date_nuit)
SELECT offre_id, date_nuit FROM reservation.nuitees_bloquees
ON CONFLICT DO NOTHING;

CREATE OR REPLACE TRIGGER offre_evenement AFTER INSERT OR UPDATE ON partenaires.offres
  FOR EACH ROW EXECUTE FUNCTION partenaires.trg_offre();
CREATE OR REPLACE TRIGGER statut_evenement AFTER UPDATE ON reservation.reservations
  FOR EACH ROW WHEN (OLD.statut IS DISTINCT FROM NEW.statut) EXECUTE FUNCTION reservation.trg_statut();
CREATE OR REPLACE TRIGGER nuitees_bloquees_evenement AFTER INSERT ON reservation.nuitees_bloquees
  REFERENCING NEW TABLE AS nuits FOR EACH STATEMENT EXECUTE FUNCTION reservation.trg_nuitees('NuiteesBloquees');
CREATE OR REPLACE TRIGGER nuitees_liberees_evenement AFTER DELETE ON reservation.nuitees_bloquees
  REFERENCING OLD TABLE AS nuits FOR EACH STATEMENT EXECUTE FUNCTION reservation.trg_nuitees('NuiteesLiberees');

-- ---------------------------------------------------------------------------
-- 6. REBUILDING A COPY: sends the full current state again (e.g. to a new, empty Elasticsearch).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION partenaires.republier()
RETURNS void LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  LOCK TABLE partenaires.offres IN SHARE ROW EXCLUSIVE MODE; -- a change made meanwhile comes after, in order
  PERFORM partenaires.ecrire_evenement_offre(o) FROM partenaires.offres o;
END $$;

-- NuiteesSynchronisees REPLACES the offer's list of nights, even with an empty one.
CREATE OR REPLACE FUNCTION reservation.republier()
RETURNS void LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  LOCK TABLE reservation.nuitees_bloquees IN SHARE ROW EXCLUSIVE MODE;
  INSERT INTO reservation.outbox (type, cle, donnees)
  SELECT 'NuiteesSynchronisees', o.id, jsonb_build_object('offreId', o.id, 'nuits',
           coalesce(jsonb_agg(n.date_nuit ORDER BY n.date_nuit) FILTER (WHERE n.date_nuit IS NOT NULL), '[]'))
    FROM reservation.offres o LEFT JOIN reservation.nuitees_bloquees n ON n.offre_id = o.id
   GROUP BY o.id;
END $$;

-- ---------------------------------------------------------------------------
-- 7. NOTIFICATIONS: an event delivered twice sends one email.
-- ---------------------------------------------------------------------------
ALTER TABLE notifications.historique_envois ADD COLUMN IF NOT EXISTS evenement_id UUID UNIQUE;

-- ---------------------------------------------------------------------------
-- 8. SECURITY: same rules as 002, for the new tables and functions.
-- ---------------------------------------------------------------------------
ALTER TABLE partenaires.outbox       ENABLE ROW LEVEL SECURITY;
ALTER TABLE partenaires.offres       ENABLE ROW LEVEL SECURITY;
ALTER TABLE reservation.outbox       ENABLE ROW LEVEL SECURITY;
ALTER TABLE reservation.offres       ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalogue.nuitees_prises ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE s text;
BEGIN
  FOREACH s IN ARRAY ARRAY['partenaires', 'catalogue', 'reservation'] LOOP
    EXECUTE format('GRANT ALL ON ALL TABLES IN SCHEMA %I TO service_role', s);
    EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA %I FROM anon, authenticated', s);
    EXECUTE format('REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA %I FROM PUBLIC, anon, authenticated', s);
    EXECUTE format('GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA %I TO service_role', s);
  END LOOP;
END $$;

-- ---------------------------------------------------------------------------
-- 9. SCHEDULED JOBS (pg_cron, enabled in 003)
-- ---------------------------------------------------------------------------
-- R2: without this, nights freed by an expiry stay hidden from the search until someone books.
SELECT cron.schedule('reservio-expirations', '* * * * *', $$SELECT reservation.expirer_reservations()$$);
-- Delivered events are kept 30 days, to investigate problems.
SELECT cron.schedule('reservio-outbox', '30 3 * * *', $$
  DELETE FROM partenaires.outbox WHERE publie_le < now() - interval '30 days';
  DELETE FROM reservation.outbox WHERE publie_le < now() - interval '30 days';
$$);

-- Events that can't be delivered:
--   SELECT type, tentatives, derniere_erreur, donnees FROM reservation.outbox WHERE publie_le IS NULL AND tentatives > 0;

NOTIFY pgrst, 'reload schema';
