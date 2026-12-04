import type { Envoi } from "@/app/client/models";
import { lire } from "./httpRepository";

export const listerNotifications = (clientId: string, signal?: AbortSignal) =>
  lire<Envoi[]>(`/clients/${clientId}/notifications`, signal);
