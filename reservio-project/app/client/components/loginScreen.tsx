"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ApiErreur, envoyer, messageErreur } from "@/app/client/lib/api";
import { seConnecter, type Role } from "./store";
import { btnPrimaire, carte, Champ, champ, Choix, Erreur, Titre } from "./ui";

interface Formulaire {
  nom: string;
  email: string;
  motDePasse: string;
  telephone: string;
  iban: string;
}

const inscrire = (role: Role, { nom, email, motDePasse, telephone, iban }: Formulaire) =>
  role === "client"
    ? envoyer("/clients", { nom, email, motDePasse, telephone: telephone || undefined })
    : envoyer("/partenaires", { raisonSociale: nom, emailContact: email, motDePasse, iban: iban || undefined });

export default function LoginScreen() {
  const router = useRouter();
  const [role, setRole] = useState<Role>("client");
  const [inscription, setInscription] = useState(false);
  const [nom, setNom] = useState("");
  const [email, setEmail] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [telephone, setTelephone] = useState("");
  const [iban, setIban] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);

  async function valider(e: FormEvent) {
    e.preventDefault();
    setErreur(null);
    setOccupe(true);
    try {
      if (inscription) {
        await inscrire(role, { nom, email, motDePasse, telephone, iban });
        setInscription(false); // the account exists: if the login below fails, the form is ready to try it again
      }
      const session = await seConnecter(email, motDePasse);
      // Next.js keeps this page in memory: clear it for the next person.
      setNom("");
      setEmail("");
      setMotDePasse("");
      setTelephone("");
      setIban("");
      router.push(session.role === "client" ? "/" : "/client/partenaire");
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
        {inscription && (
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
        )}

        {inscription && (
          <Champ label={role === "client" ? "Nom" : "Raison sociale"}>
            <input required value={nom} onChange={(e) => setNom(e.target.value)} autoComplete={role === "client" ? "name" : "organization"} className={champ} />
          </Champ>
        )}
        <Champ label="Email">
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className={champ} />
        </Champ>
        <Champ label="Mot de passe" aide={inscription ? "8 caractères minimum." : undefined}>
          <input
            type="password"
            required
            minLength={inscription ? 8 : undefined}
            value={motDePasse}
            onChange={(e) => setMotDePasse(e.target.value)}
            autoComplete={inscription ? "new-password" : "current-password"}
            className={champ}
          />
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
