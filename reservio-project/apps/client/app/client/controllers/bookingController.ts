"use client";

import { useState } from "react";
import type { Offre } from "@/app/client/models";
import { ajouterJours, joursEntre } from "@/app/client/lib/format";
import { messageErreur } from "@/app/client/models/apiError";
import * as reservationService from "@/app/client/services/reservationService";

const NUITS_MAX = 30;

export function useBookingController(offre: Offre, clientId: string) {
  const sejour = offre.type === "HEBERGEMENT";
  const [debut, setDebut] = useState("");
  const [fin, setFin] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  const nuits = !debut ? 0 : !sejour ? 1 : fin ? joursEntre(debut, fin) : 0;
  const valide = nuits >= 1 && nuits <= NUITS_MAX;

  function changerDebut(valeur: string) {
    setDebut(valeur);
    if (valeur && fin && fin <= valeur) setFin(ajouterJours(valeur, 1));
  }

  async function reserver() {
    if (!valide) return false;
    setErreur(null);
    setOccupe(true);
    try {
      await reservationService.creerReservation({
        clientId,
        offreId: offre.id,
        dateDebut: debut,
        ...(sejour && { dateFin: fin }),
      });
      return true;
    } catch (err) {
      setErreur(messageErreur(err));
      return false;
    } finally {
      setOccupe(false);
    }
  }

  return {
    sejour,
    debut,
    fin,
    nuits,
    nuitsMax: NUITS_MAX,
    valide,
    erreur,
    occupe,
    changerDebut,
    setFin,
    reserver,
  };
}
