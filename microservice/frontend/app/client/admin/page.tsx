import type { Metadata } from "next";
import Admin from "@/app/client/admin/admin";

export const metadata: Metadata = { title: "Administration" };

export default function Page() {
  return <Admin />;
}
