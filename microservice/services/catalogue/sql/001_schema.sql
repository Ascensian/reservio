-- Base dédiée du microservice CATALOGUE (catalogue_db). Rejouable.
-- Lecture intensive (ratio 100:1) : index de recherche ville / actif.
CREATE SCHEMA IF NOT EXISTS catalogue;

CREATE TABLE IF NOT EXISTS catalogue.offres (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    partenaire_id UUID NOT NULL, -- identifiant Keycloak du partenaire (aucune clé étrangère : autre service)
    type_offre TEXT NOT NULL CHECK (type_offre IN ('HEBERGEMENT', 'ACTIVITE')),
    titre TEXT NOT NULL,
    ville TEXT NOT NULL,
    prix_nuit_ou_unite NUMERIC(10, 2) NOT NULL CHECK (prix_nuit_ou_unite >= 0),
    actif BOOLEAN NOT NULL DEFAULT TRUE,
    -- V2 / Admin : une offre peut être suspendue par la modération (en plus du retrait par le partenaire).
    suspendue_par_admin BOOLEAN NOT NULL DEFAULT FALSE,
    mis_a_jour_le TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE catalogue.offres ADD COLUMN IF NOT EXISTS suspendue_par_admin BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_catalogue_ville_actif ON catalogue.offres (ville, actif);
CREATE INDEX IF NOT EXISTS idx_catalogue_partenaire ON catalogue.offres (partenaire_id);
