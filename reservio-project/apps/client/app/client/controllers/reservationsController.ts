"use client";

import { useEffect, useState } from "react";
import type { MessageAction, ReservationLigne } from "@/app/client/models";
import { messageErreur } from "@/app/client/models/apiError";
import * as reservationService from "@/app/client/services/reservationService";
import { useResourceController } from "./useResourceController";

export function useReservationsController(clientId: string) {
  const resource = useResourceController(clientId, reservationService.listerAvecOffres);
  const [maintenant, setMaintenant] = useState(() => Date.now());
  const [occupe, setOccupe] = useState<string | null>(null);
  const [aAnnuler, setAAnnuler] = useState<ReservationLigne | null>(null);
  const [message, setMessage] = useState<MessageAction | null>(null);

  useEffect(() => {
    const intervalle = setInterval(() => setMaintenant(Date.now()), 1000);
    return () => clearInterval(intervalle);
  }, []);

  async function payer(ligne: ReservationLigne) {
    const id = ligne.reservation.id;
    setOccupe(id);
    setMessage(null);
    try {
      const { paiement } = await reservationService.payerReservation(id);
      setMessage(
        paiement.statut === "SUCCES"
          ? { type: "succes", texte: "Paiement accepté, votre réservation est confirmée." }
          : { type: "erreur", texte: paiement.motif },
      );
    } catch (err) {
      setMessage({ type: "erreur", texte: messageErreur(err) });
    } finally {
      setOccupe(null);
      resource.recharger();
    }
  }

  async function annuler(ligne: ReservationLigne) {
    setOccupe(ligne.reservation.id);
    setMessage(null);
    try {
      await reservationService.annulerReservation(ligne.reservation.id);
      setMessage({ type: "succes", texte: "Réservation annulée." });
    } catch (err) {
      setMessage({ type: "erreur", texte: messageErreur(err) });
    } finally {
      setOccupe(null);
      setAAnnuler(null);
      resource.recharger();
    }
  }

  return {
    ...resource,
    maintenant,
    occupe,
    aAnnuler,
    setAAnnuler,
    message,
    setMessage,
    payer,
    annuler,
  };
}
