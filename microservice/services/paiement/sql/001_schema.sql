-- Base dédiée du microservice PAIEMENT (paiement_db). Rejouable.
-- R5 reversements à J+2 (commission), R6 aucune donnée de carte stockée.
CREATE SCHEMA IF NOT EXISTS paiement;

CREATE TABLE IF NOT EXISTS paiement.transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reservation_id UUID UNIQUE NOT NULL,
    prestataire TEXT NOT NULL DEFAULT 'STRIPE',
    reference_externe_psp TEXT UNIQUE,   -- R6 : seule la référence du prestataire est conservée
    montant NUMERIC(10, 2) NOT NULL,
    montant_rembourse NUMERIC(10, 2) NOT NULL DEFAULT 0,
    statut TEXT NOT NULL DEFAULT 'EN_COURS'
        CHECK (statut IN ('EN_COURS', 'SUCCES', 'ECHEC', 'REMBOURSE')),
    cree_le TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS paiement.reversements_partenaires (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    partenaire_id UUID NOT NULL,
    reservation_id UUID UNIQUE NOT NULL,
    montant_brut NUMERIC(10, 2) NOT NULL,
    commission_retenue NUMERIC(10, 2) NOT NULL,      -- R5 : 15 % par défaut
    montant_net_partenaire NUMERIC(10, 2) NOT NULL,
    date_prevue_virement DATE NOT NULL,              -- R5 : fin du séjour + 2 jours
    statut TEXT NOT NULL DEFAULT 'PLANIFIE' CHECK (statut IN ('PLANIFIE', 'VERSE')),
    cree_le TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reversements_partenaire ON paiement.reversements_partenaires (partenaire_id);
