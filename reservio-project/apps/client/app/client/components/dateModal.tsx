"use client";

import type { FormEvent } from "react";
import type { Offre } from "@/app/client/models";
import { useBookingController } from "@/app/client/controllers/bookingController";
import { ajouterJours, euros, jourParis, pluriel } from "@/app/client/lib/format";
import { btnPrimaire, btnSecondaire, Champ, champ, Dialogue, Erreur } from "./ui";

/** Booking form. An activity takes one day, a stay takes an arrival and a departure. */
export default function DateModal({
  offre,
  clientId,
  onFermer,
  onReserve,
}: {
  offre: Offre;
  clientId: string;
  onFermer: () => void;
  onReserve: () => void;
}) {
  const { sejour, debut, fin, nuits, nuitsMax, valide, erreur, occupe, changerDebut, setFin, reserver } =
    useBookingController(offre, clientId);

  async function valider(e: FormEvent) {
    e.preventDefault();
    if (!valide) return;
    const succes = await reserver();
    if (succes) onReserve();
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
                max={debut ? ajouterJours(debut, nuitsMax) : undefined}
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
