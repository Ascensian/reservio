-- Source: message.txt (schema provided by the team), unchanged apart from IF NOT EXISTS so it can be re-run.

-- ============================================================================
-- 1. MODULE CLIENTS (R7 : suivi du dernier séjour pour purge RGPD à 3 ans)
-- ============================================================================
CREATE SCHEMA IF NOT EXISTS clients;

CREATE TABLE IF NOT EXISTS clients.utilisateurs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_user_id UUID UNIQUE, -- Lien optionnel vers auth.users de Supabase
    email TEXT UNIQUE NOT NULL,
    nom TEXT NOT NULL,
    telephone TEXT,
    dernier_sejour_le TIMESTAMPTZ, -- R7 : base de calcul pour la purge à 3 ans
    cree_le TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 2. MODULE PARTENAIRES (R5 : commission 15 %, reversement J+2)
-- ============================================================================
CREATE SCHEMA IF NOT EXISTS partenaires;

CREATE TABLE IF NOT EXISTS partenaires.comptes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    raison_sociale TEXT NOT NULL,
    email_contact TEXT UNIQUE NOT NULL,
    iban_masque TEXT, -- Ex: FR76 **** 1234 (aucune donnée CB)
    taux_commission NUMERIC(4, 2) NOT NULL DEFAULT 15.00, -- R5 : 15 %
    cree_le TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 3. MODULE CATALOGUE (Lecture intensive : ratio 100:1, indexation recherche)
-- ============================================================================
CREATE SCHEMA IF NOT EXISTS catalogue;

CREATE TABLE IF NOT EXISTS catalogue.offres (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    partenaire_id UUID NOT NULL, -- Pas de FOREIGN KEY cross-schéma (règle Jour 5)
    type_offre TEXT NOT NULL CHECK (type_offre IN ('HEBERGEMENT', 'ACTIVITE')),
    titre TEXT NOT NULL,
    ville TEXT NOT NULL,
    prix_nuit_ou_unite NUMERIC(10, 2) NOT NULL CHECK (prix_nuit_ou_unite >= 0),
    actif BOOLEAN NOT NULL DEFAULT TRUE,
    mis_a_jour_le TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index pour accélérer la recherche multicritère (cible p95 < 2s)
CREATE INDEX IF NOT EXISTS idx_catalogue_ville_actif ON catalogue.offres (ville, actif);

-- ============================================================================
-- 4. MODULE RÉSERVATION (Cœur métier : R1 unicité, R2 15min, R3 prix figé, R4)
-- ============================================================================
CREATE SCHEMA IF NOT EXISTS reservation;

CREATE TABLE IF NOT EXISTS reservation.reservations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id UUID NOT NULL,
    offre_id UUID NOT NULL,
    date_debut DATE NOT NULL,
    date_fin DATE NOT NULL,
    -- R3 : Prix copié et figé au moment de la demande
    prix_unitaire_fige NUMERIC(10, 2) NOT NULL,
    montant_total NUMERIC(10, 2) NOT NULL,
    statut TEXT NOT NULL DEFAULT 'EN_ATTENTE'
        CHECK (statut IN ('EN_ATTENTE', 'CONFIRMEE', 'EXPIREE', 'ANNULEE')),
    -- R2 : Expiration automatique 15 minutes après création si non payée
    expire_le TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '15 minutes'),
    annulee_le TIMESTAMPTZ,
    penalite_annulation NUMERIC(10, 2) DEFAULT 0.00, -- R4 : voir 004_penalites_annulation.sql
    cree_le TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_dates_valides CHECK (date_fin > date_debut)
);

-- R1 : Table de verrouillage par nuitée pour garantir l'unicité stricte
CREATE TABLE IF NOT EXISTS reservation.nuitees_bloquees (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    offre_id UUID NOT NULL,
    date_nuit DATE NOT NULL,
    reservation_id UUID NOT NULL REFERENCES reservation.reservations(id) ON DELETE CASCADE,
    -- Empêche physiquement toute double réservation simultanée sur la même nuit
    CONSTRAINT uq_offre_nuit UNIQUE (offre_id, date_nuit)
);

-- ============================================================================
-- 5. MODULE PAIEMENT (R5 reversements J+2, R6 zéro donnée CB stockée)
-- ============================================================================
CREATE SCHEMA IF NOT EXISTS paiement;

CREATE TABLE IF NOT EXISTS paiement.transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reservation_id UUID UNIQUE NOT NULL,
    prestataire TEXT NOT NULL DEFAULT 'STRIPE', -- Stripe / Weero
    reference_externe_psp TEXT UNIQUE, -- ID PaymentIntent (R6 : pas de numéro CB)
    montant NUMERIC(10, 2) NOT NULL,
    statut TEXT NOT NULL DEFAULT 'EN_COURS'
        CHECK (statut IN ('EN_COURS', 'SUCCES', 'ECHEC', 'REMBOURSE')),
    cree_le TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS paiement.reversements_partenaires (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    partenaire_id UUID NOT NULL,
    reservation_id UUID UNIQUE NOT NULL,
    montant_brut NUMERIC(10, 2) NOT NULL,
    commission_retenue NUMERIC(10, 2) NOT NULL, -- R5 : 15 %
    montant_net_partenaire NUMERIC(10, 2) NOT NULL, -- 85 %
    date_prevue_virement DATE NOT NULL, -- R5 : date_fin séjour + 2 jours
    statut TEXT NOT NULL DEFAULT 'PLANIFIE' CHECK (statut IN ('PLANIFIE', 'VERSE')),
    cree_le TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 6. MODULE NOTIFICATIONS (Journal des événements émis vers Brevo)
-- ============================================================================
CREATE SCHEMA IF NOT EXISTS notifications;

CREATE TABLE IF NOT EXISTS notifications.historique_envois (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    destinataire_id UUID NOT NULL,
    canal TEXT NOT NULL CHECK (canal IN ('EMAIL', 'SMS')),
    evenement_source TEXT NOT NULL, -- Ex: 'ReservationConfirmee'
    statut_envoi TEXT NOT NULL DEFAULT 'ENVOYE',
    cree_le TIMESTAMPTZ NOT NULL DEFAULT NOW()
);