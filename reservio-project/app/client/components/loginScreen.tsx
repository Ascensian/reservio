'use client'

import { FormEvent, useState } from 'react'
import { useStore } from '@/app/client/components/store'

type Role = 'client' | 'partenaire'

const inputCls =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500'
const labelCls = 'mb-1 block text-sm font-medium text-gray-700'

export default function LoginScreen () {
  const { loginClient, loginPartner, registerClient, loading } = useStore()
  const [role, setRole] = useState<Role>('client')
  const [signup, setSignup] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const isSignup = signup && role === 'client'

  const switchRole = (r: Role) => {
    setRole(r)
    setSignup(false)
    setError(null)
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (isSignup) {
      setBusy(true)
      setError(await registerClient(name.trim(), email.trim(), phone.trim()))
      setBusy(false)
      return
    }
    setError(
      role === 'client'
        ? loginClient(email, password)
        : loginPartner(email, password)
    )
  }

  return (
    <form
      onSubmit={handleSubmit}
      className='mx-auto w-full max-w-sm space-y-4 rounded-xl border bg-white p-6 shadow-sm'
    >
      <div className='flex gap-1 rounded-lg bg-gray-100 p-1'>
        {(['client', 'partenaire'] as Role[]).map(r => (
          <button
            key={r}
            type='button'
            onClick={() => switchRole(r)}
            className={`flex-1 rounded-md px-3 py-1.5 text-sm font-medium ${
              role === r ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-600'
            }`}
          >
            {r === 'client' ? 'Client' : 'Partenaire'}
          </button>
        ))}
      </div>

      <h2 className='text-lg font-semibold text-gray-900'>
        {isSignup ? 'Créer un compte' : 'Connexion'}
      </h2>

      {isSignup && (
        <div>
          <label htmlFor='login-name' className={labelCls}>Nom</label>
          <input
            id='login-name'
            required
            value={name}
            onChange={e => setName(e.target.value)}
            className={inputCls}
          />
        </div>
      )}
      <div>
        <label htmlFor='login-email' className={labelCls}>Email</label>
        <input
          id='login-email'
          type='email'
          required
          value={email}
          onChange={e => setEmail(e.target.value)}
          className={inputCls}
        />
      </div>
      {isSignup && (
        <div>
          <label htmlFor='login-phone' className={labelCls}>Téléphone (facultatif)</label>
          <input
            id='login-phone'
            type='tel'
            value={phone}
            onChange={e => setPhone(e.target.value)}
            className={inputCls}
          />
        </div>
      )}
      {!isSignup && (
        <div>
          <label htmlFor='login-password' className={labelCls}>Mot de passe</label>
          <input
            id='login-password'
            type='password'
            required
            value={password}
            onChange={e => setPassword(e.target.value)}
            className={inputCls}
          />
        </div>
      )}

      {error && <p className='text-sm text-red-500'>{error}</p>}

      <button
        type='submit'
        disabled={busy || loading}
        className='w-full rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50'
      >
        {isSignup ? 'Créer mon compte' : 'Se connecter'}
      </button>

      {role === 'client' && (
        <button
          type='button'
          onClick={() => {
            setSignup(v => !v)
            setError(null)
          }}
          className='w-full text-center text-xs font-medium text-blue-600 hover:underline'
        >
          {isSignup ? 'J’ai déjà un compte' : 'Pas de compte ? En créer un'}
        </button>
      )}
    </form>
  )
}
