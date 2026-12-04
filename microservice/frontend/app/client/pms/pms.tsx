"use client";

import { useState, type FormEvent } from "react";
import {
  Annonce, btnPrimaire, btnSecondaire, carte, Champ, champ, Chargement, Erreur, ErreurChargement, Reserve, Titre, Vide,
  type Message,
} from "@/app/client/components/ui";
import { envoyer, messageErreur, supprimer } from "@/app/client/lib/api";
import { ajouterJours, euros, jour, jourParis } from "@/app/client/lib/format";
import type { Fermeture, Offre, Planning, Sejour, StatutSejour, TableauDeBordPms } from "@/app/client/lib/types";
import { useRessource } from "@/app/client/lib/useRessource";

const STATUTS: Record<StatutSejour, { texte: string; classe: string }> = {
  PREVU: { texte: "Prévu", classe: "bg-amber-100 text-amber-800" },
  ARRIVE: { texte: "Sur place", classe: "bg-green-100 text-green-800" },
  PARTI: { texte: "Parti", classe: "bg-gray-200 text-gray-700" },
  ANNULE: { texte: "Annulé", classe: "bg-gray-200 text-gray-700" },
};

function Indicateurs({ t }: { t: TableauDeBordPms | undefined }) {
  const cases: [string, string][] = [
    ["Arrivées du jour", t ? String(t.arriveesDuJour) : "…"],
    ["Départs du jour", t ? String(t.departsDuJour) : "…"],
    ["Séjours en cours", t ? String(t.sejoursEnCours) : "…"],
    ["Nuits réservées (30 j)", t ? String(t.nuitsReservees30Jours) : "…"],
    ["Chiffre d’affaires (30 j)", t ? euros(t.chiffreAffaires30Jours) : "…"],
  ];
  return (
    <dl className={`${carte} mb-8 grid gap-4 p-5 sm:grid-cols-3 lg:grid-cols-5`}>
      {cases.map(([k, v]) => (
        <div key={k}>
          <dt className="text-sm text-gray-600">{k}</dt>
          <dd className="text-xl font-semibold tabular-nums">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function NouvelleFermeture({ offres, onCreee }: { offres: Offre[]; onCreee: () => void }) {
  const [offreId, setOffreId] = useState(offres[0]?.id ?? "");
  const [debut, setDebut] = useState("");
  const [fin, setFin] = useState("");
  const [motif, setMotif] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);

  async function valider(e: FormEvent) {
    e.preventDefault();
    setErreur(null);
    setOccupe(true);
    try {
      await envoyer<Fermeture>("/pms/fermetures", { offreId, dateDebut: debut, dateFin: fin, motif });
      setDebut("");
      setFin("");
      setMotif("");
      onCreee();
    } catch (err) {
      setErreur(messageErreur(err));
    }
    setOccupe(false);
  }

  if (offres.length === 0) return <Vide titre="Publiez d’abord une offre">Les fermetures portent sur une de vos offres.</Vide>;
  return (
    <form onSubmit={valider} className={`${carte} space-y-4 p-5`}>
      <h2 className="text-lg font-semibold">Fermer des dates</h2>
      <p className="text-sm text-gray-600">Travaux, usage personnel… Ces dates ne seront plus réservables.</p>
      <Champ label="Offre">
        <select value={offreId} onChange={(e) => setOffreId(e.target.value)} className={champ}>
          {offres.map((o) => (
            <option key={o.id} value={o.id}>
              {o.titre}
            </option>
          ))}
        </select>
      </Champ>
      <div className="grid gap-4 min-[26rem]:grid-cols-2">
        <Champ label="Du">
          <input type="date" required min={jourParis()} value={debut} onChange={(e) => setDebut(e.target.value)} className={champ} />
        </Champ>
        <Champ label="Au (exclu)">
          <input type="date" required min={ajouterJours(debut || jourParis(), 1)} value={fin} onChange={(e) => setFin(e.target.value)} className={champ} />
        </Champ>
      </div>
      <Champ label="Motif">
        <input value={motif} onChange={(e) => setMotif(e.target.value)} placeholder="Travaux" className={champ} />
      </Champ>
      {erreur && <Erreur>{erreur}</Erreur>}
      <button type="submit" disabled={occupe} className={`${btnPrimaire} w-full`}>
        {occupe ? "Enregistrement…" : "Fermer ces dates"}
      </button>
    </form>
  );
}

function LigneSejour({ s, onAction, occupe }: { s: Sejour; onAction: (action: "arrivee" | "depart") => void; occupe: boolean }) {
  const aujourdhui = jourParis();
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 p-4">
      <div className="min-w-0">
        <p className="font-medium break-words">{s.offreTitre}</p>
        <p className="text-sm text-gray-600 tabular-nums">
          Du {jour(s.dateDebut)} au {jour(s.dateFin)} · {euros(s.montant)} · client {s.clientId.slice(0, 8)}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${STATUTS[s.statut].classe}`}>{STATUTS[s.statut].texte}</span>
        {s.statut === "PREVU" && s.dateDebut <= aujourdhui && (
          <button type="button" disabled={occupe} onClick={() => onAction("arrivee")} className={btnPrimaire}>
            Arrivée
          </button>
        )}
        {s.statut === "ARRIVE" && (
          <button type="button" disabled={occupe} onClick={() => onAction("depart")} className={btnSecondaire}>
            Départ
          </button>
        )}
      </div>
    </li>
  );
}

function Planifier() {
  const [du] = useState(() => jourParis());
  const au = ajouterJours(du, 120);
  const tableau = useRessource<TableauDeBordPms>("/pms/tableau-de-bord");
  const planning = useRessource<Planning>(`/pms/planning?du=${du}&au=${au}`);
  const offres = useRessource<Offre[]>("/offres/mes-offres");
  const [occupe, setOccupe] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);

  const tout = () => {
    tableau.recharger();
    planning.recharger();
  };
  const erreur = tableau.erreur ?? planning.erreur ?? offres.erreur;
  const titres = new Map(offres.data?.map((o) => [o.id, o.titre]));

  async function agir(s: Sejour, action: "arrivee" | "depart") {
    setOccupe(true);
    try {
      await envoyer(`/pms/sejours/${s.reservationId}/${action}`);
      setMessage({ type: "succes", texte: action === "arrivee" ? "Arrivée enregistrée." : "Départ enregistré." });
    } catch (err) {
      setMessage({ type: "erreur", texte: messageErreur(err) });
    }
    setOccupe(false);
    tout();
  }

  async function rouvrir(f: Fermeture) {
    setOccupe(true);
    try {
      await supprimer(`/pms/fermetures/${f.id}`);
      setMessage({ type: "succes", texte: "Dates rouvertes à la réservation." });
    } catch (err) {
      setMessage({ type: "erreur", texte: messageErreur(err) });
    }
    setOccupe(false);
    planning.recharger();
  }

  return (
    <>
      {erreur && <ErreurChargement message={erreur} onReessayer={tout} />}
      <Indicateurs t={tableau.data} />
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="lg:order-last">
          {offres.data ? (
            <NouvelleFermeture
              offres={offres.data.filter((o) => o.actif)}
              onCreee={() => {
                setMessage({ type: "succes", texte: "Dates fermées." });
                planning.recharger();
              }}
            />
          ) : (
            <Chargement lignes={1} />
          )}
        </div>
        <div className="min-w-0 space-y-8">
          <section>
            <h2 className="mb-3 text-lg font-semibold">Séjours des 120 prochains jours</h2>
            {!planning.data && !planning.erreur && <Chargement lignes={2} />}
            {planning.data?.sejours.length === 0 && <Vide titre="Aucun séjour confirmé">Ils apparaissent dès qu’un client a payé.</Vide>}
            {planning.data && planning.data.sejours.length > 0 && (
              <ul className={`${carte} divide-y divide-gray-200`}>
                {planning.data.sejours.map((s) => (
                  <LigneSejour key={s.reservationId} s={s} occupe={occupe} onAction={(a) => agir(s, a)} />
                ))}
              </ul>
            )}
          </section>
          <section>
            <h2 className="mb-3 text-lg font-semibold">Fermetures</h2>
            {planning.data?.fermetures.length === 0 && <Vide titre="Aucune fermeture" />}
            {planning.data && planning.data.fermetures.length > 0 && (
              <ul className={`${carte} divide-y divide-gray-200`}>
                {planning.data.fermetures.map((f) => (
                  <li key={f.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <p className="font-medium break-words">{titres.get(f.offreId) ?? "Offre"}</p>
                      <p className="text-sm text-gray-600">
                        {f.motif} · du {jour(f.dateDebut)} au {jour(f.dateFin)} (exclu)
                      </p>
                    </div>
                    <button type="button" disabled={occupe} onClick={() => rouvrir(f)} className={btnSecondaire}>
                      Rouvrir
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
      <Annonce message={message} onFermer={() => setMessage(null)} />
    </>
  );
}

export default function Pms() {
  return (
    <>
      <Titre sousTitre="Property Management System : exploitation de vos biens au quotidien.">Planning PMS</Titre>
      <Reserve role="partenaire">{(s) => <Planifier key={s.id} />}</Reserve>
    </>
  );
}
