import type { Metadata } from "next";
import Partenaires from "@/app/client/partenaire/partenaires";

export const metadata: Metadata = { title: "Partenaires" };

export default function Page() {
  return <Partenaires />;
}
