"use client";

import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import type { MessageAction, Role, Session } from "@/app/client/models";
import { useSession } from "@/app/client/controllers/sessionController";

// Controls are at least 44px high (touch), and inputs use 16px text on phones so iOS doesn't zoom in.
const bouton =
  "inline-flex min-h-11 items-center justify-center rounded-lg px-4 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60";
export const btnPrimaire = `${bouton} bg-blue-700 text-white hover:bg-blue-800`;
export const btnSecondaire = `${bouton} border border-gray-300 bg-white text-gray-800 hover:bg-gray-100`;
export const btnDanger = `${bouton} bg-red-500 text-white hover:bg-red-600`;
export const champ =
  "block min-h-11 w-full min-w-0 rounded-lg border border-gray-400 bg-white px-3 py-2 text-base text-gray-900 placeholder:text-gray-500 sm:text-sm";
export const carte = "rounded-xl border bg-white";

export function Champ({ label, aide, children }: { label: string; aide?: string; children: ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-sm font-medium text-gray-700">{label}</span>
      {children}
      {aide && <span className="mt-1 block text-xs text-gray-600">{aide}</span>}
    </label>
  );
}

export function Titre({ children, sousTitre }: { children: ReactNode; sousTitre?: ReactNode }) {
  return (
    <header className="mb-6">
      <h1 className="text-2xl font-semibold tracking-tight text-balance text-gray-900 md:text-3xl">{children}</h1>
      {sousTitre && <p className="mt-1 text-gray-600">{sousTitre}</p>}
    </header>
  );
}

/** Two or three exclusive choices, side by side. */
export function Choix<T extends string>({
  label,
  valeur,
  options,
  onChange,
}: {
  label: string;
  valeur: T;
  options: { valeur: T; texte: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex gap-1 rounded-lg bg-gray-100 p-1">
      {options.map((o) => (
        <button
          key={o.valeur}
          type="button"
          aria-pressed={o.valeur === valeur}
          onClick={() => onChange(o.valeur)}
          className={`min-h-10 flex-1 rounded-md px-3 text-sm font-medium whitespace-nowrap ${
            o.valeur === valeur ? "bg-white text-blue-800 shadow-sm" : "text-gray-700 hover:text-gray-900"
          }`}
        >
          {o.texte}
        </button>
      ))}
    </div>
  );
}

export function Erreur({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
      {children}
    </p>
  );
}

export function ErreurChargement({ message, onReessayer }: { message: string; onReessayer: () => void }) {
  return (
    <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-red-50 p-4 text-sm text-red-600">
      <span>{message}</span>
      <button type="button" onClick={onReessayer} className={btnSecondaire}>
        Réessayer
      </button>
    </div>
  );
}

export function Vide({ titre, children }: { titre: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-gray-300 px-6 py-12 text-center">
      <p className="font-medium text-gray-900">{titre}</p>
      {children && <div className="mt-2 text-sm text-gray-600">{children}</div>}
    </div>
  );
}

export function Chargement({ lignes = 3 }: { lignes?: number }) {
  return (
    <div role="status" className="space-y-3">
      <span className="sr-only">Chargement…</span>
      {Array.from({ length: lignes }, (_, i) => (
        <div key={i} className="h-24 animate-pulse rounded-xl bg-gray-100" />
      ))}
    </div>
  );
}

/** Modal window: a sheet at the bottom on phones, centred on larger screens. */
export function Dialogue({ titre, onFermer, children }: { titre: string; onFermer: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={titre}
      onCancel={(e) => {
        e.preventDefault();
        onFermer();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onFermer(); // click on the backdrop
      }}
      className="mx-0 mt-auto mb-0 max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-2xl bg-white text-gray-900 backdrop:bg-gray-900/50 sm:m-auto sm:max-w-md sm:rounded-2xl"
    >
      <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="min-w-0 pt-2 text-lg font-semibold break-words">{titre}</h2>
          <button
            type="button"
            onClick={onFermer}
            aria-label="Fermer"
            className="grid size-11 shrink-0 place-items-center rounded-lg text-gray-600 hover:bg-gray-100"
          >
            ✕
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export type Message = MessageAction;

/** Result of an action, always visible (above the tab bar on phones). */
export function Annonce({ message, onFermer }: { message: Message | null; onFermer: () => void }) {
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-30 flex justify-center md:bottom-6"
    >
      {message && (
        <div
          className={`pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-xl py-1 pr-1 pl-4 text-sm shadow-lg ${
            message.type === "succes" ? "bg-green-800 text-white" : "bg-red-600 text-white"
          }`}
        >
          <p className="min-w-0 flex-1 py-2">{message.texte}</p>
          <button type="button" onClick={onFermer} aria-label="Fermer le message" className="grid size-11 shrink-0 place-items-center">
            ✕
          </button>
        </div>
      )}
    </div>
  );
}

/** Shows its content only to the right kind of account. */
export function Reserve({ role, children }: { role: Role; children: (session: Session) => ReactNode }) {
  const session = useSession();
  if (session === undefined) return <Chargement />;
  if (session?.role !== role)
    return (
      <Vide titre={role === "client" ? "Connectez-vous avec un compte client" : "Connectez-vous avec un compte partenaire"}>
        <Link href="/client/connexion" className={`${btnPrimaire} mt-3`}>
          Aller à la connexion
        </Link>
      </Vide>
    );
  return children(session);
}
