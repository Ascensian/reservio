/** Outgoing port toward the external messaging service (email/SMS: Brevo, SendGrid, ...). */
export interface MessageriePort {
  envoyer(message: { destinataire: string; sujet: string; corps: string }): Promise<{ messageId: string }>;
}
