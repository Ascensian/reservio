"use client";

import { useState } from "react";
import type { MessageAction, Offre, TypeOffre } from "@/app/client/models";
import { messageErreur } from "@/app/client/models/apiError";
import * as partenaireService from "@/app/client/services/partenaireService";
import { useResourceController } from "./useResourceController";

type DetailsOffre = { type: TypeOffre; titre: string; ville: string; prix: string };
type Publication = (details: DetailsOffre) => Promise<Offre | null>;

export function useNouvelleOffreController(publier: Publication) {
  const [type, setType] = useState<TypeOffre>("HEBERGEMENT");
  const [titre, setTitre] = useState("");
  const [ville, setVille] = useState("");
  const [prix, setPrix] = useState("");

  async function soumettre() {
    const offre = await publier({ type, titre, ville, prix });
    if (offre) {
      setTitre("");
      setVille("");
      setPrix("");
    }
  }

  return { type, titre, ville, prix, setType, setTitre, setVille, setPrix, soumettre };
}

export function usePartenaireController(id: string) {
  const compte = useResourceController(id, partenaireService.lireCompte);
  const offres = useResourceController(id, partenaireService.listerOffres);
  const reversements = useResourceController(id, partenaireService.listerReversements);
  const [publicationOccupee, setPublicationOccupee] = useState(false);
  const [retraitOccupe, setRetraitOccupe] = useState(false);
  const [erreurAction, setErreurAction] = useState<string | null>(null);
  const [message, setMessage] = useState<MessageAction | null>(null);
  const reversementsAVenir = partenaireService.totalReversementsAvenir(reversements.data);
  const erreur = compte.erreur ?? offres.erreur ?? reversements.erreur;

  function recharger() {
    compte.recharger();
    offres.recharger();
    reversements.recharger();
  }

  async function publier(details: { type: TypeOffre; titre: string; ville: string; prix: string }) {
    setErreurAction(null);
    setPublicationOccupee(true);
    try {
      const offre = await partenaireService.publierOffre(id, details);
      setMessage({ type: "succes", texte: `« ${offre.titre} » est au catalogue.` });
      offres.recharger();
      return offre;
    } catch (err) {
      setErreurAction(messageErreur(err));
      return null;
    } finally {
      setPublicationOccupee(false);
    }
  }

  async function retirer(offre: Offre) {
    setErreurAction(null);
    setRetraitOccupe(true);
    try {
      await partenaireService.retirerOffre(id, offre.id);
      setMessage({ type: "succes", texte: `« ${offre.titre} » n’est plus au catalogue.` });
    } catch (err) {
      setMessage({ type: "erreur", texte: messageErreur(err) });
    } finally {
      setRetraitOccupe(false);
      offres.recharger();
    }
  }

  return {
    compte,
    offres,
    reversements,
    reversementsAVenir,
    erreur,
    recharger,
    publicationOccupee,
    retraitOccupe,
    erreurAction,
    message,
    setMessage,
    publier,
    retirer,
  };
}
