// INTERNAL to the Notifications module.
import { singleton } from "../shared/kernel";
import type { MessageriePort } from "./ports";

export interface NotificationRecord {
  id: string;
  evenement: string;
  canal: "EMAIL";
  destinataire: string;
  sujet: string;
  corps: string;
  statut: "ENVOYEE" | "ECHEC";
  messageId?: string;
  erreur?: string;
  creeLe: string;
}

export const notificationsTable = singleton("notifications.notifications", () => new Map<string, NotificationRecord>());
export const deps = singleton("notifications.deps", () => ({ messagerie: null as MessageriePort | null }));
