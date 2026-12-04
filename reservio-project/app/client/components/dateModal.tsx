"use client";

import { useState, type FormEvent } from "react";
import type { Offre } from "@/modules/catalogue";
import type { Reservation } from "@/modules/reservation";
import { envoyer, messageErreur } from "@/app/client/lib/api";
import { ajouterJours, euros, jourParis, joursEntre, pluriel } from "@/app/client/lib/format";
import { btnPrimaire, btnSecondaire, Champ, champ, Dialogue, Erreur } from "./ui";

/** Same limit as DUREE_MAX_NUITS in modules/reservation (the API checks it again). */
const NUITS_MAX = 30;

/** Booking form. An activity takes one day, a stay takes an arrival and a departure. */
export default function DateModal({
  offre,
  dates,
  onFermer,
  onReserve,
}: {
  offre: Offre;
  /** Dates of the search, to start with. */
  dates: { dateDebut: string; dateFin: string };
  onFermer: () => void;
  onReserve: () => void;
}) {
  const sejour = offre.type === "HEBERGEMENT";
  const [debut, setDebut] = useState(dates.dateDebut);
  const [fin, setFin] = useState(dates.dateFin);
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);

  const nuits = !debut ? 0 : !sejour ? 1 : fin ? joursEntre(debut, fin) : 0;
  const valide = nuits >= 1 && nuits <= NUITS_MAX;

  function changerDebut(v: string) {
    setDebut(v);
    if (v && fin && fin <= v) setFin(ajouterJours(v, 1));
  }

  async function valider(e: FormEvent) {
    e.preventDefault();
    if (!valide) return;
    setErreur(null);
    setOccupe(true);
    try {
      await envoyer<Reservation>("/reservations", {
        offreId: offre.id,
        dateDebut: debut,
        ...(sejour && { dateFin: fin }),
      });
      onReserve();
    } catch (err) {
      setErreur(messageErreur(err));
      setOccupe(false);
    }
  }

  return (
    <Dialogue titre={offre.titre} onFermer={onFermer}>
      <form onSubmit={valider} className="space-y-4">
        <div className={sejour ? "grid gap-4 min-[26rem]:grid-cols-2" : ""}>
          <Champ label={sejour ? "Arrivée" : "Date"}>
            <input type="date" required min={jourParis()} value={debut} onChange={(e) => changerDebut(e.target.value)} className={champ} />
          </Champ>
          {sejour && (
            <Champ label="Départ">
              <input
                type="date"
                required
                min={ajouterJours(debut || jourParis(), 1)}
                max={debut ? ajouterJours(debut, NUITS_MAX) : undefined}
                value={fin}
                onChange={(e) => setFin(e.target.value)}
                className={champ}
              />
            </Champ>
          )}
        </div>

        <div className="flex items-baseline justify-between gap-3 border-t pt-4">
          <span className="text-sm text-gray-600">
            {euros(offre.prix)} {sejour ? (valide ? `× ${pluriel(nuits, "nuit")}` : "par nuit") : "l’activité"}
          </span>
          {valide && <strong className="text-xl tabular-nums">{euros(nuits * offre.prix)}</strong>}
        </div>

        {erreur && <Erreur>{erreur}</Erreur>}
        <p className="text-sm text-gray-600">Les dates vous sont gardées 15 minutes, le temps de payer.</p>

        <div className="flex gap-3">
          <button type="button" onClick={onFermer} className={`${btnSecondaire} flex-1`}>
            Retour
          </button>
          <button type="submit" disabled={!valide || occupe} className={`${btnPrimaire} flex-1`}>
            {occupe ? "Réservation…" : "Réserver"}
          </button>
        </div>
      </form>
    </Dialogue>
  );
}
