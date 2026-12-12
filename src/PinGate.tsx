import { useEffect, useRef, useState, type FormEvent } from 'react'
import { supabase } from './lib/supabase'
import { useUserId } from './lib/session'
import { changePin, isValidPin, PIN_LENGTH } from './lib/auth'
import { PinInput } from './PinInput'
import { Button, ErrorText } from './ui'

/** Nach einem PIN-Reset durch die Orga: Person muss eine eigene PIN wählen */
export function PinGate() {
  const userId = useUserId()
  const [needed, setNeeded] = useState(false)
  useEffect(() => {
    if (!userId) return
    supabase.from('profiles').select('must_change_pin').eq('id', userId).maybeSingle()
      .then(({ data }) => setNeeded(Boolean((data as { must_change_pin?: boolean } | null)?.must_change_pin)))
  }, [userId])
  if (!needed) return null
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-sm rounded-3xl bg-white p-5">
        <h2 className="mb-1 text-lg font-semibold">Neue PIN wählen</h2>
        <p className="mb-4 text-sm text-gray-600">Deine PIN wurde von der Orga zurückgesetzt. Wähl jetzt bitte eine eigene, die nur du kennst.</p>
        <ChangePinForm onDone={() => setNeeded(false)} />
      </div>
    </div>
  )
}

export function ChangePinForm({ onDone }: { onDone: () => void }) {
  const [pin, setPin] = useState('')
  const [pin2, setPin2] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [ok, setOk] = useState(false)
  const pin2Ref = useRef<HTMLInputElement>(null)

  async function save(p = pin, p2 = pin2) {
    setError('')
    if (!isValidPin(p)) { setError(`Bitte ${PIN_LENGTH} Ziffern eingeben.`); return }
    if (p !== p2) { setError('Die PINs stimmen nicht überein.'); setPin2(''); return }
    setBusy(true)
    try {
      await changePin(p)
      setOk(true)
      setTimeout(onDone, 1200)
    } catch (e) {
      setError((e as Error).message)
      setPin(''); setPin2('')
    } finally {
      setBusy(false)
    }
  }
  function submit(e: FormEvent) { e.preventDefault(); save() }

  if (ok) return <p className="rounded-xl bg-green-50 p-3 text-center text-green-800">✅ Neue PIN gespeichert</p>
  return (
    <form onSubmit={submit} className="space-y-4" autoComplete="off">
      <PinInput label="Neue PIN" value={pin} onChange={(v) => { setPin(v); if (v.length === PIN_LENGTH) pin2Ref.current?.focus() }} />
      <PinInput label="Neue PIN wiederholen" value={pin2} inputRef={pin2Ref}
        onChange={(v) => { setPin2(v); if (v.length === PIN_LENGTH && pin.length === PIN_LENGTH && !busy) save(pin, v) }} />
      <ErrorText>{error}</ErrorText>
      <Button type="submit" className="w-full" disabled={busy}>{busy ? 'Speichert …' : 'PIN speichern'}</Button>
    </form>
  )
}
