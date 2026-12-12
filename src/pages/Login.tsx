import { useRef, useState, type FormEvent, type RefObject } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { isValidPin, PIN_LENGTH, signIn, signUp } from '../lib/auth'
import { useSession } from '../lib/session'
import { Button, Card, ErrorText, Input } from '../ui'

/**
 * PIN-Eingabe wie beim Handy: 6 Punkte, Ziffernblock auf dem Handy.
 * Das echte Eingabefeld ist unsichtbar und bewusst kein Passwortfeld,
 * damit iPhone & Co. keine „starken Passwörter“ vorschlagen.
 */
function PinInput({ label, value, onChange, inputRef }: { label: string; value: string; onChange: (v: string) => void; inputRef?: RefObject<HTMLInputElement | null> }) {
  const ownRef = useRef<HTMLInputElement>(null)
  const ref = inputRef ?? ownRef
  return (
    <div>
      <span className="mb-1 block text-sm font-medium text-gray-700">{label}</span>
      <div className="relative" onClick={() => ref.current?.focus()}>
        <input
          ref={ref}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={PIN_LENGTH}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          name="pin-code"
          data-1p-ignore
          data-lpignore="true"
          data-form-type="other"
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, PIN_LENGTH))}
          className="peer absolute inset-0 h-full w-full cursor-pointer text-transparent caret-transparent opacity-0"
          aria-label={label}
        />
        <div className="flex justify-center gap-3 rounded-xl border border-baby-200 bg-white py-4 peer-focus:border-baby-500 peer-focus:ring-2 peer-focus:ring-baby-200">
          {Array.from({ length: PIN_LENGTH }, (_, i) => (
            <span key={i} className={`h-4 w-4 rounded-full border-2 transition ${i < value.length ? 'border-baby-600 bg-baby-600' : 'border-baby-300'}`} />
          ))}
        </div>
      </div>
    </div>
  )
}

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
  const pin2Ref = useRef<HTMLInputElement>(null)

  if (ready && session) return <Navigate to={next} replace />

  async function run(u: string, p: string, p2: string) {
    setError('')
    if (!isValidPin(p)) { setError(`Bitte eine ${PIN_LENGTH}-stellige PIN eingeben.`); return }
    if (mode === 'register' && p !== p2) { setError('Die PINs stimmen nicht überein.'); setPin2(''); return }
    setBusy(true)
    try {
      if (mode === 'login') await signIn(u, p)
      else await signUp(u, p)
    } catch (err) {
      setError((err as Error).message)
      setPin(''); setPin2('')
    } finally {
      setBusy(false)
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    run(username, pin, pin2)
  }

  function changePin(v: string) {
    setPin(v)
    if (v.length !== PIN_LENGTH || busy) return
    // Anmelden: direkt loslegen. Registrieren: weiter zur Wiederholung.
    if (mode === 'login') { if (username.trim()) run(username, v, '') }
    else pin2Ref.current?.focus()
  }

  function changePin2(v: string) {
    setPin2(v)
    if (v.length === PIN_LENGTH && pin.length === PIN_LENGTH && username.trim() && !busy) run(username, pin, v)
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-sm flex-col justify-center p-4">
      <div className="mb-6 text-center">
        <div className="mb-2 text-5xl">🥂</div>
        <h1 className="text-2xl font-bold">Gruppenplanung</h1>
        {invited && <p className="mt-2 text-gray-600">Du wurdest eingeladen! Leg dir kurz ein Konto an oder melde dich an.</p>}
      </div>
      <Card>
        <div className="mb-4 grid grid-cols-2 rounded-xl bg-baby-50 p-1">
          {(['login', 'register'] as const).map((m) => (
            <button key={m} type="button" onClick={() => { setMode(m); setError(''); setPin(''); setPin2('') }}
              className={`rounded-lg py-2 text-sm font-medium ${mode === m ? 'bg-white text-baby-700 shadow' : 'text-gray-600'}`}>
              {m === 'login' ? 'Anmelden' : 'Neu registrieren'}
            </button>
          ))}
        </div>
        <form onSubmit={submit} className="space-y-4" autoComplete="off">
          <Input label="Benutzername" value={username} onChange={(e) => setUsername(e.target.value)}
            autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} name="jga-user" required />
          <PinInput label={mode === 'register' ? `PIN wählen (${PIN_LENGTH} Ziffern)` : 'PIN'} value={pin} onChange={changePin} />
          {mode === 'register' && (
            <PinInput label="PIN wiederholen" value={pin2} onChange={changePin2} inputRef={pin2Ref} />
          )}
          <ErrorText>{error}</ErrorText>
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? 'Moment …' : mode === 'login' ? 'Anmelden' : 'Konto anlegen'}
          </Button>
        </form>
        {mode === 'register' && <p className="mt-3 text-xs text-gray-500">Merk dir Benutzername und PIN gut – es gibt kein „PIN vergessen“. Notfalls einfach neu registrieren und über den Einladungslink wieder beitreten.</p>}
      </Card>
      <a href="#/datenschutz" className="mt-6 text-center text-xs text-gray-500 underline">Datenschutz</a>
    </div>
  )
}
