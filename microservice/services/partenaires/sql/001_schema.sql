-- Base dédiée du microservice PARTENAIRES (partenaires_db). Rejouable.
-- R5 : taux de commission (15 % par défaut), lu par le service Paiement.
CREATE SCHEMA IF NOT EXISTS partenaires;

CREATE TABLE IF NOT EXISTS partenaires.comptes (
    id UUID PRIMARY KEY,               -- = identifiant Keycloak (claim « sub » du JWT)
    raison_sociale TEXT NOT NULL,
    email_contact TEXT UNIQUE NOT NULL,
    iban_masque TEXT,                  -- ex. FR76 **** 1234 (R6 : aucune donnée bancaire complète)
    taux_commission NUMERIC(4, 2) NOT NULL DEFAULT 15.00 CHECK (taux_commission BETWEEN 0 AND 50),
    cree_le TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
