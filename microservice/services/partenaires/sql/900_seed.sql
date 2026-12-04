-- Profils de démonstration : mêmes identifiants que les comptes Keycloak du realm importé.
INSERT INTO partenaires.comptes (id, raison_sociale, email_contact, iban_masque) VALUES
  ('11111111-1111-1111-1111-111111111111', 'Gîtes du Vercors', 'contact@gites-vercors.example', 'FR76 **** 0189'),
  ('22222222-2222-2222-2222-222222222222', 'Breizh Aventures', 'resa@breizh-aventures.example', 'FR76 **** 4410')
ON CONFLICT (id) DO NOTHING;
