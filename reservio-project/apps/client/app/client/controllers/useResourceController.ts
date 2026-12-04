"use client";

import { useCallback, useEffect, useState } from "react";
import { messageErreur } from "@/app/client/models/apiError";

interface Etat<T> {
  cle: string | null;
  donnees?: T;
  erreur?: string;
}

export function useResourceController<T>(
  cle: string | null,
  charger: (cle: string, signal: AbortSignal) => Promise<T>,
) {
  const [etat, setEtat] = useState<Etat<T>>({ cle: null });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!cle) return;
    const controleur = new AbortController();
    charger(cle, controleur.signal).then(
      (donnees) => {
        if (!controleur.signal.aborted) setEtat({ cle, donnees });
      },
      (err: unknown) => {
        if (controleur.signal.aborted) return;
        setEtat((precedent) => ({
          cle,
          donnees: precedent.cle === cle ? precedent.donnees : undefined,
          erreur: messageErreur(err),
        }));
      },
    );
    return () => controleur.abort();
  }, [cle, charger, version]);

  const recharger = useCallback(() => setVersion((v) => v + 1), []);
  const actuel = etat.cle === cle ? etat : undefined;
  return { data: actuel?.donnees, erreur: actuel?.erreur, recharger };
}
