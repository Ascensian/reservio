-- Profils de démonstration : mêmes identifiants que les comptes Keycloak du realm importé.
INSERT INTO clients.utilisateurs (id, email, nom, telephone) VALUES
  ('cccccccc-0000-0000-0000-000000000001', 'camille.martin@example.com', 'Camille Martin', '+33600000001'),
  ('cccccccc-0000-0000-0000-000000000002', 'leo.bernard@example.com', 'Léo Bernard', '+33600000002')
ON CONFLICT (id) DO NOTHING;
