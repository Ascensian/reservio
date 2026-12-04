"use client";

import { useCallback, useEffect, useState } from "react";
import { lire, messageErreur } from "./api";

interface Etat<T> {
  chemin: string | null;
  data?: T;
  erreur?: string;
}

/**
 * Loads an API path and reloads it when the path changes, when the page is shown again, or on recharger().
 * Pass null to wait (e.g. nobody is logged in). `charger` must be a stable function, declared outside the component.
 */
export function useRessource<T>(
  chemin: string | null,
  charger: (chemin: string, signal: AbortSignal) => Promise<T> = lire,
) {
  const [etat, setEtat] = useState<Etat<T>>({ chemin: null });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!chemin) return;
    const ctrl = new AbortController();
    charger(chemin, ctrl.signal).then(
      (data) => {
        if (!ctrl.signal.aborted) setEtat({ chemin, data });
      },
      (err: unknown) => {
        if (ctrl.signal.aborted) return;
        // Keep what was already on screen if only a refresh failed.
        setEtat((avant) => ({
          chemin,
          data: avant.chemin === chemin ? avant.data : undefined,
          erreur: messageErreur(err),
        }));
      },
    );
    return () => ctrl.abort();
  }, [chemin, charger, version]);

  const recharger = useCallback(() => setVersion((v) => v + 1), []);
  // Data for another path (e.g. the previous account) is never shown.
  const actuel = etat.chemin === chemin ? etat : undefined;
  return { data: actuel?.data, erreur: actuel?.erreur, recharger };
}
