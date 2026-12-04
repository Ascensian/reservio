"use client";

import type { Offre } from "@/app/client/lib/types";
import type { Partenaire } from "@/app/client/lib/types";
import { carte, Chargement, ErreurChargement, Titre, Vide } from "@/app/client/components/ui";
import { euros } from "@/app/client/lib/format";
import { useRessource } from "@/app/client/lib/useRessource";

/** Public list of partners, with their active offers. */
export default function Partenaires() {
  const partenaires = useRessource<Pick<Partenaire, "id" | "raisonSociale" | "emailContact">[]>("/partenaires");
  const offres = useRessource<Offre[]>("/offres");
  const erreur = partenaires.erreur ?? offres.erreur;

  return (
    <>
      <Titre sousTitre="Ils proposent les séjours et les activités de Réservio.">Nos partenaires</Titre>
      {erreur && (
        <ErreurChargement
          message={erreur}
          onReessayer={() => {
            partenaires.recharger();
            offres.recharger();
          }}
        />
      )}
      {!erreur && (!partenaires.data || !offres.data) && <Chargement />}
      {partenaires.data?.length === 0 && <Vide titre="Aucun partenaire pour le moment" />}
      {partenaires.data && offres.data && (
        <ul className="grid items-start gap-4 md:grid-cols-2">
          {partenaires.data.map((p) => {
            const siennes = offres.data?.filter((o) => o.partenaireId === p.id) ?? [];
            return (
              <li key={p.id} className={`${carte} min-w-0 p-5`}>
                <h2 className="font-semibold break-words">{p.raisonSociale}</h2>
                <a href={`mailto:${p.emailContact}`} className="text-sm break-all text-blue-700 hover:underline">
                  {p.emailContact}
                </a>
                {siennes.length === 0 ? (
                  <p className="mt-4 text-sm text-gray-600">Aucune offre en ce moment.</p>
                ) : (
                  <ul className="mt-4 divide-y divide-gray-200 border-t text-sm">
                    {siennes.map((o) => (
                      <li key={o.id} className="flex justify-between gap-4 py-2.5">
                        <span className="min-w-0 break-words">
                          {o.titre}, <span className="text-gray-600">{o.ville}</span>
                        </span>
                        <span className="shrink-0 tabular-nums">{euros(o.prix)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
