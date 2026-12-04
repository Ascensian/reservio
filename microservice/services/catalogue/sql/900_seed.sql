-- Données de démonstration (mêmes identifiants qu'en V1). Rejouable.
INSERT INTO catalogue.offres (id, partenaire_id, type_offre, titre, ville, prix_nuit_ou_unite) VALUES
  ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'HEBERGEMENT', 'Chalet familial avec vue', 'Villard-de-Lans', 140.00),
  ('aaaaaaaa-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'HEBERGEMENT', 'Studio cosy au pied des pistes', 'Autrans', 65.00),
  ('aaaaaaaa-0000-0000-0000-000000000003', '22222222-2222-2222-2222-222222222222', 'ACTIVITE', 'Sortie kayak guidée', 'Saint-Malo', 45.00),
  ('aaaaaaaa-0000-0000-0000-000000000004', '22222222-2222-2222-2222-222222222222', 'HEBERGEMENT', 'Maison de pêcheur face à la mer', 'Saint-Malo', 110.00),
  ('aaaaaaaa-0000-0000-0000-000000000005', '11111111-1111-1111-1111-111111111111', 'ACTIVITE', 'Randonnée raquettes au coucher du soleil', 'Villard-de-Lans', 35.00)
ON CONFLICT (id) DO NOTHING;
