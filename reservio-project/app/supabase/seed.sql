-- Test data with fixed ids so the Vue developer and Postman/curl tests can use them.
-- Re-runnable. Run after 005: offers are created in Partenaires, and the app copies them to Catalogue and Réservation.
INSERT INTO partenaires.comptes (id, raison_sociale, email_contact, iban_masque) VALUES
  ('11111111-1111-1111-1111-111111111111', 'Gîtes du Vercors', 'contact@gites-vercors.example', 'FR76 **** 0189'),
  ('22222222-2222-2222-2222-222222222222', 'Breizh Aventures', 'resa@breizh-aventures.example', 'FR76 **** 4410')
ON CONFLICT (id) DO NOTHING;

INSERT INTO partenaires.offres (id, partenaire_id, type_offre, titre, ville, prix_nuit_ou_unite) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'HEBERGEMENT', 'Chalet familial avec vue', 'Villard-de-Lans', 140.00),
  ('aaaaaaaa-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'HEBERGEMENT', 'Studio cosy au pied des pistes', 'Autrans', 65.00),
  ('aaaaaaaa-0000-0000-0000-000000000003', '22222222-2222-2222-2222-222222222222', 'ACTIVITE', 'Sortie kayak guidée', 'Saint-Malo', 45.00)
ON CONFLICT (id) DO NOTHING;

INSERT INTO clients.utilisateurs (id, email, nom, telephone) VALUES
  ('cccccccc-0000-0000-0000-000000000001', 'camille.martin@example.com', 'Camille Martin', '+33600000001')
ON CONFLICT (id) DO NOTHING;
