import type { Metadata } from "next";
import Notifications from "@/app/client/notifications/notifications";

export const metadata: Metadata = { title: "Notifications" };

export default function Page() {
  return <Notifications />;
}
