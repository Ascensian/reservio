-- Base dédiée du microservice PMS (Property Management System, pms_db). Rejouable.
-- Outil de gestion du partenaire : planning des séjours, fermetures de dates, arrivées / départs.
CREATE SCHEMA IF NOT EXISTS pms;

-- Séjours confirmés, alimentés par les événements de Réservation (copie locale, propre au PMS).
CREATE TABLE IF NOT EXISTS pms.sejours (
    reservation_id UUID PRIMARY KEY,
    offre_id UUID NOT NULL,
    partenaire_id UUID NOT NULL,
    client_id UUID NOT NULL,
    offre_titre TEXT NOT NULL,
    date_debut DATE NOT NULL,
    date_fin DATE NOT NULL,          -- jour du départ (exclu)
    montant NUMERIC(10, 2) NOT NULL,
    statut TEXT NOT NULL DEFAULT 'PREVU' CHECK (statut IN ('PREVU', 'ARRIVE', 'PARTI', 'ANNULE')),
    arrive_le TIMESTAMPTZ,
    parti_le TIMESTAMPTZ,
    cree_le TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Fermetures décidées par le partenaire (travaux, usage personnel…) : ces dates ne sont plus réservables.
CREATE TABLE IF NOT EXISTS pms.fermetures (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    offre_id UUID NOT NULL,
    partenaire_id UUID NOT NULL,
    date_debut DATE NOT NULL,
    date_fin DATE NOT NULL,          -- exclue, comme pour les réservations
    motif TEXT NOT NULL DEFAULT 'Fermeture',
    cree_le TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_fermeture_dates CHECK (date_fin > date_debut)
);

CREATE INDEX IF NOT EXISTS idx_sejours_partenaire ON pms.sejours (partenaire_id, date_debut);
CREATE INDEX IF NOT EXISTS idx_sejours_offre ON pms.sejours (offre_id, date_debut);
CREATE INDEX IF NOT EXISTS idx_fermetures_offre ON pms.fermetures (offre_id, date_debut);
