-- Base dédiée du microservice RÉSERVATION (reservation_db). Rejouable.
-- R1 unicité par nuit, R2 expiration 15 min, R3 prix figé, R4 pénalités d'annulation.
CREATE SCHEMA IF NOT EXISTS reservation;

CREATE TABLE IF NOT EXISTS reservation.reservations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id UUID NOT NULL,
    offre_id UUID NOT NULL,
    -- V2 : copie locale de ce dont Réservation a besoin sur l'offre (pas de jointure possible avec catalogue_db)
    partenaire_id UUID NOT NULL,
    offre_titre TEXT NOT NULL,
    offre_ville TEXT NOT NULL,
    type_offre TEXT NOT NULL CHECK (type_offre IN ('HEBERGEMENT', 'ACTIVITE')),
    date_debut DATE NOT NULL,
    date_fin DATE NOT NULL,
    prix_unitaire_fige NUMERIC(10, 2) NOT NULL,   -- R3
    montant_total NUMERIC(10, 2) NOT NULL,
    statut TEXT NOT NULL DEFAULT 'EN_ATTENTE'
        CHECK (statut IN ('EN_ATTENTE', 'CONFIRMEE', 'EXPIREE', 'ANNULEE')),
    expire_le TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '15 minutes'),  -- R2
    annulee_le TIMESTAMPTZ,
    penalite_annulation NUMERIC(10, 2) NOT NULL DEFAULT 0.00,              -- R4
    cree_le TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_dates_valides CHECK (date_fin > date_debut)
);

-- R1 : verrou par nuitée, l'unicité est garantie par la base même avec des requêtes simultanées.
CREATE TABLE IF NOT EXISTS reservation.nuitees_bloquees (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    offre_id UUID NOT NULL,
    date_nuit DATE NOT NULL,
    reservation_id UUID NOT NULL REFERENCES reservation.reservations(id) ON DELETE CASCADE,
    CONSTRAINT uq_offre_nuit UNIQUE (offre_id, date_nuit)
);

-- V2 : « transactional outbox ». L'événement est écrit dans la MÊME transaction que le changement
-- d'état, puis publié sur RabbitMQ par un relais : aucun événement perdu si le service s'arrête.
CREATE TABLE IF NOT EXISTS reservation.outbox (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    type TEXT NOT NULL,
    donnees JSONB NOT NULL,
    cree_le TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    publie_le TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_reservations_client ON reservation.reservations (client_id);
CREATE INDEX IF NOT EXISTS idx_reservations_partenaire ON reservation.reservations (partenaire_id);
CREATE INDEX IF NOT EXISTS idx_reservations_attente ON reservation.reservations (expire_le) WHERE statut = 'EN_ATTENTE';
CREATE INDEX IF NOT EXISTS idx_outbox_a_publier ON reservation.outbox (cree_le) WHERE publie_le IS NULL;
