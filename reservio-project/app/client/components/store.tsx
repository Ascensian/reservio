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

export interface Client {
  id: string
  name: string
  email: string
}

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

const EVENT_LABELS: Record<string, string> = {
  ReservationEnAttentePaiement: 'Réservation créée, en attente de paiement.',
  ReservationCreee: 'Réservation créée, en attente de paiement.',
  ReservationConfirmee: 'Réservation confirmée, paiement reçu.',
  ReservationExpiree: 'Réservation expirée faute de paiement.',
  ReservationAnnulee: 'Réservation annulée.'
}

const DEMO_CLIENT: Client = { id: 'c1', name: 'Client démo', email: 'demo@reservio.fr' }

const rpc = (table: 'reservations' | 'nuitees_bloquees') =>
  createClient().schema('reservation').from(table)

// Liste des nuits (date_debut incluse, date_fin exclue)
function nightsList (start: string, end: string) {
  const out: string[] = []
  const d = new Date(start + 'T00:00:00Z')
  const stop = new Date(end + 'T00:00:00Z')
  while (d < stop) {
    out.push(d.toISOString().slice(0, 10))
    d.setUTCDate(d.getUTCDate() + 1)
  }
  return out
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
  actif: boolean
}

interface CompteRow {
  id: string
  raison_sociale: string
  email_contact: string
}

interface CatalogueData {
  items: CatalogItem[]
  allItems: CatalogItem[]
  partners: Partner[] | null
}

// Lecture Supabase ; renvoie null si les schémas ne sont pas accessibles (mode démo)
async function fetchCatalogue (): Promise<CatalogueData | null> {
  try {
    const supabase = createClient()
    const [offres, comptes] = await Promise.all([
      supabase.schema('catalogue').from('offres').select('*'),
      supabase
        .schema('partenaires')
        .from('comptes')
        .select('id, raison_sociale, email_contact')
    ])
    if (offres.error) return null
    const rows = offres.data as OffreRow[]
    const toItem = (o: OffreRow): CatalogItem => ({
      id: o.id,
      title: o.titre,
      type: o.type_offre,
      city: o.ville,
      price: Number(o.prix_nuit_ou_unite),
      partnerId: o.partenaire_id
    })
    return {
      items: rows.filter(o => o.actif).map(toItem),
      allItems: rows.map(toItem),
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

interface ClientData {
  clients: Client[]
  reservations: Reservation[]
  payments: Payment[]
  notifications: AppNotification[]
}

// Lecture des données du client courant (réservations, paiements, notifications)
async function fetchClientData (
  clientId: string | null,
  offers: Map<string, CatalogItem>
): Promise<ClientData | null> {
  try {
    const sb = createClient()
    const clientsRes = await sb
      .schema('clients')
      .from('utilisateurs')
      .select('id, nom, email')
      .order('nom')
    if (clientsRes.error) return null
    const clients = (clientsRes.data as { id: string, nom: string, email: string }[]).map(
      c => ({ id: c.id, name: c.nom, email: c.email })
    )
    if (!clientId) return { clients, reservations: [], payments: [], notifications: [] }

    const [resRes, notifRes] = await Promise.all([
      sb.schema('reservation').from('reservations').select('*').eq('client_id', clientId).order('cree_le', { ascending: false }),
      sb.schema('notifications').from('historique_envois').select('*').eq('destinataire_id', clientId).order('cree_le', { ascending: false })
    ])
    if (resRes.error || notifRes.error) return null

    const resRows = resRes.data as {
      id: string, offre_id: string, date_debut: string, date_fin: string,
      montant_total: number | string, statut: ReservationStatus,
      expire_le: string, penalite_annulation: number | string | null
    }[]
    const ids = resRows.map(r => r.id)
    const txRes = ids.length
      ? await sb.schema('paiement').from('transactions').select('*').in('reservation_id', ids).order('cree_le', { ascending: false })
      : { data: [], error: null }
    if (txRes.error) return null

    return {
      clients,
      reservations: resRows.map(r => ({
        id: r.id,
        item: offers.get(r.offre_id) ?? {
          id: r.offre_id, title: 'Offre indisponible', type: 'HEBERGEMENT', city: '', price: 0, partnerId: ''
        },
        start: r.date_debut,
        end: r.date_fin,
        total: Number(r.montant_total),
        status: r.statut,
        expiresAt: Date.parse(r.expire_le),
        penalty: Number(r.penalite_annulation ?? 0)
      })),
      payments: (txRes.data as {
        id: string, reservation_id: string, montant: number | string,
        statut: PaymentStatus, cree_le: string
      }[]).map(t => ({
        id: t.id,
        reservationId: t.reservation_id,
        amount: Number(t.montant),
        status: t.statut,
        date: new Date(t.cree_le).toLocaleString('fr-FR')
      })),
      notifications: (notifRes.data as {
        id: string, canal: 'EMAIL' | 'SMS', evenement_source: string,
        statut_envoi: string, cree_le: string
      }[]).map(n => ({
        id: n.id,
        canal: n.canal,
        evenement: n.evenement_source,
        message: EVENT_LABELS[n.evenement_source] ?? n.evenement_source,
        statut: n.statut_envoi,
        read: false,
        date: new Date(n.cree_le).toLocaleString('fr-FR')
      }))
    }
  } catch {
    return null
  }
}

interface Store {
  clients: Client[]
  currentClient: Client | null
  loginClient: (email: string, password: string) => string | null
  registerClient: (name: string, email: string, phone: string) => Promise<string | null>
  logout: () => void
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
  createReservation: (item: CatalogItem, start: string, end: string) => Promise<string | null>
  cancelReservation: (id: string) => Promise<string | null>
  pay: (reservationId: string) => Promise<string | null>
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
  const [rawNotifications, setNotifications] = useState<AppNotification[]>([])
  const [readIds, setReadIds] = useState<Set<string>>(new Set())
  const [clients, setClients] = useState<Client[]>([DEMO_CLIENT])
  const [clientId, setClientId] = useState<string | null>(null)
  const [allItems, setAllItems] = useState<CatalogItem[]>([])

  const currentClient = clients.find(c => c.id === clientId) ?? null
  const offers = useMemo(() => new Map(allItems.map(i => [i.id, i])), [allItems])

  const applyCatalogue = useCallback((data: CatalogueData | null) => {
    if (data) {
      setItems(data.items)
      setAllItems(data.allItems)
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

  const applyClientData = useCallback((data: ClientData | null, initial: boolean) => {
    if (!data) return
    setClients(data.clients.length ? data.clients : [DEMO_CLIENT])
    setReservations(data.reservations)
    setPayments(data.payments)
    setNotifications(data.notifications)
    // L'historique existant est considéré comme déjà lu ; seules les nouveautés sont « non lues »
    if (initial) setReadIds(new Set(data.notifications.map(n => n.id)))
  }, [])

  const refreshClient = useCallback(
    async () =>
      applyClientData(await fetchClientData(clientId, offers), false),
    [applyClientData, clientId, offers]
  )

  useEffect(() => {
    if (source !== 'supabase') return
    let active = true
    fetchClientData(clientId, offers).then(data => {
      if (active) applyClientData(data, true)
    })
    return () => {
      active = false
    }
  }, [source, clientId, offers, applyClientData])

  // Connexion simulée : le client est retrouvé par son email (pas d'auth Supabase sur clients.utilisateurs)
  const loginClient = useCallback(
    (email: string, password: string) => {
      const client = clients.find(
        c => c.email.toLowerCase() === email.trim().toLowerCase()
      )
      if (!client || !password) return 'Email ou mot de passe incorrect.'
      setClientId(client.id)
      return null
    },
    [clients]
  )

  const registerClient = useCallback(
    async (name: string, email: string, phone: string) => {
      const client: Client = { id: uid(), name, email }
      if (source === 'supabase') {
        const { data, error } = await createClient()
          .schema('clients')
          .from('utilisateurs')
          .insert({ nom: name, email, telephone: phone || null })
          .select('id')
          .single()
        if (error) {
          return error.code === '23505'
            ? 'Un compte existe déjà avec cet email.'
            : error.message
        }
        client.id = (data as { id: string }).id
      }
      setClients(prev => [...prev, client])
      setClientId(client.id)
      return null
    },
    [source]
  )

  const logout = useCallback(() => {
    setClientId(null)
    setCurrentPartner(null)
    setReservations([])
    setPayments([])
    setNotifications([])
  }, [])

  // Équivalent du listener d'événement : une action métier émet une notification
  // (insérée dans notifications.historique_envois quand Supabase est disponible)
  const notify = useCallback(
    async (evenement: string, canal: 'EMAIL' | 'SMS' = 'EMAIL') => {
      if (source === 'supabase') {
        if (!clientId) return
        await createClient()
          .schema('notifications')
          .from('historique_envois')
          .insert({ destinataire_id: clientId, canal, evenement_source: evenement })
        return
      }
      setNotifications(prev => [
        {
          id: uid(), canal, evenement, message: EVENT_LABELS[evenement] ?? evenement,
          statut: 'ENVOYE', read: false, date: now()
        },
        ...prev
      ])
    },
    [source, clientId]
  )

  const notifications = useMemo(
    () => rawNotifications.map(n => ({ ...n, read: n.read || readIds.has(n.id) })),
    [rawNotifications, readIds]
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
    async (item: CatalogItem, start: string, end: string) => {
      const nights = nightsBetween(start, end)
      if (!clientId) return 'Veuillez vous connecter.'
      if (nights <= 0) return 'Les dates sont invalides.'
      // R3 : le prix est figé au moment de la demande
      const total = nights * item.price

      if (source === 'supabase') {
        const created = await rpc('reservations')
          .insert({
            client_id: clientId,
            offre_id: item.id,
            date_debut: start,
            date_fin: end,
            prix_unitaire_fige: item.price,
            montant_total: total
          })
          .select('id')
          .single()
        if (created.error) return created.error.message
        const id = (created.data as { id: string }).id
        // R1 : la contrainte d'unicité (offre, nuit) refuse une double réservation
        const locks = await rpc('nuitees_bloquees').insert(
          nightsList(start, end).map(d => ({ offre_id: item.id, date_nuit: d, reservation_id: id }))
        )
        if (locks.error) {
          await rpc('reservations').delete().eq('id', id)
          return 'Ces dates ne sont plus disponibles pour cette offre.'
        }
        await notify('ReservationEnAttentePaiement')
        await refreshClient()
        return null
      }

      setReservations(prev => [
        {
          id: uid(), item, start, end, total,
          status: 'EN_ATTENTE', expiresAt: Date.now() + EXPIRY_MS, penalty: 0
        },
        ...prev
      ])
      await notify('ReservationEnAttentePaiement')
      return null
    },
    [source, clientId, notify, refreshClient]
  )

  const cancelReservation = useCallback(
    async (id: string) => {
      const target = reservations.find(r => r.id === id)
      if (!target || effectiveStatus(target, Date.now()) === 'ANNULEE') return null
      const penalty = penaltyFor(target, Date.now())

      if (source === 'supabase') {
        const upd = await rpc('reservations')
          .update({
            statut: 'ANNULEE',
            annulee_le: new Date().toISOString(),
            penalite_annulation: penalty
          })
          .eq('id', id)
        if (upd.error) return upd.error.message
        await rpc('nuitees_bloquees').delete().eq('reservation_id', id)
        await notify('ReservationAnnulee')
        await refreshClient()
        return null
      }

      setReservations(prev =>
        prev.map(r => (r.id === id ? { ...r, status: 'ANNULEE', penalty } : r))
      )
      await notify('ReservationAnnulee')
      return null
    },
    [reservations, source, notify, refreshClient]
  )

  const pay = useCallback(
    async (reservationId: string) => {
      const target = reservations.find(r => r.id === reservationId)
      if (!target || effectiveStatus(target, Date.now()) !== 'EN_ATTENTE') {
        return 'Cette réservation ne peut plus être payée.'
      }

      if (source === 'supabase') {
        const sb = createClient()
        // R6 : seule une référence du prestataire est stockée, jamais de numéro de carte
        const tx = await sb.schema('paiement').from('transactions').insert({
          reservation_id: reservationId,
          montant: target.total,
          statut: 'SUCCES',
          reference_externe_psp: `poc_${uid()}`
        })
        if (tx.error) return tx.error.message
        const upd = await rpc('reservations').update({ statut: 'CONFIRMEE' }).eq('id', reservationId)
        if (upd.error) return upd.error.message
        await notify('ReservationConfirmee')
        await refreshClient()
        return null
      }

      setPayments(prev => [
        { id: uid(), reservationId, amount: target.total, status: 'SUCCES', date: now() },
        ...prev
      ])
      setReservations(prev =>
        prev.map(r => (r.id === reservationId ? { ...r, status: 'CONFIRMEE' } : r))
      )
      await notify('ReservationConfirmee')
      return null
    },
    [reservations, source, notify, refreshClient]
  )

  const markRead = useCallback((id: string) => {
    setReadIds(prev => new Set(prev).add(id))
  }, [])

  const markAllRead = useCallback(() => {
    setReadIds(new Set(rawNotifications.map(n => n.id)))
  }, [rawNotifications])

  const value = useMemo<Store>(
    () => ({
      clients,
      currentClient,
      loginClient,
      registerClient,
      logout,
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
      clients,
      currentClient,
      loginClient,
      registerClient,
      logout,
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
