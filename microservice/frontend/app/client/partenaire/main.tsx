"use client";

import { useState, type FormEvent } from "react";
import type { Offre, TypeOffre } from "@/app/client/lib/types";
import type { Reversement } from "@/app/client/lib/types";
import type { Partenaire } from "@/app/client/lib/types";
import {
  Annonce, btnDanger, btnPrimaire, btnSecondaire, carte, Champ, champ, Chargement, Choix, Dialogue, Erreur, ErreurChargement,
  Reserve, Titre, Vide, type Message,
} from "@/app/client/components/ui";
import { envoyer, messageErreur, supprimer } from "@/app/client/lib/api";
import { euros, jour } from "@/app/client/lib/format";
import { useRessource } from "@/app/client/lib/useRessource";

function NouvelleOffre({ onPubliee }: { onPubliee: (o: Offre) => void }) {
  const [type, setType] = useState<TypeOffre>("HEBERGEMENT");
  const [titre, setTitre] = useState("");
  const [ville, setVille] = useState("");
  const [prix, setPrix] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);

  async function valider(e: FormEvent) {
    e.preventDefault();
    setErreur(null);
    setOccupe(true);
    try {
      const offre = await envoyer<Offre>("/offres", { type, titre, ville, prix: Number(prix) });
      setTitre("");
      setVille("");
      setPrix("");
      onPubliee(offre);
    } catch (err) {
      setErreur(messageErreur(err));
    }
    setOccupe(false);
  }

  return (
    <form onSubmit={valider} className={`${carte} space-y-4 p-5`}>
      <h2 className="text-lg font-semibold">Publier une offre</h2>
      <Choix<TypeOffre>
        label="Type d’offre"
        valeur={type}
        options={[
          { valeur: "HEBERGEMENT", texte: "Séjour" },
          { valeur: "ACTIVITE", texte: "Activité" },
        ]}
        onChange={setType}
      />
      <Champ label="Titre">
        <input required value={titre} onChange={(e) => setTitre(e.target.value)} className={champ} />
      </Champ>
      <Champ label="Ville">
        <input required value={ville} onChange={(e) => setVille(e.target.value)} className={champ} />
      </Champ>
      <Champ label={type === "HEBERGEMENT" ? "Prix par nuit (€)" : "Prix de l’activité (€)"}>
        <input type="number" inputMode="decimal" min="0" max="99999999" step="0.01" required value={prix} onChange={(e) => setPrix(e.target.value)} className={champ} />
      </Champ>
      {erreur && <Erreur>{erreur}</Erreur>}
      <button type="submit" disabled={occupe} className={`${btnPrimaire} w-full`}>
        {occupe ? "Publication…" : "Publier l’offre"}
      </button>
    </form>
  );
}

function Reversements({ liste }: { liste: Reversement[] }) {
  if (liste.length === 0) return <Vide titre="Aucun reversement">Ils apparaissent dès qu’un client a payé une réservation.</Vide>;
  return (
    <ul className={`${carte} divide-y divide-gray-200`}>
      {liste.map((v) => (
        <li key={v.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 p-4">
          <div>
            <p className="font-medium">
              {v.statut === "VERSE" ? "Versé" : "Prévu"} le {jour(v.datePrevueVirement)}
            </p>
            <p className="text-sm text-gray-600 tabular-nums">
              {euros(v.montantBrut)} moins {euros(v.commissionRetenue)} de commission
            </p>
          </div>
          <strong className="tabular-nums">{euros(v.montantNetPartenaire)}</strong>
        </li>
      ))}
    </ul>
  );
}

function Espace() {
  const compte = useRessource<Partenaire>("/partenaires/moi");
  const offres = useRessource<Offre[]>("/offres/mes-offres");
  const reversements = useRessource<Reversement[]>("/paiements/reversements");
  const [aRetirer, setARetirer] = useState<Offre | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);

  const erreur = compte.erreur ?? offres.erreur ?? reversements.erreur;
  const prevu = reversements.data?.filter((v) => v.statut === "PLANIFIE").reduce((s, v) => s + v.montantNetPartenaire, 0);

  async function retirer(o: Offre) {
    setOccupe(true);
    try {
      await supprimer<Offre>(`/offres/${o.id}`);
      setMessage({ type: "succes", texte: `« ${o.titre} » n’est plus au catalogue.` });
    } catch (err) {
      setMessage({ type: "erreur", texte: messageErreur(err) });
    }
    setOccupe(false);
    setARetirer(null);
    offres.recharger();
  }

  return (
    <>
      {erreur && (
        <ErreurChargement
          message={erreur}
          onReessayer={() => {
            compte.recharger();
            offres.recharger();
            reversements.recharger();
          }}
        />
      )}

      <dl className={`${carte} mb-8 grid gap-4 p-5 sm:grid-cols-3`}>
        <div>
          <dt className="text-sm text-gray-600">Reversements à venir</dt>
          <dd className="text-xl font-semibold tabular-nums">{prevu === undefined ? "…" : euros(prevu)}</dd>
        </div>
        <div>
          <dt className="text-sm text-gray-600">Commission Réservio</dt>
          <dd className="text-xl font-semibold tabular-nums">{compte.data ? `${compte.data.tauxCommission.toLocaleString("fr-FR")} %` : "…"}</dd>
        </div>
        <div>
          <dt className="text-sm text-gray-600">IBAN</dt>
          <dd className="text-xl font-semibold">{compte.data ? (compte.data.ibanMasque ?? "Non renseigné") : "…"}</dd>
        </div>
      </dl>

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="lg:order-last">
          <NouvelleOffre
            onPubliee={(o) => {
              setMessage({ type: "succes", texte: `« ${o.titre} » est au catalogue.` });
              offres.recharger();
            }}
          />
        </div>

        <div className="min-w-0 space-y-8">
          <section>
            <h2 className="mb-3 text-lg font-semibold">Mes offres</h2>
            {!offres.data && !offres.erreur && <Chargement lignes={2} />}
            {offres.data?.length === 0 && <Vide titre="Aucune offre publiée" />}
            {offres.data && offres.data.length > 0 && (
              <ul className={`${carte} divide-y divide-gray-200`}>
                {offres.data.map((o) => (
                  <li key={o.id} className="flex items-center justify-between gap-4 p-4">
                    <div className="min-w-0">
                      <p className={`font-medium break-words ${o.actif ? "" : "text-gray-600"}`}>{o.titre}</p>
                      <p className="text-sm text-gray-600">
                        {o.ville}, {euros(o.prix)}
                        {o.type === "HEBERGEMENT" && " / nuit"}
                      </p>
                      {o.actif && o.suspendue && (
                        <p className="mt-1 text-xs font-medium text-red-600">Suspendue par l’administration : invisible au catalogue</p>
                      )}
                    </div>
                    {o.actif ? (
                      <button type="button" onClick={() => setARetirer(o)} aria-label={`Retirer ${o.titre}`} className={`${btnSecondaire} shrink-0`}>
                        Retirer
                      </button>
                    ) : (
                      <span className="shrink-0 rounded-full bg-gray-200 px-2.5 py-1 text-xs font-medium text-gray-700">Retirée</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h2 className="mb-3 text-lg font-semibold">Mes reversements</h2>
            {!reversements.data && !reversements.erreur && <Chargement lignes={2} />}
            {reversements.data && <Reversements liste={reversements.data} />}
          </section>
        </div>
      </div>

      {aRetirer && (
        <Dialogue titre="Retirer cette offre ?" onFermer={() => setARetirer(null)}>
          <p className="text-sm text-gray-700">
            « {aRetirer.titre} » ne pourra plus être réservée, et vous ne pourrez pas la remettre en ligne. Les réservations
            existantes sont conservées.
          </p>
          <div className="mt-6 flex gap-3">
            <button type="button" onClick={() => setARetirer(null)} className={`${btnSecondaire} flex-1`}>
              Garder
            </button>
            <button type="button" disabled={occupe} onClick={() => retirer(aRetirer)} className={`${btnDanger} flex-1`}>
              {occupe ? "Retrait…" : "Retirer l’offre"}
            </button>
          </div>
        </Dialogue>
      )}
      <Annonce message={message} onFermer={() => setMessage(null)} />
    </>
  );
}

export default function EspacePartenaire() {
  return (
    <>
      <Titre>Espace partenaire</Titre>
      <Reserve role="partenaire">{(s) => <Espace key={s.id} />}</Reserve>
    </>
  );
}
