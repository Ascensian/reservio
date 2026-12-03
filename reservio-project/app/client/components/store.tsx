<<<<<<< HEAD
'use client'

import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState
} from 'react'
import { CatalogItem } from '@/app/client/components/dateModal'

export interface Partner {
  id: number
  name: string
  description: string
  email: string
}

export type ReservationStatus = 'en_attente' | 'confirmee' | 'annulee'

export interface Reservation {
  id: number
  item: CatalogItem
  date: string
  status: ReservationStatus
  paid: boolean
}

export type PaymentStatus = 'paye' | 'echec'

export interface Payment {
  id: number
  reservationId: number
  amount: number
  status: PaymentStatus
  date: string
}

export interface AppNotification {
  id: number
  message: string
  read: boolean
  date: string
}

export const PARTNERS: Partner[] = [
  {
    id: 1,
    name: 'WorkSpace Paris',
    description: 'Espaces de travail et salles de réunion.',
    email: 'contact@workspace.fr'
  },
  {
    id: 2,
    name: 'PhotoPro',
    description: 'Location de matériel photo et vidéo.',
    email: 'hello@photopro.fr'
  }
]

export const INITIAL_ITEMS: CatalogItem[] = [
  { id: 1, title: 'Salle de réunion A', category: 'Espace', price: 80, partnerId: 1 },
  { id: 2, title: 'Studio Photo', category: 'Équipement', price: 120, partnerId: 2 },
  { id: 3, title: 'Bureau individuel', category: 'Espace', price: 35, partnerId: 1 }
]

interface Store {
  items: CatalogItem[]
  currentPartner: Partner | null
  loginPartner: (email: string, password: string) => string | null
  logoutPartner: () => void
  addItem: (data: Omit<CatalogItem, 'id' | 'partnerId'>) => void
  removeItem: (id: number) => void
  reservations: Reservation[]
  payments: Payment[]
  notifications: AppNotification[]
  unreadCount: number
  createReservation: (item: CatalogItem, date: string) => void
  cancelReservation: (id: number) => void
  pay: (reservationId: number) => void
  markRead: (id: number) => void
  markAllRead: () => void
}

const StoreContext = createContext<Store | null>(null)

export function useStore () {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useStore doit être utilisé dans <StoreProvider>')
  return ctx
}

const now = () => new Date().toLocaleString('fr-FR')

// Données fictives : à remplacer par les appels au back-end
export function StoreProvider ({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CatalogItem[]>(INITIAL_ITEMS)
  const [currentPartner, setCurrentPartner] = useState<Partner | null>(null)
  const [reservations, setReservations] = useState<Reservation[]>([])
  const [payments, setPayments] = useState<Payment[]>([])
  const [notifications, setNotifications] = useState<AppNotification[]>([])

  const notify = useCallback((message: string) => {
    setNotifications(prev => [
      { id: Date.now() + Math.random(), message, read: false, date: now() },
      ...prev
    ])
  }, [])

  // Connexion simulée : tout mot de passe non vide est accepté
  const loginPartner = useCallback((email: string, password: string) => {
    const partner = PARTNERS.find(
      p => p.email.toLowerCase() === email.trim().toLowerCase()
    )
    if (!partner || !password) return 'Email ou mot de passe incorrect.'
    setCurrentPartner(partner)
    return null
  }, [])

  const logoutPartner = useCallback(() => setCurrentPartner(null), [])

  const addItem = useCallback(
    (data: Omit<CatalogItem, 'id' | 'partnerId'>) => {
      if (!currentPartner) return
      setItems(prev => [
        ...prev,
        { ...data, id: Date.now(), partnerId: currentPartner.id }
      ])
    },
    [currentPartner]
  )

  const removeItem = useCallback(
    (id: number) => {
      if (!currentPartner) return
      setItems(prev =>
        prev.filter(i => !(i.id === id && i.partnerId === currentPartner.id))
      )
    },
    [currentPartner]
  )

  const createReservation = useCallback(
    (item: CatalogItem, date: string) => {
      setReservations(prev => [
        { id: Date.now(), item, date, status: 'en_attente', paid: false },
        ...prev
      ])
      // Équivalent du listener d'événement : une réservation déclenche une notification
      notify(`Réservation de « ${item.title} » créée pour le ${date}.`)
    },
    [notify]
  )

  const cancelReservation = useCallback(
    (id: number) => {
      const target = reservations.find(r => r.id === id)
      if (!target || target.status === 'annulee') return
      setReservations(prev =>
        prev.map(r => (r.id === id ? { ...r, status: 'annulee' } : r))
      )
      notify(`Réservation de « ${target.item.title} » annulée.`)
    },
    [reservations, notify]
  )

  const pay = useCallback(
    (reservationId: number) => {
      const target = reservations.find(r => r.id === reservationId)
      if (!target || target.paid || target.status === 'annulee') return
      setPayments(prev => [
        {
          id: Date.now(),
          reservationId,
          amount: target.item.price,
          status: 'paye',
          date: now()
        },
        ...prev
      ])
      setReservations(prev =>
        prev.map(r =>
          r.id === reservationId ? { ...r, paid: true, status: 'confirmee' } : r
        )
      )
      notify(
        `Paiement de ${target.item.price} € reçu pour « ${target.item.title} ».`
      )
    },
    [reservations, notify]
  )

  const markRead = useCallback((id: number) => {
    setNotifications(prev =>
      prev.map(n => (n.id === id ? { ...n, read: true } : n))
    )
  }, [])

  const markAllRead = useCallback(() => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })))
  }, [])

  const value = useMemo<Store>(
    () => ({
      items,
      currentPartner,
      loginPartner,
      logoutPartner,
      addItem,
      removeItem,
      reservations,
      payments,
      notifications,
      unreadCount: notifications.filter(n => !n.read).length,
      createReservation,
      cancelReservation,
      pay,
      markRead,
      markAllRead
    }),
    [
      items,
      currentPartner,
      loginPartner,
      logoutPartner,
      addItem,
      removeItem,
      reservations,
      payments,
      notifications,
      createReservation,
      cancelReservation,
      pay,
      markRead,
      markAllRead
    ]
  )

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}
=======
"use client";

/**
 * Demo session: who is using the app, kept in this browser (localStorage).
 * It is NOT authentication. Everything else comes from the API.
 */
import { useSyncExternalStore } from "react";

export type Role = "client" | "partenaire";

export interface Session {
  role: Role;
  id: string;
  nom: string;
  email: string;
}

const CLE = "reservio.session";
const abonnes = new Set<() => void>();
let brut: string | null = null;
let session: Session | null = null;
let memoire: string | null = null; // used when the browser blocks localStorage

function stockage(): string | null {
  try {
    return localStorage.getItem(CLE);
  } catch {
    return memoire;
  }
}

function instantane(): Session | null {
  const actuel = stockage();
  if (actuel !== brut) {
    brut = actuel;
    try {
      session = actuel ? (JSON.parse(actuel) as Session) : null;
    } catch {
      session = null;
    }
  }
  return session;
}

function abonner(prevenir: () => void) {
  abonnes.add(prevenir);
  window.addEventListener("storage", prevenir); // login/logout in another tab
  return () => {
    abonnes.delete(prevenir);
    window.removeEventListener("storage", prevenir);
  };
}

function enregistrer(valeur: string | null) {
  memoire = valeur;
  try {
    if (valeur) localStorage.setItem(CLE, valeur);
    else localStorage.removeItem(CLE);
  } catch {
    /* memory only */
  }
  abonnes.forEach((prevenir) => prevenir());
}

export const ouvrirSession = (s: Session) =>
  enregistrer(JSON.stringify({ role: s.role, id: s.id, nom: s.nom, email: s.email }));
export const fermerSession = () => enregistrer(null);

const inconnue = () => undefined;

/** undefined = not known yet (server render), null = logged out. */
export const useSession = (): Session | null | undefined =>
  useSyncExternalStore<Session | null | undefined>(abonner, instantane, inconnue);
>>>>>>> pvst
