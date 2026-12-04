-- Base dédiée du microservice NOTIFICATIONS (notifications_db). Rejouable.
CREATE SCHEMA IF NOT EXISTS notifications;

CREATE TABLE IF NOT EXISTS notifications.historique_envois (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    destinataire_id UUID NOT NULL,
    canal TEXT NOT NULL CHECK (canal IN ('EMAIL', 'SMS')),
    evenement_source TEXT NOT NULL,     -- ex. 'ReservationConfirmee'
    evenement_id UUID,                  -- V2 : identifiant du message RabbitMQ (un événement rejoué n'envoie pas deux fois)
    sujet TEXT,
    statut_envoi TEXT NOT NULL DEFAULT 'ENVOYE',
    cree_le TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_historique_destinataire ON notifications.historique_envois (destinataire_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_historique_evenement ON notifications.historique_envois (evenement_id, destinataire_id)
    WHERE statut_envoi = 'ENVOYE';
