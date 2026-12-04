import type { Metadata } from "next";
import EspacePartenaire from "@/app/client/partenaire/main";

export const metadata: Metadata = { title: "Espace partenaire" };

export default function Page() {
  return <EspacePartenaire />;
}
