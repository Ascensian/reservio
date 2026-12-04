"use client";

import type { FormEvent } from "react";
import { useAuthController } from "@/app/client/controllers/authController";
import { btnPrimaire, carte, Champ, champ, Choix, Erreur, Titre } from "./ui";

export default function LoginScreen() {
  const {
    role, inscription, nom, email, password, telephone, iban, erreur, occupe,
    setNom, setEmail, setPassword, setTelephone, setIban, changerRole, basculerMode, soumettre,
  } = useAuthController();

  async function valider(e: FormEvent) {
    e.preventDefault();
    await soumettre();
  }

  return (
    <div className="mx-auto max-w-md">
      <Titre>{inscription ? "Créer un compte" : "Connexion"}</Titre>
      <form onSubmit={valider} className={`${carte} space-y-4 p-5 sm:p-6`}>
        <Choix
          label="Type de compte"
          valeur={role}
          options={[
            { valeur: "client", texte: "Client" },
            { valeur: "partenaire", texte: "Partenaire" },
          ]}
          onChange={changerRole}
        />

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
        onClick={basculerMode}
        className="mt-3 min-h-11 w-full text-sm font-medium text-blue-700 hover:underline"
      >
        {inscription ? "J’ai déjà un compte" : "Pas encore de compte ? En créer un"}
      </button>
    </div>
  );
}
