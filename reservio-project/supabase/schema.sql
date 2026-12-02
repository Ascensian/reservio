-- Réservio V1: one PostgreSQL schema per module.
-- Day-5 rule: no foreign key and no query crosses a schema boundary.
-- Cross-module ids (partenaire_id, offre_id, client_id, ...) are plain uuids, not FKs.
create extension if not exists btree_gist;

create schema if not exists catalogue;
create table catalogue.offres (
  id uuid primary key default gen_random_uuid(),
  partenaire_id uuid not null,
  titre text not null,
  ville text not null,
  description text not null default '',
  prix_nuit_cents integer not null check (prix_nuit_cents > 0),
  capacite_max integer not null check (capacite_max between 1 and 20),
  statut text not null default 'PUBLIEE' check (statut in ('PUBLIEE','RETIREE')),
  publiee_le timestamptz not null default now()
);

create schema if not exists partenaires;
create table partenaires.partenaires (
  id uuid primary key default gen_random_uuid(),
  raison_sociale text not null,
  email text not null,
  siret char(14) not null unique,
  inscrit_le timestamptz not null default now()
);

create schema if not exists clients;
create table clients.clients (
  id uuid primary key default gen_random_uuid(),
  prenom text not null,
  nom text not null,
  email text not null unique,
  telephone text,
  inscrit_le timestamptz not null default now()
);

create schema if not exists reservation;
create table reservation.reservations (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null,
  contact_nom text not null,
  contact_email text not null,
  offre_id uuid not null,
  offre_titre text not null,
  ville text not null,
  prix_nuit_cents integer not null,
  date_arrivee date not null,
  date_depart date not null,
  voyageurs integer not null check (voyageurs >= 1),
  montant_cents integer not null,
  statut text not null check (statut in ('EN_ATTENTE_PAIEMENT','CONFIRMEE','PAIEMENT_REFUSE','ANNULEE')),
  transaction_id uuid,
  motif_refus text,
  cree_le timestamptz not null default now(),
  annulee_le timestamptz,
  check (date_depart > date_arrivee and date_depart - date_arrivee <= 30),
  -- Whole-place booking: two active bookings of one offer may not overlap.
  exclude using gist (
    offre_id with =,
    daterange(date_arrivee, date_depart) with &&
  ) where (statut in ('EN_ATTENTE_PAIEMENT','CONFIRMEE'))
);

create schema if not exists paiement;
create table paiement.transactions (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null,
  montant_cents integer not null,
  montant_rembourse_cents integer not null default 0,
  devise char(3) not null default 'EUR',
  statut text not null check (statut in ('CAPTUREE','REFUSEE','REMBOURSEE','PARTIELLEMENT_REMBOURSEE')),
  reference_prestataire text,
  motif_refus text,
  cree_le timestamptz not null default now(),
  check (montant_rembourse_cents between 0 and montant_cents)
);

create schema if not exists notifications;
create table notifications.notifications (
  id uuid primary key default gen_random_uuid(),
  evenement text not null,
  canal text not null default 'EMAIL',
  destinataire text not null,
  sujet text not null,
  corps text not null,
  statut text not null check (statut in ('ENVOYEE','ECHEC')),
  message_id text,
  erreur text,
  cree_le timestamptz not null default now()
);
