<<<<<<< HEAD
'use client'

import { useState, FormEvent } from 'react'

export interface CatalogItem {
  id: number
  title: string
  category: string
  price: number
  partnerId: number
}

interface DateModalProps {
  item: CatalogItem
  onClose: () => void
  onConfirm: (item: CatalogItem, date: string) => void
}

export default function DateModal ({
  item,
  onClose,
  onConfirm
}: DateModalProps) {
  const [selectedDate, setSelectedDate] = useState('')

  // Date du jour au format YYYY-MM-DD pour bloquer les dates passées
  const today = new Date().toISOString().split('T')[0]

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!selectedDate) return
    onConfirm(item, selectedDate)
  }

  return (
    <div className='fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4'>
      <div className='w-full max-w-md rounded-xl bg-white p-6 shadow-xl'>
        <div className='mb-4 flex items-center justify-between border-b pb-3'>
          <h3 className='text-lg font-semibold text-gray-900'>
            Réserver : {item.title}
          </h3>
          <button
            onClick={onClose}
            className='text-gray-400 hover:text-gray-700'
            aria-label='Fermer'
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className='space-y-4'>
          <div>
            <label
              htmlFor='reservation-date'
              className='mb-1 block text-sm font-medium text-gray-700'
            >
              Choisissez une date
            </label>
            <input
              id='reservation-date'
              type='date'
              min={today}
              value={selectedDate}
              onChange={e => setSelectedDate(e.target.value)}
              required
              className='w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500'
            />
          </div>

          <div className='flex justify-end gap-3 pt-2'>
            <button
              type='button'
              onClick={onClose}
              className='rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50'
            >
              Annuler
            </button>
            <button
              type='submit'
              disabled={!selectedDate}
              className='rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-300'
            >
              Envoyer
            </button>
          </div>
        </form>
      </div>
    </div>
  )
=======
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
  clientId,
  onFermer,
  onReserve,
}: {
  offre: Offre;
  clientId: string;
  onFermer: () => void;
  onReserve: () => void;
}) {
  const sejour = offre.type === "HEBERGEMENT";
  const [debut, setDebut] = useState("");
  const [fin, setFin] = useState("");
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
        clientId,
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
>>>>>>> pvst
}
