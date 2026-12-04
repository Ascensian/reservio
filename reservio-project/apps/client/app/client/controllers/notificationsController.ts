"use client";

import * as notificationService from "@/app/client/services/notificationService";
import { useResourceController } from "./useResourceController";

export function useNotificationsController(clientId: string) {
  return useResourceController(clientId, notificationService.listerNotifications);
}
