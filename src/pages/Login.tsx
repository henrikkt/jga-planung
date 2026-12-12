import { useState, type FormEvent } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { signIn, signUp } from '../lib/auth'
import { useSession } from '../lib/session'
import { Button, Card, ErrorText, Input } from '../ui'

export default function LoginPage() {
  const { session, ready } = useSession()
  const [params] = useSearchParams()
  const next = params.get('next') || '/'
  const invited = next.startsWith('/einladung/')
  const [mode, setMode] = useState<'login' | 'register'>(invited ? 'register' : 'login')
  const [username, setUsername] = useState('')
  const [pin, setPin] = useState('')
  const [pin2, setPin2] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (ready && session) return <Navigate to={next} replace />

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (mode === 'register' && pin !== pin2) { setError('Die Passwörter stimmen nicht überein.'); return }
    setBusy(true)
    try {
      if (mode === 'login') await signIn(username, pin)
      else await signUp(username, pin)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-sm flex-col justify-center p-4">
      <div className="mb-6 text-center">
        <div className="mb-2 text-5xl">🥂</div>
        <h1 className="text-2xl font-bold">Gruppenplanung</h1>
        {invited && <p className="mt-2 text-gray-600">Du wurdest eingeladen! Leg dir kurz ein Konto an oder melde dich an.</p>}
      </div>
      <Card>
        <div className="mb-4 grid grid-cols-2 rounded-xl bg-rose-50 p-1">
          {(['login', 'register'] as const).map((m) => (
            <button key={m} onClick={() => { setMode(m); setError('') }}
              className={`rounded-lg py-2 text-sm font-medium ${mode === m ? 'bg-white shadow text-pink-700' : 'text-gray-600'}`}>
              {m === 'login' ? 'Anmelden' : 'Neu registrieren'}
            </button>
          ))}
        </div>
        <form onSubmit={submit} className="space-y-3">
          <Input label="Benutzername" value={username} onChange={(e) => setUsername(e.target.value)}
            autoComplete="username" autoCapitalize="none" required />
          <Input label={mode === 'register' ? 'Passwort (mind. 4 Zeichen)' : 'Passwort'} type="password" value={pin}
            onChange={(e) => setPin(e.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required minLength={4} />
          {mode === 'register' && (
            <Input label="Passwort wiederholen" type="password" value={pin2} onChange={(e) => setPin2(e.target.value)}
              autoComplete="new-password" required minLength={4} />
          )}
          <ErrorText>{error}</ErrorText>
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? 'Moment …' : mode === 'login' ? 'Anmelden' : 'Konto anlegen'}
          </Button>
        </form>
        {mode === 'register' && <p className="mt-3 text-xs text-gray-500">Merk dir Benutzername und Passwort gut – es gibt keine „Passwort vergessen“-Funktion. Die Orga kann dich aber neu einladen.</p>}
      </Card>
      <a href="#/datenschutz" className="mt-6 text-center text-xs text-gray-500 underline">Datenschutz</a>
    </div>
  )
}
