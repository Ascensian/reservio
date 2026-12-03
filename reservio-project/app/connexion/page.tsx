import type { Metadata } from "next";
import LoginScreen from "@/app/client/components/loginScreen";

export const metadata: Metadata = { title: "Connexion" };

export default function Page() {
  return <LoginScreen />;
}
