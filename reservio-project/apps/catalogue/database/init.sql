CREATE TABLE IF NOT EXISTS offres (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    partenaire_id UUID NOT NULL,
    type_offre TEXT NOT NULL CHECK (type_offre IN ('HEBERGEMENT', 'ACTIVITE')),
    titre TEXT NOT NULL,
    ville TEXT NOT NULL,
    prix_nuit_ou_unite NUMERIC(10, 2) NOT NULL CHECK (prix_nuit_ou_unite >= 0),
    actif BOOLEAN NOT NULL DEFAULT TRUE,
    mis_a_jour_le TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_offres_ville_actif ON offres (ville, actif);
CREATE INDEX IF NOT EXISTS idx_offres_partenaire ON offres (partenaire_id);
