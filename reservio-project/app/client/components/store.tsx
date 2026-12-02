'use client'

import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState
} from 'react'
import { CatalogItem, nightsBetween } from '@/app/client/components/dateModal'
import { createClient } from '@/app/utils/supabase/client'

export interface Partner {
  id: string
  name: string
  email: string
}

export type ReservationStatus =
  | 'EN_ATTENTE'
  | 'CONFIRMEE'
  | 'EXPIREE'
  | 'ANNULEE'

export interface Reservation {
  id: string
  item: CatalogItem
  start: string
  end: string
  total: number
  status: ReservationStatus
  expiresAt: number
  penalty: number
}

export type PaymentStatus = 'EN_COURS' | 'SUCCES' | 'ECHEC' | 'REMBOURSE'

export interface Payment {
  id: string
  reservationId: string
  amount: number
  status: PaymentStatus
  date: string
}

// Journal des envois (notifications.historique_envois) ; `read` n'existe que côté front
export interface AppNotification {
  id: string
  canal: 'EMAIL' | 'SMS'
  evenement: string
  message: string
  statut: string
  read: boolean
  date: string
}

const HOURS_48 = 48 * 3600 * 1000
const EXPIRY_MS = 15 * 60 * 1000

// R2 : une réservation non payée expire au bout de 15 minutes
export function effectiveStatus (r: Reservation, now: number): ReservationStatus {
  return r.status === 'EN_ATTENTE' && r.expiresAt <= now ? 'EXPIREE' : r.status
}

// R4 : 0 % de pénalité à plus de 48 h du séjour, 50 % en dessous
export function penaltyFor (r: Reservation, now: number) {
  return Date.parse(r.start) - now > HOURS_48 ? 0 : r.total * 0.5
}

const DEMO_PARTNERS: Partner[] = [
  { id: 'p1', name: 'WorkSpace Paris', email: 'contact@workspace.fr' },
  { id: 'p2', name: 'PhotoPro', email: 'hello@photopro.fr' }
]

const DEMO_ITEMS: CatalogItem[] = [
  { id: 'o1', title: 'Appartement Vieux-Port', type: 'HEBERGEMENT', city: 'Marseille', price: 80, partnerId: 'p1' },
  { id: 'o2', title: 'Plongée découverte', type: 'ACTIVITE', city: 'Marseille', price: 45, partnerId: 'p2' },
  { id: 'o3', title: 'Studio Montmartre', type: 'HEBERGEMENT', city: 'Paris', price: 95, partnerId: 'p1' }
]

interface OffreRow {
  id: string
  partenaire_id: string
  type_offre: CatalogItem['type']
  titre: string
  ville: string
  prix_nuit_ou_unite: number | string
}

interface CompteRow {
  id: string
  raison_sociale: string
  email_contact: string
}

interface CatalogueData {
  items: CatalogItem[]
  partners: Partner[] | null
}

// Lecture Supabase ; renvoie null si les schémas ne sont pas accessibles (mode démo)
async function fetchCatalogue (): Promise<CatalogueData | null> {
  try {
    const supabase = createClient()
    const [offres, comptes] = await Promise.all([
      supabase.schema('catalogue').from('offres').select('*').eq('actif', true),
      supabase
        .schema('partenaires')
        .from('comptes')
        .select('id, raison_sociale, email_contact')
    ])
    if (offres.error) return null
    return {
      items: (offres.data as OffreRow[]).map(o => ({
        id: o.id,
        title: o.titre,
        type: o.type_offre,
        city: o.ville,
        price: Number(o.prix_nuit_ou_unite),
        partnerId: o.partenaire_id
      })),
      partners: comptes.error
        ? null
        : (comptes.data as CompteRow[]).map(c => ({
            id: c.id,
            name: c.raison_sociale,
            email: c.email_contact
          }))
    }
  } catch {
    return null
  }
}

interface Store {
  source: 'supabase' | 'demo'
  loading: boolean
  items: CatalogItem[]
  partners: Partner[]
  currentPartner: Partner | null
  loginPartner: (email: string, password: string) => string | null
  logoutPartner: () => void
  addItem: (data: Omit<CatalogItem, 'id' | 'partnerId'>) => Promise<string | null>
  removeItem: (id: string) => void
  reservations: Reservation[]
  payments: Payment[]
  notifications: AppNotification[]
  unreadCount: number
  createReservation: (item: CatalogItem, start: string, end: string) => void
  cancelReservation: (id: string) => void
  pay: (reservationId: string) => void
  markRead: (id: string) => void
  markAllRead: () => void
}

const StoreContext = createContext<Store | null>(null)

export function useStore () {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useStore doit être utilisé dans <StoreProvider>')
  return ctx
}

const now = () => new Date().toLocaleString('fr-FR')
const uid = () => crypto.randomUUID()

export function StoreProvider ({ children }: { children: ReactNode }) {
  const [source, setSource] = useState<'supabase' | 'demo'>('demo')
  const [loading, setLoading] = useState(true)
  const [items, setItems] = useState<CatalogItem[]>(DEMO_ITEMS)
  const [partners, setPartners] = useState<Partner[]>(DEMO_PARTNERS)
  const [currentPartner, setCurrentPartner] = useState<Partner | null>(null)
  const [reservations, setReservations] = useState<Reservation[]>([])
  const [payments, setPayments] = useState<Payment[]>([])
  const [notifications, setNotifications] = useState<AppNotification[]>([])

  const applyCatalogue = useCallback((data: CatalogueData | null) => {
    if (data) {
      setItems(data.items)
      if (data.partners) setPartners(data.partners)
    }
    setSource(data ? 'supabase' : 'demo')
    setLoading(false)
  }, [])

  const loadCatalogue = useCallback(
    async () => applyCatalogue(await fetchCatalogue()),
    [applyCatalogue]
  )

  useEffect(() => {
    let active = true
    fetchCatalogue().then(data => {
      if (active) applyCatalogue(data)
    })
    return () => {
      active = false
    }
  }, [applyCatalogue])

  // Équivalent du listener d'événement : une action métier émet une notification
  const notify = useCallback(
    (evenement: string, message: string, canal: 'EMAIL' | 'SMS' = 'EMAIL') => {
      setNotifications(prev => [
        { id: uid(), canal, evenement, message, statut: 'ENVOYE', read: false, date: now() },
        ...prev
      ])
    },
    []
  )

  // Connexion simulée : aucun lien d'authentification n'existe encore sur partenaires.comptes
  const loginPartner = useCallback(
    (email: string, password: string) => {
      const partner = partners.find(
        p => p.email.toLowerCase() === email.trim().toLowerCase()
      )
      if (!partner || !password) return 'Email ou mot de passe incorrect.'
      setCurrentPartner(partner)
      return null
    },
    [partners]
  )

  const logoutPartner = useCallback(() => setCurrentPartner(null), [])

  const addItem = useCallback(
    async (data: Omit<CatalogItem, 'id' | 'partnerId'>) => {
      if (!currentPartner) return null
      if (source === 'supabase') {
        const { error } = await createClient()
          .schema('catalogue')
          .from('offres')
          .insert({
            partenaire_id: currentPartner.id,
            type_offre: data.type,
            titre: data.title,
            ville: data.city,
            prix_nuit_ou_unite: data.price
          })
        if (error) return error.message
        await loadCatalogue()
        return null
      }
      setItems(prev => [...prev, { ...data, id: uid(), partnerId: currentPartner.id }])
      return null
    },
    [currentPartner, source, loadCatalogue]
  )

  const removeItem = useCallback(
    (id: string) => {
      if (!currentPartner) return
      setItems(prev =>
        prev.filter(i => !(i.id === id && i.partnerId === currentPartner.id))
      )
    },
    [currentPartner]
  )

  const createReservation = useCallback(
    (item: CatalogItem, start: string, end: string) => {
      const nights = nightsBetween(start, end)
      if (nights <= 0) return
      // R3 : le prix est figé au moment de la demande
      setReservations(prev => [
        {
          id: uid(),
          item,
          start,
          end,
          total: nights * item.price,
          status: 'EN_ATTENTE',
          expiresAt: Date.now() + EXPIRY_MS,
          penalty: 0
        },
        ...prev
      ])
      notify('ReservationCreee', `Réservation de « ${item.title} » du ${start} au ${end} créée.`)
    },
    [notify]
  )

  const cancelReservation = useCallback(
    (id: string) => {
      const target = reservations.find(r => r.id === id)
      if (!target || effectiveStatus(target, Date.now()) === 'ANNULEE') return
      const penalty = penaltyFor(target, Date.now())
      setReservations(prev =>
        prev.map(r => (r.id === id ? { ...r, status: 'ANNULEE', penalty } : r))
      )
      notify(
        'ReservationAnnulee',
        `Réservation de « ${target.item.title} » annulée${penalty ? ` (pénalité ${penalty} €)` : ''}.`
      )
    },
    [reservations, notify]
  )

  const pay = useCallback(
    (reservationId: string) => {
      const target = reservations.find(r => r.id === reservationId)
      if (!target || effectiveStatus(target, Date.now()) !== 'EN_ATTENTE') return
      setPayments(prev => [
        {
          id: uid(),
          reservationId,
          amount: target.total,
          status: 'SUCCES',
          date: now()
        },
        ...prev
      ])
      setReservations(prev =>
        prev.map(r => (r.id === reservationId ? { ...r, status: 'CONFIRMEE' } : r))
      )
      notify(
        'ReservationConfirmee',
        `Paiement de ${target.total} € reçu pour « ${target.item.title} ».`
      )
    },
    [reservations, notify]
  )

  const markRead = useCallback((id: string) => {
    setNotifications(prev => prev.map(n => (n.id === id ? { ...n, read: true } : n)))
  }, [])

  const markAllRead = useCallback(() => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })))
  }, [])

  const value = useMemo<Store>(
    () => ({
      source,
      loading,
      items,
      partners,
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
      source,
      loading,
      items,
      partners,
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
