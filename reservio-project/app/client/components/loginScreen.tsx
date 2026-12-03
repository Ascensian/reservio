"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { Client } from "@/modules/clients";
import type { Partenaire } from "@/modules/partenaires";
import { ApiErreur, envoyer, messageErreur } from "@/app/server/lib/api";
import { ouvrirSession, type Role, type Session } from "./store";
import { btnPrimaire, carte, Champ, champ, Choix, Erreur, Titre } from "./ui";

/** Accounts created by supabase/seed.sql */
const COMPTES_DEMO: Record<Role, string> = {
  client: "camille.martin@example.com",
  partenaire: "contact@gites-vercors.example",
};

async function inscrire(role: Role, f: { nom: string; email: string; telephone: string; iban: string }): Promise<Session> {
  if (role === "client") {
    const c = await envoyer<Client>("/clients", { nom: f.nom, email: f.email, telephone: f.telephone || undefined });
    return { role, id: c.id, nom: c.nom, email: c.email };
  }
  const p = await envoyer<Partenaire>("/partenaires", { raisonSociale: f.nom, emailContact: f.email, iban: f.iban || undefined });
  return { role, id: p.id, nom: p.raisonSociale, email: p.emailContact };
}

export default function LoginScreen() {
  const router = useRouter();
  const [role, setRole] = useState<Role>("client");
  const [inscription, setInscription] = useState(false);
  const [nom, setNom] = useState("");
  const [email, setEmail] = useState("");
  const [telephone, setTelephone] = useState("");
  const [iban, setIban] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);

  async function valider(e: FormEvent) {
    e.preventDefault();
    setErreur(null);
    setOccupe(true);
    try {
      const session = inscription
        ? await inscrire(role, { nom, email, telephone, iban })
        : await envoyer<Session>("/connexion", { role, email });
      ouvrirSession(session);
      // Next.js keeps this page in memory: clear it for the next person.
      setNom("");
      setEmail("");
      setTelephone("");
      setIban("");
      setInscription(false);
      router.push(role === "client" ? "/" : "/client/partenaire");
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
      <p className="mb-4 rounded-lg bg-amber-100 px-3 py-2 text-sm text-amber-800">
        <strong>Version de démonstration.</strong> Aucun mot de passe n’est demandé : n’entrez pas de vraies données personnelles.
      </p>

      <form onSubmit={valider} className={`${carte} space-y-4 p-5 sm:p-6`}>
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

        {inscription && (
          <Champ label={role === "client" ? "Nom" : "Raison sociale"}>
            <input required value={nom} onChange={(e) => setNom(e.target.value)} autoComplete={role === "client" ? "name" : "organization"} className={champ} />
          </Champ>
        )}
        <Champ label="Email">
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className={champ} />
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
        {!inscription && (
          <button type="button" onClick={() => setEmail(COMPTES_DEMO[role])} className="min-h-11 w-full text-sm text-gray-700 hover:underline">
            Remplir avec le compte de démonstration
          </button>
        )}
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
