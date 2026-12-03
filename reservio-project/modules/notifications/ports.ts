/** Outgoing port toward the external messaging service (Brevo). */
export interface MessageriePort {
  envoyer(message: { canal: "EMAIL" | "SMS"; destinataire: string; sujet: string; corps: string }): Promise<void>;
}
