'use client'

import { FormEvent, useState } from 'react'
import { useStore } from '@/app/client/components/store'
import { OfferType, TYPE_LABELS } from '@/app/client/components/dateModal'

const inputCls =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500'
const labelCls = 'mb-1 block text-sm font-medium text-gray-700'

function LoginForm () {
  const { loginPartner } = useStore()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    setError(loginPartner(email, password))
  }

  return (
    <form
      onSubmit={handleSubmit}
      className='mx-auto w-full max-w-sm space-y-4 rounded-xl border bg-white p-6 shadow-sm'
    >
      <h2 className='text-lg font-semibold text-gray-900'>Espace partenaire</h2>
      <div>
        <label htmlFor='partner-email' className={labelCls}>
          Email
        </label>
        <input
          id='partner-email'
          type='email'
          required
          value={email}
          onChange={e => setEmail(e.target.value)}
          placeholder='contact@workspace.fr'
          className={inputCls}
        />
      </div>
      <div>
        <label htmlFor='partner-password' className={labelCls}>
          Mot de passe
        </label>
        <input
          id='partner-password'
          type='password'
          required
          value={password}
          onChange={e => setPassword(e.target.value)}
          className={inputCls}
        />
      </div>
      {error && <p className='text-sm text-red-500'>{error}</p>}
      <button
        type='submit'
        className='w-full rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700'
      >
        Se connecter
      </button>
    </form>
  )
}

function OfferForm () {
  const { addItem } = useStore()
  const [title, setTitle] = useState('')
  const [type, setType] = useState<OfferType>('HEBERGEMENT')
  const [city, setCity] = useState('')
  const [price, setPrice] = useState('')
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const err = await addItem({
      title: title.trim(),
      type,
      city: city.trim(),
      price: Number(price)
    })
    setError(err)
    if (!err) {
      setTitle('')
      setCity('')
      setPrice('')
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className='space-y-4 rounded-xl border bg-white p-6 shadow-sm'
    >
      <h3 className='text-sm font-semibold text-gray-700'>
        Ajouter une proposition au catalogue
      </h3>
      <div>
        <label htmlFor='offer-title' className={labelCls}>
          Titre
        </label>
        <input
          id='offer-title'
          required
          value={title}
          onChange={e => setTitle(e.target.value)}
          className={inputCls}
        />
      </div>
      <div className='grid grid-cols-3 gap-4'>
        <div>
          <label htmlFor='offer-type' className={labelCls}>
            Type
          </label>
          <select
            id='offer-type'
            value={type}
            onChange={e => setType(e.target.value as OfferType)}
            className={inputCls}
          >
            <option value='HEBERGEMENT'>{TYPE_LABELS.HEBERGEMENT}</option>
            <option value='ACTIVITE'>{TYPE_LABELS.ACTIVITE}</option>
          </select>
        </div>
        <div>
          <label htmlFor='offer-city' className={labelCls}>
            Ville
          </label>
          <input
            id='offer-city'
            required
            value={city}
            onChange={e => setCity(e.target.value)}
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor='offer-price' className={labelCls}>
            Prix (€)
          </label>
          <input
            id='offer-price'
            type='number'
            min='0'
            step='0.01'
            required
            value={price}
            onChange={e => setPrice(e.target.value)}
            className={inputCls}
          />
        </div>
      </div>
      {error && <p className='text-sm text-red-500'>{error}</p>}
      <button
        type='submit'
        disabled={!title.trim() || !city.trim() || price === ''}
        className='rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-300'
      >
        Publier
      </button>
    </form>
  )
}

export default function EspacePartenaire () {
  const { currentPartner, logoutPartner, items, removeItem } = useStore()

  if (!currentPartner) return <LoginForm />

  const mine = items.filter(i => i.partnerId === currentPartner.id)

  return (
    <div className='space-y-6'>
      <div className='flex items-center justify-between'>
        <p className='text-sm text-gray-600'>
          Connecté en tant que{' '}
          <span className='font-semibold text-gray-900'>
            {currentPartner.name}
          </span>
        </p>
        <button
          onClick={logoutPartner}
          className='text-xs font-medium text-blue-600 hover:underline'
        >
          Se déconnecter
        </button>
      </div>

      <OfferForm />

      <section>
        <h3 className='mb-3 text-sm font-semibold text-gray-700'>
          Mes propositions ({mine.length})
        </h3>
        {mine.length === 0 ? (
          <p className='text-sm text-gray-500'>Aucune proposition publiée.</p>
        ) : (
          <ul className='space-y-2'>
            {mine.map(i => (
              <li
                key={i.id}
                className='flex items-center justify-between rounded-lg border bg-white p-3 text-sm'
              >
                <span className='text-gray-900'>
                  {i.title}
                  <span className='ml-2 text-xs text-gray-500'>
                    {TYPE_LABELS[i.type]} · {i.city} · {i.price} €
                  </span>
                </span>
                <button
                  onClick={() => removeItem(i.id)}
                  className='text-xs font-medium text-red-500 hover:underline'
                >
                  Retirer
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
