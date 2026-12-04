"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Role } from "@/app/client/models";
import { ApiErreur, messageErreur } from "@/app/client/models/apiError";
import * as authService from "@/app/client/services/authService";
import { ouvrirSession } from "./sessionController";

export function useAuthController() {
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

  function changerRole(nouveauRole: Role) {
    setRole(nouveauRole);
    setErreur(null);
  }

  function basculerMode() {
    setInscription((actuel) => !actuel);
    setErreur(null);
  }

  async function soumettre() {
    setErreur(null);
    setOccupe(true);
    try {
      const session = inscription
        ? await authService.inscrire({ role, nom, email, password, telephone, iban })
        : await authService.connecter({ role, email, password });
      ouvrirSession(session);
      setNom("");
      setEmail("");
      setPassword("");
      setTelephone("");
      setIban("");
      setInscription(false);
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

  return {
    role,
    inscription,
    nom,
    email,
    password,
    telephone,
    iban,
    erreur,
    occupe,
    setNom,
    setEmail,
    setPassword,
    setTelephone,
    setIban,
    changerRole,
    basculerMode,
    soumettre,
  };
}
