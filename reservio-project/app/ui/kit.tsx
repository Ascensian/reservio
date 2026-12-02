import type { ReactNode } from "react";

export const input = "w-full rounded border border-zinc-300 bg-transparent px-2 py-1 text-sm dark:border-zinc-700";
export const button = "rounded bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900";

export function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-lg font-semibold">{title}</h2>
        {subtitle && <p className="text-sm text-zinc-500">{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}

export function Table({ head, children, empty }: { head: string[]; children: ReactNode; empty?: boolean }) {
  return (
    <div className="overflow-x-auto rounded border border-zinc-200 dark:border-zinc-800">
      <table className="w-full text-left text-sm">
        <thead className="bg-zinc-100 dark:bg-zinc-900">
          <tr>{head.map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {empty ? <tr><td colSpan={head.length} className="px-3 py-4 text-zinc-500">Aucune donnée.</td></tr> : children}
        </tbody>
      </table>
    </div>
  );
}

export const Td = ({ children }: { children: ReactNode }) => <td className="px-3 py-2 align-top">{children}</td>;

const badgeColors: Record<string, string> = {
  CONFIRMEE: "bg-green-100 text-green-800", CAPTUREE: "bg-green-100 text-green-800", ENVOYEE: "bg-green-100 text-green-800", PUBLIEE: "bg-green-100 text-green-800",
  EN_ATTENTE_PAIEMENT: "bg-amber-100 text-amber-800", PARTIELLEMENT_REMBOURSEE: "bg-amber-100 text-amber-800",
  PAIEMENT_REFUSE: "bg-red-100 text-red-800", REFUSEE: "bg-red-100 text-red-800", ECHEC: "bg-red-100 text-red-800",
};
export const Badge = ({ value }: { value: string }) => (
  <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${badgeColors[value] ?? "bg-zinc-200 text-zinc-800"}`}>{value}</span>
);

/** Shows the ?ok= / ?erreur= message left by a server action. */
export async function Flash({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { ok, erreur } = await searchParams;
  if (erreur) return <p className="rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">{String(erreur)}</p>;
  if (ok) return <p className="rounded border border-green-300 bg-green-50 px-3 py-2 text-sm text-green-800">{String(ok)}</p>;
  return null;
}
