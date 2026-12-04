"use client";

import { useState, type ReactNode } from "react";
import {
  Annonce, btnPrimaire, btnSecondaire, carte, Chargement, ErreurChargement, Reserve, Titre, Vide, type Message,
} from "@/app/client/components/ui";
import { envoyer, messageErreur, modifier } from "@/app/client/lib/api";
import { euros, instant, jour } from "@/app/client/lib/format";
import type {
  Client, Envoi, Offre, Partenaire, Reservation, Reversement, SanteSysteme, Statistiques, StatutReservation, Transaction,
} from "@/app/client/lib/types";
import { useRessource } from "@/app/client/lib/useRessource";

type Onglet = "apercu" | "reservations" | "offres" | "partenaires" | "clients" | "finances" | "messages";
const ONGLETS: { id: Onglet; texte: string }[] = [
  { id: "apercu", texte: "Vue d’ensemble" },
  { id: "reservations", texte: "Réservations" },
  { id: "offres", texte: "Offres" },
  { id: "partenaires", texte: "Partenaires" },
  { id: "clients", texte: "Clients" },
  { id: "finances", texte: "Paiements" },
  { id: "messages", texte: "Notifications" },
];

const STATUT_RESA: Record<StatutReservation, string> = {
  EN_ATTENTE: "bg-amber-100 text-amber-800",
  CONFIRMEE: "bg-green-100 text-green-800",
  EXPIREE: "bg-gray-200 text-gray-700",
  ANNULEE: "bg-gray-200 text-gray-700",
};

const Pastille = ({ classe, children }: { classe: string; children: ReactNode }) => (
  <span className={`rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap ${classe}`}>{children}</span>
);

/** Tableau simple, défilant horizontalement sur téléphone. */
function Table({ entetes, lignes }: { entetes: string[]; lignes: ReactNode[][] }) {
  if (lignes.length === 0) return <Vide titre="Rien à afficher" />;
  return (
    <div className={`${carte} overflow-x-auto`}>
      <table className="w-full text-left text-sm">
        <thead className="border-b bg-gray-50 text-gray-700">
          <tr>
            {entetes.map((e) => (
              <th key={e} scope="col" className="px-4 py-3 font-medium whitespace-nowrap">
                {e}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-200">
          {lignes.map((l, i) => (
            <tr key={i}>
              {l.map((c, j) => (
                <td key={j} className="px-4 py-3 align-middle">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const lireSante = async (chemin: string, signal: AbortSignal): Promise<SanteSysteme> => {
  const res = await fetch(chemin, { signal });
  return (await res.json()) as SanteSysteme;
};

function Apercu() {
  const stats = useRessource<Statistiques>("/admin/statistiques");
  const sante = useRessource<SanteSysteme>("/sante-systeme", lireSante);
  const nombre = (s: StatutReservation) => stats.data?.parStatut.find((p) => p.statut === s)?.nombre ?? 0;
  const caConfirme = stats.data?.parStatut.find((p) => p.statut === "CONFIRMEE")?.montant ?? 0;
  const cases: [string, string][] = [
    ["Réservations confirmées", stats.data ? String(nombre("CONFIRMEE")) : "…"],
    ["En attente de paiement", stats.data ? String(nombre("EN_ATTENTE")) : "…"],
    ["Annulées / expirées", stats.data ? `${nombre("ANNULEE")} / ${nombre("EXPIREE")}` : "…"],
    ["Montant confirmé", stats.data ? euros(caConfirme) : "…"],
    ["Pénalités retenues", stats.data ? euros(stats.data.penalitesRetenues) : "…"],
    ["Événements à publier (outbox)", stats.data ? String(stats.data.evenementsEnAttenteDePublication) : "…"],
  ];
  return (
    <div className="space-y-8">
      {stats.erreur && <ErreurChargement message={stats.erreur} onReessayer={stats.recharger} />}
      <dl className={`${carte} grid gap-4 p-5 sm:grid-cols-3`}>
        {cases.map(([k, v]) => (
          <div key={k}>
            <dt className="text-sm text-gray-600">{k}</dt>
            <dd className="text-xl font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <section>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Santé des microservices</h2>
          <button type="button" onClick={sante.recharger} className={btnSecondaire}>
            Actualiser
          </button>
        </div>
        {!sante.data && <Chargement lignes={1} />}
        {sante.data && (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Object.entries(sante.data.services).map(([nom, s]) => (
              <li key={nom} className={`${carte} p-4`}>
                <div className="flex items-center justify-between gap-2">
                  <p className="font-medium">{nom}</p>
                  <Pastille classe={s.statut === "UP" ? "bg-green-100 text-green-800" : "bg-red-50 text-red-600"}>{s.statut}</Pastille>
                </div>
                <p className="mt-1 text-xs text-gray-600">
                  {s.ms} ms
                  {s.details && ` · ${Object.entries(s.details).map(([k, v]) => `${k} ${v}`).join(", ")}`}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Reservations() {
  const { data, erreur, recharger } = useRessource<Reservation[]>("/admin/reservations");
  if (erreur) return <ErreurChargement message={erreur} onReessayer={recharger} />;
  if (!data) return <Chargement />;
  return (
    <Table
      entetes={["Créée le", "Offre", "Séjour", "Client", "Montant", "Statut"]}
      lignes={data.map((r) => [
        instant(r.creeLe),
        <span key="o" className="break-words">{r.offreTitre} <span className="text-gray-600">({r.ville})</span></span>,
        `${jour(r.dateDebut)} → ${jour(r.dateFin)}`,
        <code key="c" className="text-xs">{r.clientId.slice(0, 8)}</code>,
        <span key="m" className="tabular-nums">{euros(r.montantTotal)}{r.penaliteAnnulation > 0 && ` (pénalité ${euros(r.penaliteAnnulation)})`}</span>,
        <Pastille key="s" classe={STATUT_RESA[r.statut]}>{r.statut}</Pastille>,
      ])}
    />
  );
}

function Offres({ annoncer }: { annoncer: (m: Message) => void }) {
  const { data, erreur, recharger } = useRessource<Offre[]>("/admin/offres");
  const [occupe, setOccupe] = useState<string | null>(null);
  async function basculer(o: Offre) {
    setOccupe(o.id);
    try {
      await modifier<Offre>(`/admin/offres/${o.id}`, { suspendue: !o.suspendue });
      annoncer({ type: "succes", texte: o.suspendue ? `« ${o.titre} » est rétablie.` : `« ${o.titre} » est suspendue.` });
    } catch (err) {
      annoncer({ type: "erreur", texte: messageErreur(err) });
    }
    setOccupe(null);
    recharger();
  }
  if (erreur) return <ErreurChargement message={erreur} onReessayer={recharger} />;
  if (!data) return <Chargement />;
  return (
    <Table
      entetes={["Offre", "Ville", "Prix", "État", "Modération"]}
      lignes={data.map((o) => [
        <span key="t" className="break-words">{o.titre}</span>,
        o.ville,
        <span key="p" className="tabular-nums">{euros(o.prix)}</span>,
        <Pastille key="e" classe={o.reservable ? "bg-green-100 text-green-800" : "bg-gray-200 text-gray-700"}>
          {!o.actif ? "Retirée" : o.suspendue ? "Suspendue" : "En ligne"}
        </Pastille>,
        o.actif ? (
          <button key="b" type="button" disabled={occupe === o.id} onClick={() => basculer(o)} className={o.suspendue ? btnPrimaire : btnSecondaire}>
            {o.suspendue ? "Rétablir" : "Suspendre"}
          </button>
        ) : (
          "—"
        ),
      ])}
    />
  );
}

function Partenaires({ annoncer }: { annoncer: (m: Message) => void }) {
  const { data, erreur, recharger } = useRessource<Partenaire[]>("/admin/partenaires");
  async function changerTaux(p: Partenaire) {
    const saisie = window.prompt(`Nouveau taux de commission pour ${p.raisonSociale} (0 à 50 %)`, String(p.tauxCommission));
    if (saisie === null) return;
    try {
      await modifier<Partenaire>(`/admin/partenaires/${p.id}`, { tauxCommission: Number(saisie.replace(",", ".")) });
      annoncer({ type: "succes", texte: "Taux de commission mis à jour." });
    } catch (err) {
      annoncer({ type: "erreur", texte: messageErreur(err) });
    }
    recharger();
  }
  if (erreur) return <ErreurChargement message={erreur} onReessayer={recharger} />;
  if (!data) return <Chargement />;
  return (
    <Table
      entetes={["Raison sociale", "Email", "IBAN", "Commission", ""]}
      lignes={data.map((p) => [
        p.raisonSociale,
        <span key="e" className="break-all">{p.emailContact}</span>,
        p.ibanMasque ?? "—",
        <span key="t" className="tabular-nums">{p.tauxCommission.toLocaleString("fr-FR")} %</span>,
        <button key="b" type="button" onClick={() => changerTaux(p)} className={btnSecondaire}>
          Modifier
        </button>,
      ])}
    />
  );
}

function Clients({ annoncer }: { annoncer: (m: Message) => void }) {
  const { data, erreur, recharger } = useRessource<Client[]>("/admin/clients");
  async function purger() {
    try {
      const r = await envoyer<{ clientsAnonymises: number }>("/admin/clients/purge-rgpd");
      annoncer({ type: "succes", texte: `Purge RGPD (R7) : ${r.clientsAnonymises} client(s) anonymisé(s).` });
    } catch (err) {
      annoncer({ type: "erreur", texte: messageErreur(err) });
    }
    recharger();
  }
  if (erreur) return <ErreurChargement message={erreur} onReessayer={recharger} />;
  if (!data) return <Chargement />;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-gray-600">R7 : les clients sans séjour depuis 3 ans sont anonymisés chaque nuit.</p>
        <button type="button" onClick={purger} className={btnSecondaire}>
          Lancer la purge RGPD
        </button>
      </div>
      <Table
        entetes={["Nom", "Email", "Téléphone", "Dernier séjour", "Inscrit le"]}
        lignes={data.map((c) => [
          c.nom,
          <span key="e" className="break-all">{c.email}</span>,
          c.telephone ?? "—",
          c.dernierSejourLe ? jour(c.dernierSejourLe.slice(0, 10)) : "—",
          instant(c.creeLe),
        ])}
      />
    </div>
  );
}

function Finances({ annoncer }: { annoncer: (m: Message) => void }) {
  const reversements = useRessource<Reversement[]>("/admin/reversements");
  const transactions = useRessource<Transaction[]>("/admin/transactions");
  async function virer(v: Reversement) {
    try {
      await envoyer(`/admin/reversements/${v.id}/virement`);
      annoncer({ type: "succes", texte: `Reversement de ${euros(v.montantNetPartenaire)} marqué comme viré.` });
    } catch (err) {
      annoncer({ type: "erreur", texte: messageErreur(err) });
    }
    reversements.recharger();
  }
  const erreur = reversements.erreur ?? transactions.erreur;
  if (erreur) return <ErreurChargement message={erreur} onReessayer={() => { reversements.recharger(); transactions.recharger(); }} />;
  if (!reversements.data || !transactions.data) return <Chargement />;
  return (
    <div className="space-y-8">
      <section>
        <h2 className="mb-3 text-lg font-semibold">Reversements partenaires (R5)</h2>
        <Table
          entetes={["Virement prévu", "Brut", "Commission", "Net partenaire", "Statut", ""]}
          lignes={reversements.data.map((v) => [
            jour(v.datePrevueVirement),
            <span key="b" className="tabular-nums">{euros(v.montantBrut)}</span>,
            <span key="c" className="tabular-nums">{euros(v.commissionRetenue)}</span>,
            <strong key="n" className="tabular-nums">{euros(v.montantNetPartenaire)}</strong>,
            <Pastille key="s" classe={v.statut === "VERSE" ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800"}>{v.statut}</Pastille>,
            v.statut === "PLANIFIE" ? (
              <button key="v" type="button" onClick={() => virer(v)} className={btnSecondaire}>
                Marquer viré
              </button>
            ) : (
              "—"
            ),
          ])}
        />
      </section>
      <section>
        <h2 className="mb-3 text-lg font-semibold">Transactions (R6 : aucune donnée de carte)</h2>
        <Table
          entetes={["Date", "Montant", "Remboursé", "Prestataire", "Référence", "Statut"]}
          lignes={transactions.data.map((t) => [
            instant(t.creeLe),
            <span key="m" className="tabular-nums">{euros(t.montant)}</span>,
            <span key="r" className="tabular-nums">{t.montantRembourse > 0 ? euros(t.montantRembourse) : "—"}</span>,
            t.prestataire,
            <code key="ref" className="text-xs break-all">{t.referenceExterne ?? "—"}</code>,
            <Pastille key="s" classe={t.statut === "SUCCES" ? "bg-green-100 text-green-800" : "bg-gray-200 text-gray-700"}>{t.statut}</Pastille>,
          ])}
        />
      </section>
    </div>
  );
}

function Messages() {
  const { data, erreur, recharger } = useRessource<Envoi[]>("/admin/notifications");
  if (erreur) return <ErreurChargement message={erreur} onReessayer={recharger} />;
  if (!data) return <Chargement />;
  return (
    <Table
      entetes={["Date", "Événement", "Sujet", "Destinataire", "Statut"]}
      lignes={data.map((n) => [
        instant(n.creeLe),
        n.evenementSource,
        <span key="s" className="break-words">{n.sujet ?? "—"}</span>,
        <code key="d" className="text-xs">{n.destinataireId.slice(0, 8)}</code>,
        <Pastille key="st" classe={n.statutEnvoi === "ENVOYE" ? "bg-green-100 text-green-800" : "bg-red-50 text-red-600"}>{n.statutEnvoi}</Pastille>,
      ])}
    />
  );
}

function Console() {
  const [onglet, setOnglet] = useState<Onglet>("apercu");
  const [message, setMessage] = useState<Message | null>(null);
  return (
    <>
      <div role="tablist" aria-label="Sections" className="mb-6 flex gap-1 overflow-x-auto rounded-lg bg-gray-100 p-1">
        {ONGLETS.map((o) => (
          <button
            key={o.id}
            role="tab"
            type="button"
            aria-selected={onglet === o.id}
            onClick={() => setOnglet(o.id)}
            className={`min-h-10 shrink-0 rounded-md px-3 text-sm font-medium whitespace-nowrap ${
              onglet === o.id ? "bg-white text-blue-800 shadow-sm" : "text-gray-700 hover:text-gray-900"
            }`}
          >
            {o.texte}
          </button>
        ))}
      </div>
      {onglet === "apercu" && <Apercu />}
      {onglet === "reservations" && <Reservations />}
      {onglet === "offres" && <Offres annoncer={setMessage} />}
      {onglet === "partenaires" && <Partenaires annoncer={setMessage} />}
      {onglet === "clients" && <Clients annoncer={setMessage} />}
      {onglet === "finances" && <Finances annoncer={setMessage} />}
      {onglet === "messages" && <Messages />}
      <Annonce message={message} onFermer={() => setMessage(null)} />
    </>
  );
}

export default function Admin() {
  return (
    <>
      <Titre sousTitre="Supervision de la plateforme : réservée au rôle admin (vérifié par l’API Gateway).">Administration</Titre>
      <Reserve role="admin">{() => <Console />}</Reserve>
    </>
  );
}
