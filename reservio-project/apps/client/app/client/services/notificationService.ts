import * as notificationRepository from "@/app/client/repositories/notificationRepository";

export const listerNotifications = (clientId: string, signal?: AbortSignal) =>
  notificationRepository.listerNotifications(clientId, signal);
