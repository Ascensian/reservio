-- Une fermeture de démonstration : le chalet est en travaux la première semaine de mars 2027.
INSERT INTO pms.fermetures (id, offre_id, partenaire_id, date_debut, date_fin, motif) VALUES
  ('f0000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
   '2027-03-01', '2027-03-08', 'Travaux de rénovation')
ON CONFLICT (id) DO NOTHING;
