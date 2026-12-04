"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ApiErreur, envoyer, messageErreur } from "@/app/client/lib/api";
import type { Auth } from "@/app/client/lib/jetons";
import { ouvrirSession } from "./store";

/** À l'inscription seulement : le rôle d'un compte existant vient du jeton Keycloak. */
type Role = "client" | "partenaire";

const ACCUEIL = { client: "/", partenaire: "/client/partenaire", admin: "/client/admin" } as const;
import { btnPrimaire, carte, Champ, champ, Choix, Erreur, Titre } from "./ui";

export default function LoginScreen() {
  const router = useRouter();
  const [role, setRole] = useState<Role>("client");
  const [inscription, setInscription] = useState(false);
  const [nom, setNom] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [telephone, setTelephone] = useState("");
  const [iban, setIban] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);

  async function valider(e: FormEvent) {
    e.preventDefault();
    setErreur(null);
    setOccupe(true);
    try {
      // V2 : l'inscription crée le compte Keycloak (et le profil) dans le microservice du rôle choisi.
      if (inscription) {
        await envoyer(
          role === "client" ? "/clients/inscription" : "/partenaires/inscription",
          role === "client" ? { nom, email, password, ...(telephone && { telephone }) } : { nom, email, password, ...(iban && { iban }) },
        );
      }
      const auth = await envoyer<Auth>("/auth/connexion", { email, password });
      ouvrirSession(auth);
      // Next.js keeps this page in memory: clear it for the next person.
      setNom("");
      setEmail("");
      setPassword("");
      setTelephone("");
      setIban("");
      setInscription(false);
      router.push(ACCUEIL[auth.session.role] ?? "/");
    } catch (err) {
      setErreur(
        err instanceof ApiErreur && err.code === "DOUBLON"
          ? "Un compte existe déjà avec cet email. Connectez-vous."
          : messageErreur(err),
      );
    } finally {
      setOccupe(false);
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <Titre>{inscription ? "Créer un compte" : "Connexion"}</Titre>
      <form onSubmit={valider} className={`${carte} space-y-4 p-5 sm:p-6`}>
        {inscription ? (
          <Choix
            label="Type de compte"
            valeur={role}
            options={[
              { valeur: "client", texte: "Client" },
              { valeur: "partenaire", texte: "Partenaire" },
            ]}
            onChange={(r) => {
              setRole(r);
              setErreur(null);
            }}
          />
        ) : (
          <p className="text-sm text-gray-600">
            Clients, partenaires et administrateurs utilisent le même formulaire : votre rôle vient de votre compte (Keycloak).
          </p>
        )}

        {inscription && (
          <Champ label={role === "client" ? "Nom" : "Raison sociale"}>
            <input required value={nom} onChange={(e) => setNom(e.target.value)} autoComplete={role === "client" ? "name" : "organization"} className={champ} />
          </Champ>
        )}
        <Champ label="Email">
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className={champ} />
        </Champ>
        <Champ label="Mot de passe" aide={inscription ? "Au moins 8 caractères et 72 octets maximum." : undefined}>
          <input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={inscription ? "new-password" : "current-password"} className={champ} />
        </Champ>
        {inscription && role === "client" && (
          <Champ label="Téléphone (facultatif)">
            <input type="tel" value={telephone} onChange={(e) => setTelephone(e.target.value)} autoComplete="tel" className={champ} />
          </Champ>
        )}
        {inscription && role === "partenaire" && (
          <Champ label="IBAN (facultatif)" aide="Seuls les 4 premiers et les 4 derniers caractères sont conservés.">
            <input value={iban} onChange={(e) => setIban(e.target.value)} autoComplete="off" className={champ} />
          </Champ>
        )}

        {erreur && <Erreur>{erreur}</Erreur>}

        <button type="submit" disabled={occupe} className={`${btnPrimaire} w-full`}>
          {occupe ? "Un instant…" : inscription ? "Créer mon compte" : "Se connecter"}
        </button>
      </form>

      <button
        type="button"
        onClick={() => {
          setInscription((v) => !v);
          setErreur(null);
        }}
        className="mt-3 min-h-11 w-full text-sm font-medium text-blue-700 hover:underline"
      >
        {inscription ? "J’ai déjà un compte" : "Pas encore de compte ? En créer un"}
      </button>
    </div>
  );
}
