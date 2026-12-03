"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Offre } from "@/modules/catalogue";
import type { Reservation, StatutReservation } from "@/modules/reservation";
import {
  Annonce, btnDanger, btnPrimaire, btnSecondaire, carte, Chargement, Dialogue, ErreurChargement, Reserve, Titre, Vide,
  type Message,
} from "@/app/client/components/ui";
import { envoyer, lire, messageErreur, payer } from "@/app/client/lib/api";
import { compteARebours, debutSejour, euros, jour, jourParis, pluriel } from "@/app/client/lib/format";
import { useRessource } from "@/app/client/lib/useRessource";

interface Ligne {
  r: Reservation;
  offre: Offre | null;
}

const STATUTS: Record<StatutReservation, { texte: string; classe: string }> = {
  EN_ATTENTE: { texte: "À payer", classe: "bg-amber-100 text-amber-800" },
  CONFIRMEE: { texte: "Confirmée", classe: "bg-green-100 text-green-800" },
  EXPIREE: { texte: "Expirée", classe: "bg-gray-200 text-gray-700" },
  ANNULEE: { texte: "Annulée", classe: "bg-gray-200 text-gray-700" },
};

const H48 = 48 * 3_600_000;
const H24 = 24 * 3_600_000;

/** Bookings only hold the offer's id. Offers are read one by one because /offres hides withdrawn ones. */
async function chargerLignes(chemin: string, signal: AbortSignal): Promise<Ligne[]> {
  const reservations = await lire<Reservation[]>(chemin, signal);
  const ids = [...new Set(reservations.map((r) => r.offreId))];
  const offres = new Map(
    await Promise.all(ids.map(async (id) => [id, await lire<Offre>(`/offres/${id}`, signal).catch(() => null)] as const)),
  );
  return reservations.map((r) => ({ r, offre: offres.get(r.offreId) ?? null }));
}

function Carte({
  ligne: { r, offre },
  maintenant,
  occupe,
  onPayer,
  onAnnuler,
}: {
  ligne: Ligne;
  maintenant: number;
  occupe: boolean;
  onPayer: () => void;
  onAnnuler: () => void;
}) {
  const reste = Date.parse(r.expireLe) - maintenant;
  const statut: StatutReservation = r.statut === "EN_ATTENTE" && reste <= 0 ? "EXPIREE" : r.statut;
  const annulable = (statut === "EN_ATTENTE" || statut === "CONFIRMEE") && maintenant < debutSejour(r.dateDebut);
  const activite = offre?.type === "ACTIVITE";

  return (
    <li className={`${carte} p-4 sm:p-5`}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h3 className="font-semibold break-words text-gray-900">{offre?.titre ?? "Offre indisponible"}</h3>
          <p className="mt-0.5 text-sm text-gray-600">
            {offre && `${offre.ville}, `}
            {activite ? `le ${jour(r.dateDebut)}` : `du ${jour(r.dateDebut)} au ${jour(r.dateFin)} (${pluriel(r.nuits, "nuit")})`}
          </p>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${STATUTS[statut].classe}`}>{STATUTS[statut].texte}</span>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <strong className="text-lg tabular-nums">{euros(r.montantTotal)}</strong>
          {statut === "EN_ATTENTE" && (
            <p className="text-sm text-amber-800 tabular-nums">Dates gardées encore {compteARebours(reste)}</p>
          )}
          {r.penaliteAnnulation > 0 && <p className="text-sm text-gray-600">Pénalité retenue : {euros(r.penaliteAnnulation)}</p>}
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          {annulable && (
            <button type="button" disabled={occupe} onClick={onAnnuler} className={`${btnSecondaire} flex-1`}>
              Annuler
            </button>
          )}
          {statut === "EN_ATTENTE" && (
            <button type="button" disabled={occupe} onClick={onPayer} className={`${btnPrimaire} flex-1`}>
              {occupe ? "Un instant…" : "Payer"}
            </button>
          )}
        </div>
      </div>
    </li>
  );
}

/** What cancelling costs (R4). An estimate: the API decides at the moment of the cancellation. */
function ConfirmerAnnulation({
  ligne: { r, offre },
  maintenant,
  occupe,
  onFermer,
  onConfirmer,
}: {
  ligne: Ligne;
  maintenant: number;
  occupe: boolean;
  onFermer: () => void;
  onConfirmer: () => void;
}) {
  const payee = r.statut === "CONFIRMEE";
  const delai = debutSejour(r.dateDebut) - maintenant;
  const taux = !payee || delai > H48 ? 0 : delai > H24 ? 50 : 100;
  const totalCentimes = Math.round(r.montantTotal * 100);
  const penaliteCentimes = Math.round((totalCentimes * taux) / 100);
  const penalite = penaliteCentimes / 100;
  return (
    <Dialogue titre="Annuler cette réservation ?" onFermer={onFermer}>
      <p className="font-medium">{offre?.titre ?? "Offre indisponible"}</p>
      <p className="mt-2 text-sm text-gray-700">
        {!payee && "Vous n’avez pas encore payé : l’annulation est gratuite."}
        {payee && taux === 0 && `Début dans plus de 48 h : vous serez remboursé de ${euros(r.montantTotal)}.`}
        {payee && taux > 0 &&
          `Une pénalité de ${euros(penalite)} (${taux} %) est retenue. Vous serez remboursé de ${euros((totalCentimes - penaliteCentimes) / 100)}.`}
      </p>
      {payee && <p className="mt-2 text-sm text-gray-600">Montants estimés : les frais définitifs sont calculés lors de l’annulation.</p>}
      <div className="mt-6 flex gap-3">
        <button type="button" onClick={onFermer} className={`${btnSecondaire} flex-1`}>
          Garder
        </button>
        <button type="button" disabled={occupe} onClick={onConfirmer} className={`${btnDanger} flex-1`}>
          {occupe ? "Annulation…" : "Annuler la réservation"}
        </button>
      </div>
    </Dialogue>
  );
}

function Liste({ lignes, recharger }: { lignes: Ligne[]; recharger: () => void }) {
  const [maintenant, setMaintenant] = useState(() => Date.now());
  const [occupe, setOccupe] = useState<string | null>(null);
  const [aAnnuler, setAAnnuler] = useState<Ligne | null>(null);
  const [message, setMessage] = useState<Message | null>(null);

  useEffect(() => {
    const t = setInterval(() => setMaintenant(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  async function payerLigne({ r }: Ligne) {
    setOccupe(r.id);
    setMessage(null);
    try {
      const { paiement } = await payer(r.id);
      setMessage(
        paiement.statut === "SUCCES"
          ? { type: "succes", texte: "Paiement accepté, votre réservation est confirmée." }
          : { type: "erreur", texte: paiement.motif },
      );
    } catch (err) {
      setMessage({ type: "erreur", texte: messageErreur(err) });
    }
    setOccupe(null);
    recharger();
  }

  async function annulerLigne({ r }: Ligne) {
    setOccupe(r.id);
    setMessage(null);
    try {
      await envoyer<Reservation>(`/reservations/${r.id}/annulation`);
      setMessage({ type: "succes", texte: "Réservation annulée." });
    } catch (err) {
      setMessage({ type: "erreur", texte: messageErreur(err) });
    }
    setOccupe(null);
    setAAnnuler(null);
    recharger();
  }

  const aujourdhui = jourParis(maintenant);
  const aPayer = (l: Ligne) => l.r.statut === "EN_ATTENTE" && Date.parse(l.r.expireLe) > maintenant;
  const aVenir = (l: Ligne) => l.r.statut === "CONFIRMEE" && l.r.dateFin >= aujourdhui;
  const groupes = [
    { titre: "À payer", lignes: lignes.filter(aPayer) },
    { titre: "À venir", lignes: lignes.filter(aVenir).sort((a, b) => a.r.dateDebut.localeCompare(b.r.dateDebut)) },
    { titre: "Historique", lignes: lignes.filter((l) => !aPayer(l) && !aVenir(l)) },
  ].filter((g) => g.lignes.length > 0);

  return (
    <>
      <div className="space-y-8">
        {groupes.map((g) => (
          <section key={g.titre}>
            <h2 className="mb-3 text-lg font-semibold">{g.titre}</h2>
            {g.titre === "À payer" && (
              <p className="mb-3 text-sm text-gray-600">Paiement simulé : aucune carte n’est demandée.</p>
            )}
            <ul className="space-y-3">
              {g.lignes.map((l) => (
                <Carte
                  key={l.r.id}
                  ligne={l}
                  maintenant={maintenant}
                  occupe={occupe === l.r.id}
                  onPayer={() => payerLigne(l)}
                  onAnnuler={() => setAAnnuler(l)}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>
      {aAnnuler && (
        <ConfirmerAnnulation
          ligne={aAnnuler}
          maintenant={maintenant}
          occupe={occupe === aAnnuler.r.id}
          onFermer={() => setAAnnuler(null)}
          onConfirmer={() => annulerLigne(aAnnuler)}
        />
      )}
      <Annonce message={message} onFermer={() => setMessage(null)} />
    </>
  );
}

function MesReservations({ clientId }: { clientId: string }) {
  const { data, erreur, recharger } = useRessource(`/clients/${clientId}/reservations`, chargerLignes);
  return (
    <>
      {erreur && <ErreurChargement message={erreur} onReessayer={recharger} />}
      {!data && !erreur && <Chargement />}
      {data?.length === 0 && (
        <Vide titre="Aucune réservation pour le moment">
          <Link href="/" className={`${btnPrimaire} mt-3`}>
            Voir les offres
          </Link>
        </Vide>
      )}
      {data && data.length > 0 && <Liste lignes={data} recharger={recharger} />}
    </>
  );
}

export default function Reservations() {
  return (
    <div className="mx-auto max-w-3xl">
      <Titre>Mes réservations</Titre>
      <Reserve role="client">{(s) => <MesReservations key={s.id} clientId={s.id} />}</Reserve>
    </div>
  );
}
