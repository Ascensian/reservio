-- Base dédiée du microservice CLIENTS (clients_db). Rejouable.
-- R7 : suivi du dernier séjour pour la purge RGPD à 3 ans.
CREATE SCHEMA IF NOT EXISTS clients;

CREATE TABLE IF NOT EXISTS clients.utilisateurs (
    id UUID PRIMARY KEY,           -- = identifiant Keycloak (claim « sub » du JWT)
    email TEXT UNIQUE NOT NULL,
    nom TEXT NOT NULL,
    telephone TEXT,
    dernier_sejour_le TIMESTAMPTZ, -- R7 : base de calcul pour la purge à 3 ans
    cree_le TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Appelée à la réception de ReservationConfirmee.
CREATE OR REPLACE FUNCTION clients.enregistrer_sejour(p_client_id uuid, p_date_fin date)
RETURNS void LANGUAGE sql AS $$
  UPDATE clients.utilisateurs
     SET dernier_sejour_le = greatest(coalesce(dernier_sejour_le, '-infinity'::timestamptz), p_date_fin::timestamptz)
   WHERE id = p_client_id;
$$;

-- R7 : anonymise les clients dont le dernier séjour (ou l'inscription) date de plus de 3 ans.
CREATE OR REPLACE FUNCTION clients.purger_clients_inactifs()
RETURNS integer LANGUAGE plpgsql AS $$
DECLARE n integer;
BEGIN
  UPDATE clients.utilisateurs
     SET email = 'anonyme+' || id || '@purge.invalid',
         nom = 'Client anonymisé',
         telephone = NULL
   WHERE coalesce(dernier_sejour_le, cree_le) < now() - interval '3 years'
     AND email NOT LIKE '%@purge.invalid';
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;
